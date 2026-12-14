/* BazarHub — single Cloudflare Worker.
   Serves the customer app at / and admin at /admin (static assets),
   JSON API under /api/*, photos under /photos/*.
   Data: Cloudflare D1 (binding: DB). Photos + admin sessions: KV (binding: PHOTOS).
   Tables and demo seed are created automatically on first request —
   after creating the D1/KV bindings and deploying, the owner only
   ever uses the /admin link. Every admin save writes straight to D1;
   photo uploads go straight to KV and the URL is saved in the row. */

import { getVapidKeys, sendPush } from "./push.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
/* Link concealment (best-effort): keep the app out of search indexes and
   never leak the URL as a referrer. Admin stays PIN-protected + unlinked. */
const SECURITY_HEADERS = {
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "geolocation=(self), camera=(self), microphone=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'sha256-HQ1LQwQaMxyurqCFBg1fx1NDC3RyCWj1hfzzaOf7RRM='; " +
    "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; " +
    "font-src 'self' data:; connect-src 'self'; worker-src 'self'; " +
    "manifest-src 'self'; object-src 'none'; base-uri 'self'; " +
    "form-action 'self'; frame-ancestors 'none'",
};
let schemaReady = null;

/* Digital Asset Links: verifies the two Android TWA apps (BazarHub +
   BazarHub Admin, same signing key) so they open full-screen with no
   browser bar. Fingerprint = SHA-256 of your own Android signing keystore (never commit it).
   If the signing key ever changes, update this and rebuild both APKs. */
const ASSETLINKS = ["in.bazarhub.app", "in.bazarhub.admin"].map((package_name) => ({
  relation: ["delegate_permission/common.handle_all_urls"],
  target: {
    namespace: "android_app",
    package_name,
    sha256_cert_fingerprints: [
      "REPLACE_WITH_YOUR_APK_SIGNING_CERT_SHA256_FINGERPRINT",
    ],
  },
}));

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data),
    { status, headers: { ...JSON_HEADERS, ...SECURITY_HEADERS, ...extra } });
}
function err(message, status = 400) { return json({ error: message }, status); }

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}
function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function deliveryCharge(distanceKm, perKm, minCharge) {
  if (distanceKm == null || isNaN(distanceKm)) return minCharge;
  return Math.max(minCharge, Math.round((Math.ceil(distanceKm * 2) / 2) * perKm));
}
function istMinutesNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const h = +parts.find((p) => p.type === "hour").value % 24;
  const m = +parts.find((p) => p.type === "minute").value;
  return h * 60 + m;
}
function withinHours(start, end) {
  const cur = istMinutesNow();
  const mins = (s) => { const p = String(s || "00:00").split(":"); return (+p[0]) * 60 + (+p[1] || 0); };
  const a = mins(start), b = mins(end);
  if (a === b) return true;
  return a < b ? (cur >= a && cur < b) : (cur >= a || cur < b);
}
function makeOrderCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[bytes[i] % chars.length];
  return "BH-" + s;
}
function safeEqual(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* Fixed-window rate limit in D1 (shared across Worker instances).
   Returns true when the caller is OVER the limit. Fails open on DB error
   so a limiter hiccup never blocks real customers/admin. */
async function rateLimited(env, key, limit, windowSeconds) {
  try {
    const now = Math.floor(Date.now() / 1000);
    const windowStart = now - (now % windowSeconds);
    const row = await env.DB.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?,?,1)
       ON CONFLICT(key, window_start) DO UPDATE SET count = count + 1
       RETURNING count`).bind(key, windowStart).first();
    if (Math.random() < 0.02) {
      await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?")
        .bind(now - 86400).run().catch(() => {});
    }
    return row && Number(row.count) > limit;
  } catch (e) { return false; }
}
const clientIp = (request) => request.headers.get("cf-connecting-ip") || "local";
const cleanText = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const validTime = (v, fallback) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : fallback;
/* Photo/logo/QR URLs: only our own uploads or plain https images. */
const safeImageUrl = (v) => {
  const u = cleanText(v, 500);
  if (!u) return null;
  if (/^\/photos\/[0-9a-f-]{36}$/i.test(u)) return u;
  if (/^https:\/\/[^\s"'<>]+$/i.test(u)) return u;
  return null;
};

/* ---------- schema + seed (automatic, first request) ---------- */
async function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await env.DB.batch([
        env.DB.prepare("CREATE TABLE IF NOT EXISTS stores (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_bn TEXT, photo_url TEXT, is_open INTEGER NOT NULL DEFAULT 1, opens TEXT NOT NULL DEFAULT '09:00', closes TEXT NOT NULL DEFAULT '21:00', lat REAL, lng REAL, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE, name TEXT NOT NULL, name_bn TEXT, price REAL NOT NULL DEFAULT 0, unit TEXT, category TEXT NOT NULL DEFAULT 'other', photo_url TEXT, available INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, customer_name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, lat REAL, lng REAL, items TEXT NOT NULL DEFAULT '[]', items_total REAL NOT NULL DEFAULT 0, delivery_charge REAL NOT NULL DEFAULT 0, extra_charge REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0, distance_km REAL, payment_method TEXT NOT NULL DEFAULT 'cod', status TEXT NOT NULL DEFAULT 'new', cancel_reason TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), delivery_on INTEGER NOT NULL DEFAULT 1, delivery_start TEXT NOT NULL DEFAULT '09:00', delivery_end TEXT NOT NULL DEFAULT '21:00', per_km REAL NOT NULL DEFAULT 10, min_charge REAL NOT NULL DEFAULT 30, phone TEXT NOT NULL DEFAULT '+91 90000 00000', upi_id TEXT, upi_qr_url TEXT, customer_logo_url TEXT, admin_logo_url TEXT, admin_pin_salt TEXT, admin_pin_hash TEXT)"),
        env.DB.prepare("INSERT OR IGNORE INTO settings (id) VALUES (1)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS customers (phone TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT, last_login_at TEXT)"),
        env.DB.prepare("CREATE INDEX IF NOT EXISTS orders_phone_idx ON orders(phone, created_at DESC)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS push_subscriptions (endpoint TEXT PRIMARY KEY, role TEXT NOT NULL, phone TEXT, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS presence (session_id TEXT PRIMARY KEY, last_seen INTEGER NOT NULL)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_bn TEXT, sort_order INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (key, window_start))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS drivers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, pin_salt TEXT NOT NULL, pin_hash TEXT NOT NULL, is_online INTEGER NOT NULL DEFAULT 1, is_active INTEGER NOT NULL DEFAULT 1, last_seen_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
      ]);
      // Safe migration for databases created before these columns existed.
      for (const [table, column, type] of [
        ["settings", "customer_logo_url", "TEXT"],
        ["settings", "admin_logo_url", "TEXT"],
        ["orders", "updated_at", "TEXT"],
        ["orders", "extra_charge", "REAL NOT NULL DEFAULT 0"],
        ["customers", "lat", "REAL"],
        ["customers", "lng", "REAL"],
        ["orders", "driver_id", "TEXT"],
        ["push_subscriptions", "driver_id", "TEXT"],
        ["orders", "cancelled_by", "TEXT"],
      ]) {
        const cols = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
        if (!cols.results.some((c) => c.name === column)) {
          await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
        }
      }

      // Category sections: seed defaults once (Dry Fruits last). After that
      // the admin fully controls add/remove/rename/reorder/show-hide.
      const catRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM categories").first();
      if (!catRow || catRow.n === 0) {
        const cats = [
          ["fish", "Fish & Dry Fish", "মাছ ও শুঁটকি", 10],
          ["chicken", "Chicken", "চিকেন", 20],
          ["snacks", "Snacks", "স্ন্যাকস", 30],
          ["momos", "Momos", "মোমো", 40],
          ["sweets", "Sweets & Dahi", "মিষ্টি ও দই", 50],
          ["grocery", "Grocery", "মুদি বাজার", 60],
          ["other", "Other", "অন্যান্য", 70],
          ["dryfruits", "Dry Fruits", "ড্রাই ফ্রুটস", 80],
        ];
        await env.DB.batch(cats.map((c) => env.DB.prepare(
          "INSERT OR IGNORE INTO categories (id,name,name_bn,sort_order,visible) VALUES (?,?,?,?,1)"
        ).bind(...c)));
      }
      const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM stores").first();
      if (!row || row.n === 0) {
        const stores = [
          ["store-1", "BazarHub Main Store", "বাজারহাব মেইন স্টোর", 1, "09:00", "21:00", 26.3242, 89.4512],
          ["store-2", "Fresh Fish Corner", "ফ্রেশ ফিশ কর্নার", 1, "08:00", "20:00", 26.3260, 89.4480],
          ["store-3", "Momo & Snacks Point", "মোমো ও স্ন্যাকস পয়েন্ট", 0, "11:00", "21:00", 26.3210, 89.4550],
        ];
        const products = [
          ["p1", "store-2", "Small Dried Fish (Shutki)", "ছোট শুঁটকি মাছ", 120, "250g", "fish", 1],
          ["p2", "store-1", "Fried Chicken (4 pc)", "ফ্রাইড চিকেন (৪ পিস)", 199, "plate", "chicken", 1],
          ["p3", "store-3", "Chicken Patties (2 pc)", "চিকেন প্যাটিস (২ পিস)", 60, "plate", "snacks", 1],
          ["p4", "store-3", "Chicken Momos (8 pc)", "চিকেন মোমো (৮ পিস)", 99, "plate", "momos", 1],
          ["p5", "store-1", "Dahi Vada (4 pc)", "দই বড়া (৪ পিস)", 80, "plate", "sweets", 1],
          ["p6", "store-1", "Chicken Lollipop (6 pc)", "চিকেন ললিপপ (৬ পিস)", 149, "plate", "chicken", 1],
          ["p7", "store-2", "Rohu Fish Curry Cut", "রুই মাছ (কারি কাট)", 280, "500g", "fish", 0],
          ["p8", "store-1", "Basmati Rice", "বাসমতি চাল", 95, "1kg", "grocery", 1],
        ];
        const stmts = [];
        for (const s of stores) {
          stmts.push(env.DB.prepare(
            "INSERT OR IGNORE INTO stores (id,name,name_bn,is_open,opens,closes,lat,lng) VALUES (?,?,?,?,?,?,?,?)"
          ).bind(...s));
        }
        for (const p of products) {
          stmts.push(env.DB.prepare(
            "INSERT OR IGNORE INTO products (id,store_id,name,name_bn,price,unit,category,available) VALUES (?,?,?,?,?,?,?,?)"
          ).bind(...p));
        }
        await env.DB.batch(stmts);
      }
    })();
  }
  try { return await schemaReady; }
  catch (e) { schemaReady = null; throw e; }
}

/* ---------- row mappers ---------- */
const storeOut = (r) => ({ id: r.id, name: r.name, nameBn: r.name_bn || "", photoUrl: r.photo_url || "",
  isOpen: !!r.is_open, opens: r.opens, closes: r.closes, lat: r.lat, lng: r.lng });
const productOut = (r) => ({ id: r.id, storeId: r.store_id, name: r.name, nameBn: r.name_bn || "",
  price: Number(r.price), unit: r.unit || "", category: r.category, photoUrl: r.photo_url || "",
  available: !!r.available });
const settingsOut = (r) => ({ deliveryOn: !!r.delivery_on, deliveryStart: r.delivery_start,
  deliveryEnd: r.delivery_end, perKm: Number(r.per_km), minCharge: Number(r.min_charge),
  phone: r.phone || "", upiId: r.upi_id || "", upiQrUrl: r.upi_qr_url || "",
  customerLogoUrl: r.customer_logo_url || "", adminLogoUrl: r.admin_logo_url || "" });
const orderOut = (r) => ({ id: r.id, code: r.code, createdAt: r.created_at.replace(" ", "T") + "Z",
  customerName: r.customer_name, phone: r.phone, address: r.address, lat: r.lat, lng: r.lng,
  items: JSON.parse(r.items || "[]"), itemsTotal: Number(r.items_total),
  deliveryCharge: Number(r.delivery_charge), extraCharge: Number(r.extra_charge || 0), total: Number(r.total),
  distanceKm: r.distance_km == null ? null : Number(r.distance_km),
  paymentMethod: r.payment_method, status: r.status, cancelReason: r.cancel_reason || "",
  driverId: r.driver_id || null, driverName: r.driver_name || "", driverPhone: r.driver_phone || "",
  updatedAt: r.updated_at ? r.updated_at.replace(" ", "T") + "Z" : null });
/* Public tracking view: the order code is the key, so never expose the
   customer's name, phone, address or location here. */
const trackOut = (r) => ({ code: r.code, createdAt: r.created_at.replace(" ", "T") + "Z",
  items: JSON.parse(r.items || "[]"), itemsTotal: Number(r.items_total),
  deliveryCharge: Number(r.delivery_charge), extraCharge: Number(r.extra_charge || 0), total: Number(r.total),
  distanceKm: r.distance_km == null ? null : Number(r.distance_km),
  paymentMethod: r.payment_method, status: r.status, cancelReason: r.cancel_reason || "",
  driverName: r.driver_id ? (r.driver_name || "") : "",
  driverPhone: r.driver_id ? (r.driver_phone || "") : "",
  updatedAt: r.updated_at ? r.updated_at.replace(" ", "T") + "Z" : null });
const categoryOut = (r) => ({ id: r.id, name: r.name, nameBn: r.name_bn || "",
  sortOrder: Number(r.sort_order || 0), visible: !!r.visible });
/* Dry Fruits section always stays last, whatever the stored order. */
const CATEGORY_ORDER = "ORDER BY (id = 'dryfruits') ASC, sort_order ASC, created_at ASC, id ASC";
const ORDER_SELECT = "SELECT orders.*, drivers.name AS driver_name, drivers.phone AS driver_phone " +
  "FROM orders LEFT JOIN drivers ON drivers.id = orders.driver_id";
const driverOut = (r) => ({ id: r.id, name: r.name, phone: r.phone,
  isOnline: !!r.is_online, isActive: !!r.is_active,
  lastSeenAt: r.last_seen_at ? r.last_seen_at.replace(" ", "T") + "Z" : null,
  createdAt: r.created_at ? r.created_at.replace(" ", "T") + "Z" : null,
  stats: r.deliveries_total == null ? undefined : {
    deliveriesToday: Number(r.deliveries_today || 0), deliveriesTotal: Number(r.deliveries_total || 0),
    cashToday: Number(r.cash_today || 0), cashTotal: Number(r.cash_total || 0),
    deliveryToday: Number(r.delivery_today || 0), deliveryTotal: Number(r.delivery_total || 0),
    takenToday: Number(r.taken_today || 0), takenTotal: Number(r.taken_total || 0),
    cancelledToday: Number(r.cancelled_today || 0), cancelledTotal: Number(r.cancelled_total || 0),
    cancelledByRiderToday: Number(r.cancelled_by_rider_today || 0),
    cancelledByRiderTotal: Number(r.cancelled_by_rider_total || 0) } });
/* Per-driver stats: taken = orders assigned to the rider (accepted by him
   or assigned by main admin); delivered/cancelled are subsets of taken, so
   no double-counting. Cancelled-by-rider tracked via orders.cancelled_by.
   Cash/delivery below: delivered orders only. Cash = COD totals to hand over.
   "Today" is the IST calendar day the order was delivered (updated_at). */
const DRIVER_STATS_SELECT = `SELECT drivers.*,
  SUM(CASE WHEN orders.status='delivered' AND date(orders.updated_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN 1 ELSE 0 END) AS deliveries_today,
  SUM(CASE WHEN orders.status='delivered' THEN 1 ELSE 0 END) AS deliveries_total,
  SUM(CASE WHEN orders.status='delivered' AND orders.payment_method='cod' AND date(orders.updated_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN orders.total ELSE 0 END) AS cash_today,
  SUM(CASE WHEN orders.status='delivered' AND orders.payment_method='cod' THEN orders.total ELSE 0 END) AS cash_total,
  SUM(CASE WHEN orders.status='delivered' AND date(orders.updated_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN orders.delivery_charge+orders.extra_charge ELSE 0 END) AS delivery_today,
  SUM(CASE WHEN orders.status='delivered' THEN orders.delivery_charge+orders.extra_charge ELSE 0 END) AS delivery_total,
  SUM(CASE WHEN orders.id IS NOT NULL AND date(orders.created_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN 1 ELSE 0 END) AS taken_today,
  COUNT(orders.id) AS taken_total,
  SUM(CASE WHEN orders.status='cancelled' AND date(orders.updated_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN 1 ELSE 0 END) AS cancelled_today,
  SUM(CASE WHEN orders.status='cancelled' THEN 1 ELSE 0 END) AS cancelled_total,
  SUM(CASE WHEN orders.status='cancelled' AND orders.cancelled_by='driver' AND date(orders.updated_at,'+5 hours','30 minutes')=date('now','+5 hours','30 minutes') THEN 1 ELSE 0 END) AS cancelled_by_rider_today,
  SUM(CASE WHEN orders.status='cancelled' AND orders.cancelled_by='driver' THEN 1 ELSE 0 END) AS cancelled_by_rider_total
  FROM drivers LEFT JOIN orders ON orders.driver_id = drivers.id`;

async function getSettingsRow(env) {
  return env.DB.prepare("SELECT * FROM settings WHERE id = 1").first();
}

/* Delete an uploaded photo from KV once nothing references it any more
   (photo replaced, or its store/product deleted). Only our own
   /photos/<uuid> uploads qualify; shared/default assets and any URL still
   used by another store/product/QR/logo are never touched. Call AFTER the
   D1 row change so the reference check sees the new state. */
async function deletePhotoIfUnused(env, photoUrl) {
  const m = String(photoUrl || "").match(
    /^\/photos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  if (!m) return;
  const used = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM stores WHERE photo_url = ?1) +
            (SELECT COUNT(*) FROM products WHERE photo_url = ?1) +
            (SELECT COUNT(*) FROM settings WHERE upi_qr_url = ?1
               OR customer_logo_url = ?1 OR admin_logo_url = ?1) AS n`)
    .bind(photoUrl).first().catch(() => null);
  if (used && Number(used.n) === 0) {
    await env.PHOTOS.delete("photo:" + m[1]).catch(() => {});
  }
}

/* ---------- admin auth (PIN set on first visit, session cookie in KV) ---------- */
function sessionToken(request) {
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)bh_session=([a-f0-9]+)/);
  return m ? m[1] : null;
}
/* Session value in KV: JSON {role:"admin"} or {role:"driver",driverId}.
   Legacy value "1" (sessions from before the driver system) = main admin. */
async function getSession(request, env) {
  const token = sessionToken(request);
  if (!token) return null;
  const raw = await env.PHOTOS.get("session:" + token);
  if (!raw) return null;
  if (raw === "1") return { role: "admin", driverId: null };
  try {
    const data = JSON.parse(raw);
    if (data.role === "admin") return { role: "admin", driverId: null };
    if (data.role === "driver" && data.driverId) {
      await ensureSchema(env);
      const driver = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?")
        .bind(data.driverId).first();
      if (!driver || !driver.is_active) return null; // deactivated = logged out
      return { role: "driver", driverId: driver.id, driver };
    }
  } catch (e) {}
  return null;
}
async function isAdmin(request, env) {
  const session = await getSession(request, env);
  return !!session && session.role === "admin";
}
async function startSession(env, data = { role: "admin" }) {
  const token = randomToken();
  await env.PHOTOS.put("session:" + token, JSON.stringify(data),
    { expirationTtl: 60 * 60 * 24 * 180 });
  return `bh_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}`;
}
/* 4-digit rider PIN: auto-generated on creation, main
   admin can also set/change a chosen 4-digit code anytime. Never trivial
   (0000/1234/1111/1212...), never equal to the main admin PIN or another
   rider's PIN. Stored hashed; shown only at create/change moment. */
function pinLooksWeak(pin) {
  if (/^(\d)\1{3}$/.test(pin)) return true;               // 1111
  if (/^(\d\d)\1$/.test(pin)) return true;                 // 1212
  let asc = true, desc = true;
  for (let i = 1; i < 4; i++) {
    if (+pin[i] !== +pin[i - 1] + 1) asc = false;
    if (+pin[i] !== +pin[i - 1] - 1) desc = false;
  }
  return asc || desc;                                        // 1234 / 4321
}
async function pinInUse(env, pin, excludeDriverId) {
  const settings = await getSettingsRow(env);
  if (settings.admin_pin_hash &&
      safeEqual(await sha256Hex(settings.admin_pin_salt + ":" + pin), settings.admin_pin_hash)) return true;
  const drivers = await env.DB.prepare("SELECT id, pin_salt, pin_hash FROM drivers").all();
  for (const d of drivers.results) {
    if (excludeDriverId && d.id === excludeDriverId) continue;
    if (safeEqual(await sha256Hex(d.pin_salt + ":" + pin), d.pin_hash)) return true;
  }
  return false;
}
async function generateDriverPin(env, excludeDriverId) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 9000 + 1000);
    if (pinLooksWeak(pin)) continue;
    if (await pinInUse(env, pin, excludeDriverId)) continue;
    return pin;
  }
  throw new Error("Could not generate PIN");
}
/* PIN change / deactivation: kill the rider's existing sessions so the
   old PIN (and any phone still logged in with it) stops working at once. */
async function invalidateDriverSessions(env, driverId) {
  try {
    let cursor;
    do {
      const page = await env.PHOTOS.list({ prefix: "session:", cursor });
      for (const key of page.keys) {
        const raw = await env.PHOTOS.get(key.name);
        if (!raw || raw === "1") continue;
        try {
          const data = JSON.parse(raw);
          if (data.role === "driver" && data.driverId === driverId) {
            await env.PHOTOS.delete(key.name);
          }
        } catch (e) {}
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
  } catch (e) { /* getSession still blocks deactivated riders */ }
}

/* ---------- customer login (name + mobile number, no OTP/password) ----------
   Simple login: name + phone, stays logged in on the device
   via an HttpOnly session cookie (token in KV, 180 days). Note: without OTP
   this does not prove ownership of the number — OTP can be added later. */
function normalizePhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
const customerOut = (r) => ({ name: r.name, phone: r.phone, address: r.address || "", lat: r.lat ?? null, lng: r.lng ?? null });
const validLatLng = (lat, lng) => lat != null && lng != null && isFinite(Number(lat)) && isFinite(Number(lng)) && Number(lat) >= -90 && Number(lat) <= 90 && Number(lng) >= -180 && Number(lng) <= 180;
function customerSessionToken(request) {
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)bh_customer=([a-f0-9]+)/);
  return m ? m[1] : null;
}
async function customerPhone(request, env) {
  const token = customerSessionToken(request);
  if (!token) return null;
  return (await env.PHOTOS.get("custsession:" + token)) || null;
}
async function startCustomerSession(env, phone) {
  const token = randomToken();
  await env.PHOTOS.put("custsession:" + token, phone, { expirationTtl: 60 * 60 * 24 * 180 });
  return `bh_customer=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}`;
}

/* ---------- web push notifications ----------
   Customer: order-status updates. Admin: new-order alerts (with ringtone
   when the admin app is open). Works when the installed app is closed,
   as long as the customer/admin allowed notifications once. */
async function notifyPush(env, role, phone, payload, subject) {
  try {
    const rows = phone
      ? await env.DB.prepare(
          "SELECT * FROM push_subscriptions WHERE role = ? AND phone = ?").bind(role, phone).all()
      : await env.DB.prepare(
          "SELECT * FROM push_subscriptions WHERE role = ?").bind(role).all();
    await Promise.all(rows.results.map(async (r) => {
      try {
        const status = await sendPush(env,
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, subject);
        if (status === 404 || status === 410) {
          await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")
            .bind(r.endpoint).run();
        }
      } catch (e) { /* one dead phone must not break ordering */ }
    }));
  } catch (e) { /* push is best-effort */ }
}
/* New-order alert: main admin + every online, active rider who allowed
   notifications. Offline/deactivated riders get nothing. */
async function notifyNewOrder(env, payload, subject) {
  try {
    const rows = await env.DB.prepare(
      `SELECT push_subscriptions.* FROM push_subscriptions
       LEFT JOIN drivers ON drivers.id = push_subscriptions.driver_id
       WHERE push_subscriptions.role = 'admin'
          OR (push_subscriptions.role = 'driver' AND drivers.is_active = 1 AND drivers.is_online = 1)`
    ).all();
    await Promise.all(rows.results.map(async (r) => {
      try {
        const status = await sendPush(env,
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, subject);
        if (status === 404 || status === 410) {
          await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")
            .bind(r.endpoint).run();
        }
      } catch (e) {}
    }));
  } catch (e) { /* push is best-effort */ }
}
async function notifyDriver(env, driverId, payload, subject) {
  try {
    const rows = await env.DB.prepare(
      "SELECT * FROM push_subscriptions WHERE role = 'driver' AND driver_id = ?")
      .bind(driverId).all();
    await Promise.all(rows.results.map(async (r) => {
      try { await sendPush(env, { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload, subject); }
      catch (e) {}
    }));
  } catch (e) {}
}
const STATUS_PUSH = {
  accepted: "Your order is accepted ✓",
  collected: "Collected from the store",
  out_for_delivery: "Out for delivery 🛵",
  delivered: "Delivered. Enjoy! 🎉",
  cancelled: "Your order was cancelled",
};

/* ---------- API ---------- */
async function api(request, env, url) {
  await ensureSchema(env);
  const path = url.pathname;
  const method = request.method;
  /* CSRF defence: state-changing API calls must come from our own pages.
     (Session cookies are also HttpOnly + SameSite=Lax.) */
  if (method !== "GET" && method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin) {
      let originHost = null;
      try { originHost = new URL(origin).host; } catch (e) {}
      if (originHost !== url.host) return err("Forbidden", 403);
    }
    const len = Number(request.headers.get("content-length") || 0);
    const cap = path === "/api/admin/upload" ? 3 * 1024 * 1024 : 64 * 1024;
    if (len > cap) return err("Request too large", 413);
  }
  const isJson = (request.headers.get("content-type") || "").includes("application/json");
  let body = {};
  if (method !== "GET" && method !== "DELETE" && isJson) {
    const text = await request.text().catch(() => "");
    if (text.length > 64 * 1024) return err("Request too large", 413);
    try { body = JSON.parse(text || "{}"); } catch (e) { body = {}; }
    if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  }

  if (path === "/api/bootstrap" && method === "GET") {
    const [settings, stores, products, categories] = await Promise.all([
      getSettingsRow(env),
      env.DB.prepare("SELECT * FROM stores ORDER BY created_at").all(),
      env.DB.prepare("SELECT * FROM products ORDER BY created_at").all(),
      env.DB.prepare("SELECT * FROM categories " + CATEGORY_ORDER).all(),
    ]);
    return json({ settings: settingsOut(settings),
      stores: stores.results.map(storeOut), products: products.results.map(productOut),
      categories: categories.results.map(categoryOut) });
  }

  /* ----- live presence (anonymous heartbeat, no personal data) ----- */
  if (path === "/api/presence" && method === "POST") {
    const sid = String(body.sessionId || "");
    if (!/^[A-Za-z0-9-]{8,64}$/.test(sid)) return err("Invalid session");
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      "INSERT INTO presence (session_id, last_seen) VALUES (?,?) ON CONFLICT(session_id) DO UPDATE SET last_seen=excluded.last_seen"
    ).bind(sid, now).run();
    if (Math.random() < 0.05) {
      await env.DB.prepare("DELETE FROM presence WHERE last_seen < ?").bind(now - 3600).run();
    }
    return json({ ok: true });
  }

  /* ----- web push subscription ----- */
  if (path === "/api/push/public-key" && method === "GET") {
    const keys = await getVapidKeys(env);
    return json({ publicKey: keys.publicKey });
  }
  if (path === "/api/push/subscribe" && method === "POST") {
    const sub = body.subscription || {};
    const role = ["admin", "driver"].includes(body.role) ? body.role : "customer";
    const pushSession = role === "customer" ? null : await getSession(request, env);
    if (role === "admin" && (!pushSession || pushSession.role !== "admin")) return err("Unauthorized", 401);
    if (role === "driver" && (!pushSession || pushSession.role !== "driver")) return err("Unauthorized", 401);
    if (!sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
      return err("Invalid subscription");
    }
    /* Only real browser push services — the server later POSTs to this
       URL, so arbitrary endpoints would be an SSRF hole. */
    let pushHost = "";
    try { const u = new URL(String(sub.endpoint)); if (u.protocol === "https:") pushHost = u.hostname; } catch (e) {}
    const pushOk = pushHost === "fcm.googleapis.com" || pushHost === "web.push.apple.com" ||
      pushHost.endsWith(".push.services.mozilla.com") ||
      pushHost.endsWith(".notify.windows.com") || pushHost === "updates.push.services.mozilla.com";
    if (!pushOk) return err("Invalid subscription");
    if (await rateLimited(env, "push:" + clientIp(request), 30, 3600)) {
      return err("Too many requests. Try again later.", 429);
    }
    const phone = role === "customer" ? await customerPhone(request, env) : null;
    const driverId = role === "driver" ? pushSession.driverId : null;
    await env.DB.prepare(
      `INSERT INTO push_subscriptions (endpoint, role, phone, driver_id, p256dh, auth) VALUES (?,?,?,?,?,?)
       ON CONFLICT(endpoint) DO UPDATE SET role=excluded.role,
         phone=COALESCE(excluded.phone, push_subscriptions.phone),
         driver_id=excluded.driver_id,
         p256dh=excluded.p256dh, auth=excluded.auth`
    ).bind(String(sub.endpoint).slice(0, 1000), role, phone, driverId,
           String(sub.keys.p256dh).slice(0, 500), String(sub.keys.auth).slice(0, 200)).run();
    return json({ ok: true });
  }
  if (path === "/api/push/unsubscribe" && method === "POST") {
    if (body.endpoint) {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")
        .bind(String(body.endpoint)).run();
    }
    return json({ ok: true });
  }

  /* ----- customer login / profile / my orders ----- */
  if (path === "/api/customer/login" && method === "POST") {
    if (await rateLimited(env, "custlogin:" + clientIp(request), 30, 900)) {
      return err("Too many attempts. Try again later.", 429);
    }
    const name = String(body.name || "").trim().slice(0, 80);
    const phone = normalizePhone(body.phone);
    if (!name) return err("Please enter your name");
    if (!phone) return err("Enter a valid 10-digit mobile number");
    const existing = await env.DB.prepare("SELECT * FROM customers WHERE phone = ?").bind(phone).first();
    const address = String(body.address || "").trim().slice(0, 500) || (existing && existing.address) || null;
    const lLat = validLatLng(body.lat, body.lng) ? Number(body.lat) : null;
    const lLng = validLatLng(body.lat, body.lng) ? Number(body.lng) : null;
    await env.DB.prepare(
      `INSERT INTO customers (phone,name,address,lat,lng,updated_at,last_login_at)
       VALUES (?,?,?,?,?,datetime('now'),datetime('now'))
       ON CONFLICT(phone) DO UPDATE SET name=excluded.name,
         address=COALESCE(excluded.address, customers.address),
         lat=COALESCE(excluded.lat, customers.lat),
         lng=COALESCE(excluded.lng, customers.lng),
         updated_at=datetime('now'), last_login_at=datetime('now')`
    ).bind(phone, name, address, lLat, lLng).run();
    const row = await env.DB.prepare("SELECT * FROM customers WHERE phone = ?").bind(phone).first();
    return json({ customer: customerOut(row) }, 200,
      { "set-cookie": await startCustomerSession(env, phone) });
  }
  if (path === "/api/customer/me" && method === "GET") {
    const phone = await customerPhone(request, env);
    if (!phone) return json({ customer: null });
    const row = await env.DB.prepare("SELECT * FROM customers WHERE phone = ?").bind(phone).first();
    return json({ customer: row ? customerOut(row) : null });
  }
  if (path === "/api/customer/logout" && method === "POST") {
    const token = customerSessionToken(request);
    if (token) await env.PHOTOS.delete("custsession:" + token);
    return json({ ok: true }, 200,
      { "set-cookie": "bh_customer=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
  }
  if (path === "/api/customer/profile" && method === "PUT") {
    const phone = await customerPhone(request, env);
    if (!phone) return err("Please login first", 401);
    const name = String(body.name || "").trim().slice(0, 80);
    if (!name) return err("Please enter your name");
    const pLat = validLatLng(body.lat, body.lng) ? Number(body.lat) : null;
    const pLng = validLatLng(body.lat, body.lng) ? Number(body.lng) : null;
    await env.DB.prepare(
      "UPDATE customers SET name=?, address=?, lat=COALESCE(?,lat), lng=COALESCE(?,lng), updated_at=datetime('now') WHERE phone=?"
    ).bind(name, String(body.address || "").trim().slice(0, 500) || null, pLat, pLng, phone).run();
    const row = await env.DB.prepare("SELECT * FROM customers WHERE phone = ?").bind(phone).first();
    return json({ customer: customerOut(row) });
  }
  if (path === "/api/customer/orders" && method === "GET") {
    const phone = await customerPhone(request, env);
    if (!phone) return err("Please login first", 401);
    const rows = await env.DB.prepare(
      ORDER_SELECT + " WHERE orders.phone = ? ORDER BY orders.created_at DESC LIMIT 50").bind(phone).all();
    return json({ orders: rows.results.map(trackOut) });
  }

  if (path === "/api/orders" && method === "POST") {
    if (await rateLimited(env, "order:" + clientIp(request), 20, 3600)) {
      return err("Too many orders. Please wait a little and try again.", 429);
    }
    const settings = await getSettingsRow(env);
    if (!settings.delivery_on || !withinHours(settings.delivery_start, settings.delivery_end)) {
      return err("Delivery is currently unavailable", 403);
    }
    // Logged-in customers: order is linked to their phone; profile is kept
    // up to date with the name/address used. Guest checkout still works.
    const sessionPhone = await customerPhone(request, env);
    const name = String(body.customerName || "").trim().slice(0, 80);
    const phone = sessionPhone || normalizePhone(body.phone) || "";
    const address = String(body.address || "").trim().slice(0, 500);
    const itemsIn = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
    if (!name || !phone || !address || !itemsIn.length) return err("Invalid order details");
    if (sessionPhone) {
      const oLat = validLatLng(body.lat, body.lng) ? Number(body.lat) : null;
      const oLng = validLatLng(body.lat, body.lng) ? Number(body.lng) : null;
      await env.DB.prepare(
        "UPDATE customers SET name=?, address=?, lat=COALESCE(?,lat), lng=COALESCE(?,lng), updated_at=datetime('now') WHERE phone=?"
      ).bind(name, address, oLat, oLng, sessionPhone).run();
    }

    // Prices and availability always come from the database, never the client.
    const items = [];
    let itemsTotal = 0, distanceKm = null;
    for (const it of itemsIn) {
      const qty = Math.max(1, Math.min(50, parseInt(it.qty, 10) || 1));
      const p = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(it.productId).first();
      if (!p || !p.available) return err("A product is unavailable", 409);
      const store = await env.DB.prepare("SELECT * FROM stores WHERE id = ?").bind(p.store_id).first();
      if (!store || !store.is_open || !withinHours(store.opens, store.closes)) {
        return err("A store is closed", 409);
      }
      items.push({ productId: p.id, name: p.name, nameBn: p.name_bn || "", storeId: p.store_id,
                   price: Number(p.price), qty });
      itemsTotal += Number(p.price) * qty;
      if (validLatLng(body.lat, body.lng) && store.lat != null && store.lng != null) {
        const d = haversineKm(Number(body.lat), Number(body.lng), store.lat, store.lng); // customer lat,lng -> store lat,lng
        distanceKm = distanceKm == null ? d : Math.max(distanceKm, d);
      }
    }
    const charge = deliveryCharge(distanceKm, Number(settings.per_km), Number(settings.min_charge));
    const order = {
      id: crypto.randomUUID(), code: makeOrderCode(), customerName: name, phone, address,
      lat: validLatLng(body.lat, body.lng) ? Number(body.lat) : null,
      lng: validLatLng(body.lat, body.lng) ? Number(body.lng) : null,
      items, itemsTotal, deliveryCharge: charge, total: itemsTotal + charge,
      distanceKm: distanceKm == null ? null : Math.round(distanceKm * 10) / 10,
      paymentMethod: body.paymentMethod === "upi" ? "upi" : "cod",
    };
    for (let attempt = 0; ; attempt++) {
      try {
        await env.DB.prepare(
          `INSERT INTO orders (id,code,customer_name,phone,address,lat,lng,items,items_total,
            delivery_charge,total,distance_km,payment_method,status,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'new',datetime('now'))`
        ).bind(order.id, order.code, order.customerName, order.phone, order.address, order.lat, order.lng,
               JSON.stringify(order.items), order.itemsTotal, order.deliveryCharge, order.total,
               order.distanceKm, order.paymentMethod).run();
        break;
      } catch (e) {
        if (attempt >= 4 || !/unique/i.test(String(e && e.message))) throw e;
        order.code = makeOrderCode(); // rare code collision: pick a fresh code
      }
    }
    const saved = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(order.id).first();
    await notifyNewOrder(env, {
      title: "🔔 New order! " + saved.code,
      body: name + " · ₹" + order.total + " · " + (order.paymentMethod === "upi" ? "UPI" : "Cash on delivery"),
      url: "/admin/", tag: "order-" + saved.code,
    }, url.origin);
    return json({ order: orderOut(saved) }, 201);
  }

  const trackMatch = path.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
  if (trackMatch && method === "GET") {
    if (await rateLimited(env, "track:" + clientIp(request), 120, 3600)) {
      return err("Too many requests. Try again later.", 429);
    }
    const row = await env.DB.prepare(ORDER_SELECT + " WHERE orders.code = ?")
      .bind(trackMatch[1].toUpperCase()).first();
    return row ? json({ order: trackOut(row) }) : err("Order not found", 404);
  }

  /* ----- admin auth ----- */
  if (path === "/api/admin/status" && method === "GET") {
    const settings = await getSettingsRow(env);
    const session = await getSession(request, env);
    return json({ setupRequired: !settings.admin_pin_hash, loggedIn: !!session,
      role: session ? session.role : null,
      driver: session && session.role === "driver" ? driverOut(session.driver) : null });
  }
  if (path === "/api/admin/setup" && method === "POST") {
    const settings = await getSettingsRow(env);
    if (settings.admin_pin_hash) return err("Admin PIN already set", 409);
    const pin = String(body.pin || "");
    if (!/^\d{4,8}$/.test(pin)) return err("PIN must be 4-8 digits");
    const salt = randomToken().slice(0, 16);
    const hash = await sha256Hex(salt + ":" + pin);
    await env.DB.prepare("UPDATE settings SET admin_pin_salt = ?, admin_pin_hash = ? WHERE id = 1")
      .bind(salt, hash).run();
    return json({ ok: true }, 200, { "set-cookie": await startSession(env) });
  }
  if (path === "/api/admin/login" && method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "local";
    const attemptsKey = "login-attempts:" + ip;
    const attempts = parseInt((await env.PHOTOS.get(attemptsKey)) || "0", 10);
    if (attempts >= 10) return err("Too many attempts. Try again later.", 429);
    const settings = await getSettingsRow(env);
    if (!settings.admin_pin_hash) return err("Setup required", 409);
    const pin = String(body.pin || "").slice(0, 16);
    const hash = await sha256Hex(settings.admin_pin_salt + ":" + pin);
    if (safeEqual(hash, settings.admin_pin_hash)) {
      await env.PHOTOS.delete(attemptsKey);
      return json({ ok: true, role: "admin" }, 200, { "set-cookie": await startSession(env) });
    }
    // Rider login: the PIN itself identifies the rider (no name picking,
    // so an order can never be accepted under the wrong name).
    const drivers = await env.DB.prepare("SELECT * FROM drivers WHERE is_active = 1").all();
    for (const driver of drivers.results) {
      if (safeEqual(await sha256Hex(driver.pin_salt + ":" + pin), driver.pin_hash)) {
        await env.PHOTOS.delete(attemptsKey);
        await env.DB.prepare(
          "UPDATE drivers SET is_online = 1, last_seen_at = datetime('now') WHERE id = ?")
          .bind(driver.id).run();
        const fresh = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?").bind(driver.id).first();
        return json({ ok: true, role: "driver", driver: driverOut(fresh) }, 200,
          { "set-cookie": await startSession(env, { role: "driver", driverId: driver.id }) });
      }
    }
    await env.PHOTOS.put(attemptsKey, String(attempts + 1), { expirationTtl: 900 });
    await sleep(600); // slow down PIN guessing
    return err("Wrong PIN", 401);
  }
  if (path === "/api/admin/logout" && method === "POST") {
    const session = await getSession(request, env);
    if (session && session.role === "driver") {
      // Logged out = offline: no new-order alerts until next login.
      await env.DB.prepare("UPDATE drivers SET is_online = 0 WHERE id = ?")
        .bind(session.driverId).run();
    }
    const token = sessionToken(request);
    if (token) await env.PHOTOS.delete("session:" + token);
    return json({ ok: true }, 200, { "set-cookie": "bh_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
  }

  /* ----- everything below needs admin or rider login -----
     Main admin: full control. Rider: orders only (enforced here on the
     server, not just hidden in the UI). */
  if (path.startsWith("/api/admin/")) {
    const session = await getSession(request, env);
    if (!session) return err("Unauthorized", 401);
    const isMainAdmin = session.role === "admin";
    if (!isMainAdmin) {
      const driverAllowed =
        (path === "/api/admin/orders" && method === "GET") ||
        (path === "/api/admin/me" && method === "GET") ||
        (path === "/api/admin/driver/online" && method === "POST") ||
        (/^\/api\/admin\/orders\/[^/]+$/.test(path) && method === "PATCH");
      if (!driverAllowed) return err("Riders cannot access this", 403);
      await env.DB.prepare("UPDATE drivers SET last_seen_at = datetime('now') WHERE id = ?")
        .bind(session.driverId).run();
    }

    if (path === "/api/admin/me" && method === "GET") {
      if (isMainAdmin) return json({ role: "admin", driver: null });
      const row = await env.DB.prepare(DRIVER_STATS_SELECT + " WHERE drivers.id = ? GROUP BY drivers.id")
        .bind(session.driverId).first();
      return json({ role: "driver", driver: driverOut(row) });
    }
    if (path === "/api/admin/driver/online" && method === "POST") {
      if (isMainAdmin) return err("Only riders have online/offline", 403);
      await env.DB.prepare("UPDATE drivers SET is_online = ?, last_seen_at = datetime('now') WHERE id = ?")
        .bind(body.online ? 1 : 0, session.driverId).run();
      const row = await env.DB.prepare(DRIVER_STATS_SELECT + " WHERE drivers.id = ? GROUP BY drivers.id")
        .bind(session.driverId).first();
      return json({ driver: driverOut(row) });
    }

    /* ----- rider management (main admin only) ----- */
    if (path === "/api/admin/drivers" && method === "GET") {
      const rows = await env.DB.prepare(
        DRIVER_STATS_SELECT + " GROUP BY drivers.id ORDER BY drivers.created_at").all();
      return json({ drivers: rows.results.map(driverOut) });
    }
    if (path === "/api/admin/drivers" && method === "POST") {
      const name = String(body.name || "").trim().slice(0, 80);
      const phone = normalizePhone(body.phone);
      if (!name) return err("Enter the rider's name");
      if (!phone) return err("Enter a valid 10-digit mobile number");
      const pin = await generateDriverPin(env);
      const salt = randomToken().slice(0, 16);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO drivers (id,name,phone,pin_salt,pin_hash,is_online,is_active) VALUES (?,?,?,?,?,0,1)")
        .bind(id, name, phone, salt, await sha256Hex(salt + ":" + pin)).run();
      const row = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?").bind(id).first();
      // PIN is shown to the main admin only here (and on reset) — it is
      // stored hashed, so it can never be shown again afterwards.
      return json({ driver: driverOut(row), pin }, 201);
    }
    const driverResetMatch = path.match(/^\/api\/admin\/drivers\/([^/]+)\/reset-pin$/);
    if (driverResetMatch && method === "POST") {
      const existing = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?")
        .bind(driverResetMatch[1]).first();
      if (!existing) return err("Rider not found", 404);
      // No pin in body = auto-generate; pin in body = main admin's chosen code.
      let pin = body.pin == null || body.pin === "" ? null : String(body.pin);
      if (pin !== null) {
        if (!/^\d{4}$/.test(pin)) return err("PIN must be exactly 4 digits");
        if (pinLooksWeak(pin)) return err("PIN is too easy to guess (like 1234 or 1111). Pick another 4-digit PIN.");
        if (await pinInUse(env, pin, existing.id)) {
          return err("This PIN is already used by the main admin or another rider. Pick a different PIN.", 409);
        }
      } else {
        pin = await generateDriverPin(env, existing.id);
      }
      const salt = randomToken().slice(0, 16);
      await env.DB.prepare("UPDATE drivers SET pin_salt = ?, pin_hash = ? WHERE id = ?")
        .bind(salt, await sha256Hex(salt + ":" + pin), existing.id).run();
      await invalidateDriverSessions(env, existing.id);
      return json({ driver: driverOut(existing), pin });
    }
    const driverMatch = path.match(/^\/api\/admin\/drivers\/([^/]+)$/);
    if (driverMatch && method === "PUT") {
      const existing = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?")
        .bind(driverMatch[1]).first();
      if (!existing) return err("Rider not found", 404);
      const name = String(body.name || existing.name).trim().slice(0, 80);
      const phone = body.phone == null ? existing.phone : normalizePhone(body.phone);
      if (!name) return err("Enter the rider's name");
      if (!phone) return err("Enter a valid 10-digit mobile number");
      const isActive = body.isActive == null ? existing.is_active : (body.isActive ? 1 : 0);
      await env.DB.prepare(
        "UPDATE drivers SET name = ?, phone = ?, is_active = ?, is_online = CASE WHEN ? = 0 THEN 0 ELSE is_online END WHERE id = ?")
        .bind(name, phone, isActive, isActive, existing.id).run();
      if (!isActive) await invalidateDriverSessions(env, existing.id);
      const row = await env.DB.prepare(DRIVER_STATS_SELECT + " WHERE drivers.id = ? GROUP BY drivers.id")
        .bind(existing.id).first();
      return json({ driver: driverOut(row) });
    }
    if (driverMatch && method === "DELETE") {
      const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE driver_id = ?")
        .bind(driverMatch[1]).first();
      if (used && used.n > 0) {
        return err("This rider has delivery history. Deactivate instead of deleting.", 409);
      }
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE driver_id = ?").bind(driverMatch[1]).run();
      await env.DB.prepare("DELETE FROM drivers WHERE id = ?").bind(driverMatch[1]).run();
      return json({ ok: true });
    }

    if (path === "/api/admin/presence" && method === "GET") {
      const now = Math.floor(Date.now() / 1000);
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM presence WHERE last_seen >= ?").bind(now - 60).first();
      return json({ live: row ? Number(row.n) : 0, windowSeconds: 60 });
    }
    if (path === "/api/admin/orders" && method === "GET") {
      // Rider sees: new orders waiting + his own orders. Other riders'
      // assigned orders (and customer details) stay hidden from him.
      const rows = isMainAdmin
        ? await env.DB.prepare(ORDER_SELECT + " ORDER BY orders.created_at DESC LIMIT 200").all()
        : await env.DB.prepare(
            ORDER_SELECT + " WHERE orders.status = 'new' OR orders.driver_id = ? " +
            "ORDER BY orders.created_at DESC LIMIT 200").bind(session.driverId).all();
      return json({ orders: rows.results.map(orderOut) });
    }
    const orderMatch = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (orderMatch && method === "PATCH") {
      const allowed = ["accepted", "collected", "out_for_delivery", "delivered", "cancelled"];
      if (!allowed.includes(body.status)) return err("Invalid status");
      const existing = await env.DB.prepare(ORDER_SELECT + " WHERE orders.id = ?")
        .bind(orderMatch[1]).first();
      if (!existing) return err("Order not found", 404);
      const flow = { new: ["accepted", "cancelled"], accepted: ["collected", "cancelled"],
        collected: ["out_for_delivery", "cancelled"], out_for_delivery: ["delivered", "cancelled"],
        delivered: [], cancelled: [] };
      // Extra delivery charge: added while accepting a new order (after
      // seeing the customer's address/distance). Blank/absent = no extra.
      let extraCharge = Number(existing.extra_charge || 0);
      if (body.extraCharge != null && body.extraCharge !== "") {
        const parsed = Number(body.extraCharge);
        if (!isFinite(parsed) || parsed < 0 || parsed > 10000) return err("Invalid extra charge");
        if (existing.status === "new" && body.status === "accepted") {
          extraCharge = Math.round(parsed);
        }
      }
      const newTotal = Number(existing.items_total) + Number(existing.delivery_charge) + extraCharge;

      if (existing.status === "new" && body.status === "accepted") {
        // Accept = atomic assignment lock. Whoever's update lands first
        // owns the order; everyone else gets "already taken".
        let assignDriverId = null;
        if (!isMainAdmin) {
          const me = await env.DB.prepare("SELECT * FROM drivers WHERE id = ?")
            .bind(session.driverId).first();
          if (!me || !me.is_active) return err("Rider account is deactivated", 403);
          if (!me.is_online) {
            return err("You are offline. Go online to accept new orders. / আপনি অফলাইন আছেন। অর্ডার নিতে অনলাইন করুন।", 403);
          }
          assignDriverId = session.driverId;
        } else if (body.driverId) {
          const chosen = await env.DB.prepare("SELECT * FROM drivers WHERE id = ? AND is_active = 1")
            .bind(String(body.driverId)).first();
          if (!chosen) return err("Selected rider not found", 404);
          assignDriverId = chosen.id;
        }
        const res = await env.DB.prepare(
          `UPDATE orders SET status = 'accepted', driver_id = ?, extra_charge = ?, total = ?,
             cancel_reason = NULL, updated_at = datetime('now')
           WHERE id = ? AND status = 'new' AND driver_id IS NULL`)
          .bind(assignDriverId, extraCharge, newTotal, orderMatch[1]).run();
        if (!res.meta || res.meta.changes === 0) {
          const now = await env.DB.prepare(ORDER_SELECT + " WHERE orders.id = ?")
            .bind(orderMatch[1]).first();
          const who = now && now.driver_name ? now.driver_name : "";
          return err(who
            ? "Already taken by " + who + " / এই অর্ডারটা " + who + " নিয়ে নিয়েছে"
            : "This order is no longer available", 409);
        }
        if (isMainAdmin && assignDriverId) {
          await notifyDriver(env, assignDriverId, {
            title: "🛵 Order assigned to you · " + existing.code,
            body: existing.customer_name + " · ₹" + newTotal,
            url: "/admin/", tag: "order-" + existing.code,
          }, url.origin);
        }
      } else {
        if (body.status === "accepted" && existing.status !== "new") {
          return err(existing.driver_name
            ? "Already taken by " + existing.driver_name + " / এই অর্ডারটা " + existing.driver_name + " নিয়ে নিয়েছে"
            : "This order is already " + existing.status, 409);
        }
        if (!flow[existing.status].includes(body.status)) {
          return err("Order is already " + existing.status, 409);
        }
        if (!isMainAdmin && existing.driver_id !== session.driverId) {
          return err(existing.driver_name
            ? "Already taken by " + existing.driver_name + " / এই অর্ডারটা " + existing.driver_name + " নিয়ে নিয়েছে"
            : "This order is not assigned to you", 403);
        }
        // Main admin may (re)assign a rider on an already-accepted order.
        let driverId = existing.driver_id;
        if (isMainAdmin && body.driverId !== undefined) {
          if (!body.driverId) driverId = null;
          else {
            const chosen = await env.DB.prepare("SELECT * FROM drivers WHERE id = ? AND is_active = 1")
              .bind(String(body.driverId)).first();
            if (!chosen) return err("Selected rider not found", 404);
            driverId = chosen.id;
          }
        }
        await env.DB.prepare(
          `UPDATE orders SET status = ?, cancel_reason = ?, extra_charge = ?, total = ?,
             driver_id = ?, cancelled_by = ?, updated_at = datetime('now') WHERE id = ?`)
          .bind(body.status, cleanText(body.cancelReason, 200) || null, extraCharge, newTotal, driverId,
                body.status === "cancelled" ? (isMainAdmin ? "admin" : "driver") : existing.cancelled_by,
                orderMatch[1]).run();
        if (isMainAdmin && driverId && driverId !== existing.driver_id) {
          await notifyDriver(env, driverId, {
            title: "🛵 Order assigned to you · " + existing.code,
            body: existing.customer_name + " · ₹" + newTotal,
            url: "/admin/", tag: "order-" + existing.code,
          }, url.origin);
        }
      }
      const row = await env.DB.prepare(ORDER_SELECT + " WHERE orders.id = ?").bind(orderMatch[1]).first();
      if (row && STATUS_PUSH[body.status]) {
        await notifyPush(env, "customer", row.phone, {
          title: "BazarHub · " + row.code,
          body: STATUS_PUSH[body.status] +
            (body.status === "accepted"
              ? " · Total ₹" + Number(row.total) +
                (Number(row.extra_charge) > 0 ? " (incl. extra delivery charge ₹" + Number(row.extra_charge) + ")" : "") +
                (row.driver_name ? " · Delivery by " + row.driver_name : "")
              : "") +
            (body.status === "cancelled" && body.cancelReason ? " (" + cleanText(body.cancelReason, 200) + ")" : ""),
          url: "/", tag: "order-" + row.code,
        }, url.origin);
      }
      return json({ order: orderOut(row) });
    }

    if (path === "/api/admin/stores" && method === "POST") {
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO stores (id,name,name_bn,photo_url,is_open,opens,closes,lat,lng)
         VALUES (?,?,?,?,?,?,?,?,?)`
      ).bind(id, cleanText(body.name, 120), cleanText(body.nameBn, 120) || null,
             safeImageUrl(body.photoUrl), body.isOpen ? 1 : 0,
             validTime(body.opens, "09:00"), validTime(body.closes, "21:00"),
             validLatLng(body.lat, body.lng) ? Number(body.lat) : null,
             validLatLng(body.lat, body.lng) ? Number(body.lng) : null).run();
      const row = await env.DB.prepare("SELECT * FROM stores WHERE id = ?").bind(id).first();
      return json({ store: storeOut(row) }, 201);
    }
    const storeMatch = path.match(/^\/api\/admin\/stores\/([^/]+)$/);
    if (storeMatch && method === "PUT") {
      const oldStore = await env.DB.prepare("SELECT photo_url FROM stores WHERE id = ?")
        .bind(storeMatch[1]).first();
      await env.DB.prepare(
        `UPDATE stores SET name=?, name_bn=?, photo_url=?, is_open=?, opens=?, closes=?, lat=?, lng=?
         WHERE id=?`
      ).bind(cleanText(body.name, 120), cleanText(body.nameBn, 120) || null,
             safeImageUrl(body.photoUrl), body.isOpen ? 1 : 0,
             validTime(body.opens, "09:00"), validTime(body.closes, "21:00"),
             validLatLng(body.lat, body.lng) ? Number(body.lat) : null,
             validLatLng(body.lat, body.lng) ? Number(body.lng) : null,
             storeMatch[1]).run();
      const row = await env.DB.prepare("SELECT * FROM stores WHERE id = ?").bind(storeMatch[1]).first();
      if (row && oldStore && oldStore.photo_url !== row.photo_url) {
        await deletePhotoIfUnused(env, oldStore.photo_url);
      }
      return row ? json({ store: storeOut(row) }) : err("Store not found", 404);
    }
    if (storeMatch && method === "DELETE") {
      const photoRows = await env.DB.prepare(
        `SELECT photo_url FROM stores WHERE id = ?1
         UNION ALL SELECT photo_url FROM products WHERE store_id = ?1`)
        .bind(storeMatch[1]).all();
      await env.DB.prepare("DELETE FROM products WHERE store_id = ?").bind(storeMatch[1]).run();
      await env.DB.prepare("DELETE FROM stores WHERE id = ?").bind(storeMatch[1]).run();
      for (const r of photoRows.results) await deletePhotoIfUnused(env, r.photo_url);
      return json({ ok: true });
    }

    if (path === "/api/admin/products" && method === "POST") {
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO products (id,store_id,name,name_bn,price,unit,category,photo_url,available)
         VALUES (?,?,?,?,?,?,?,?,?)`
      ).bind(id, cleanText(body.storeId, 64), cleanText(body.name, 160),
             cleanText(body.nameBn, 160) || null,
             Math.min(1000000, Math.max(0, Number(body.price) || 0)),
             cleanText(body.unit, 40) || null, cleanText(body.category, 64) || "other",
             safeImageUrl(body.photoUrl), body.available ? 1 : 0).run();
      const row = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();
      return json({ product: productOut(row) }, 201);
    }
    const productMatch = path.match(/^\/api\/admin\/products\/([^/]+)$/);
    if (productMatch && method === "PUT") {
      const oldProduct = await env.DB.prepare("SELECT photo_url FROM products WHERE id = ?")
        .bind(productMatch[1]).first();
      await env.DB.prepare(
        `UPDATE products SET store_id=?, name=?, name_bn=?, price=?, unit=?, category=?,
         photo_url=?, available=? WHERE id=?`
      ).bind(cleanText(body.storeId, 64), cleanText(body.name, 160),
             cleanText(body.nameBn, 160) || null,
             Math.min(1000000, Math.max(0, Number(body.price) || 0)),
             cleanText(body.unit, 40) || null, cleanText(body.category, 64) || "other",
             safeImageUrl(body.photoUrl), body.available ? 1 : 0, productMatch[1]).run();
      const row = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(productMatch[1]).first();
      if (row && oldProduct && oldProduct.photo_url !== row.photo_url) {
        await deletePhotoIfUnused(env, oldProduct.photo_url);
      }
      return row ? json({ product: productOut(row) }) : err("Product not found", 404);
    }
    if (productMatch && method === "DELETE") {
      const oldProduct = await env.DB.prepare("SELECT photo_url FROM products WHERE id = ?")
        .bind(productMatch[1]).first();
      await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(productMatch[1]).run();
      if (oldProduct) await deletePhotoIfUnused(env, oldProduct.photo_url);
      return json({ ok: true });
    }


    /* ----- category sections (main admin only; riders blocked above) ----- */
    if (path === "/api/admin/categories" && method === "POST") {
      const name = cleanText(body.name, 80);
      if (!name) return err("Section name is required");
      let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      if (!slug) slug = "section-" + crypto.randomUUID().slice(0, 8);
      const taken = await env.DB.prepare("SELECT id FROM categories WHERE id = ?").bind(slug).first();
      if (taken) slug = slug + "-" + crypto.randomUUID().slice(0, 6);
      const maxRow = await env.DB.prepare(
        "SELECT COALESCE(MAX(sort_order),0) AS m FROM categories WHERE id != 'dryfruits'").first();
      await env.DB.prepare(
        "INSERT INTO categories (id,name,name_bn,sort_order,visible) VALUES (?,?,?,?,1)"
      ).bind(slug, name, cleanText(body.nameBn, 80) || null, Number(maxRow.m || 0) + 10).run();
      const row = await env.DB.prepare("SELECT * FROM categories WHERE id = ?").bind(slug).first();
      return json({ category: categoryOut(row) }, 201);
    }
    if (path === "/api/admin/categories/reorder" && method === "POST") {
      const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
      const stmts = ids.map((id, i) => env.DB.prepare(
        "UPDATE categories SET sort_order = ? WHERE id = ?").bind((i + 1) * 10, id));
      if (stmts.length) await env.DB.batch(stmts);
      const rows = await env.DB.prepare("SELECT * FROM categories " + CATEGORY_ORDER).all();
      return json({ categories: rows.results.map(categoryOut) });
    }
    const categoryMatch = path.match(/^\/api\/admin\/categories\/([^/]+)$/);
    if (categoryMatch && method === "PUT") {
      const name = cleanText(body.name, 80);
      if (!name) return err("Section name is required");
      await env.DB.prepare(
        "UPDATE categories SET name=?, name_bn=?, visible=? WHERE id=?"
      ).bind(name, cleanText(body.nameBn, 80) || null,
             body.visible === false ? 0 : 1, categoryMatch[1]).run();
      const row = await env.DB.prepare("SELECT * FROM categories WHERE id = ?")
        .bind(categoryMatch[1]).first();
      return row ? json({ category: categoryOut(row) }) : err("Section not found", 404);
    }
    if (categoryMatch && method === "DELETE") {
      const id = categoryMatch[1];
      const existing = await env.DB.prepare("SELECT id FROM categories WHERE id = ?").bind(id).first();
      if (!existing) return err("Section not found", 404);
      // Products are never deleted with a section: they move to Other
      // (or stay put if Other itself is removed; customer shows them
      // under an Other group).
      if (id !== "other") {
        await env.DB.prepare("UPDATE products SET category='other' WHERE category = ?").bind(id).run();
      }
      await env.DB.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
      return json({ ok: true });
    }

    if (path === "/api/admin/settings" && method === "PUT") {
      const perKm = Number(body.perKm), minCharge = Number(body.minCharge);
      if (!isFinite(perKm) || perKm < 0 || perKm > 1000) return err("Invalid per-km charge");
      if (!isFinite(minCharge) || minCharge < 0 || minCharge > 10000) return err("Invalid minimum charge");
      const oldSettings = await getSettingsRow(env);
      await env.DB.prepare(
        `UPDATE settings SET delivery_on=?, delivery_start=?, delivery_end=?, per_km=?,
         min_charge=?, phone=?, upi_id=?, upi_qr_url=?, customer_logo_url=?, admin_logo_url=? WHERE id=1`
      ).bind(body.deliveryOn ? 1 : 0, validTime(body.deliveryStart, "09:00"),
             validTime(body.deliveryEnd, "21:00"),
             perKm, minCharge, cleanText(body.phone, 24),
             cleanText(body.upiId, 80) || null, safeImageUrl(body.upiQrUrl),
             safeImageUrl(body.customerLogoUrl), safeImageUrl(body.adminLogoUrl)).run();
      // Removing/replacing the UPI QR or a logo also deletes the old
      // image from KV (only when nothing else still references it).
      if (oldSettings) {
        for (const [oldUrl, newUrl] of [
          [oldSettings.upi_qr_url, safeImageUrl(body.upiQrUrl)],
          [oldSettings.customer_logo_url, safeImageUrl(body.customerLogoUrl)],
          [oldSettings.admin_logo_url, safeImageUrl(body.adminLogoUrl)],
        ]) {
          if (oldUrl && oldUrl !== newUrl) await deletePhotoIfUnused(env, oldUrl);
        }
      }
      return json({ settings: settingsOut(await getSettingsRow(env)) });
    }

    if (path === "/api/admin/upload" && method === "POST") {
      const form = await request.formData().catch(() => null);
      const file = form && form.get("file");
      if (!file || typeof file === "string") return err("No file");
      if (file.size > 2 * 1024 * 1024) return err("Image too large (max 2 MB)");
      /* Verify the real file type from its bytes, never the claimed type:
         only JPEG/PNG/WebP/GIF photos. SVG/HTML uploads are refused, so
         an uploaded file can never run as a page/script on our domain. */
      const bytes = new Uint8Array(await file.arrayBuffer());
      const starts = (...sig) => sig.every((b, i) => bytes[i] === b);
      let contentType = null;
      if (starts(0xff, 0xd8, 0xff)) contentType = "image/jpeg";
      else if (starts(0x89, 0x50, 0x4e, 0x47)) contentType = "image/png";
      else if (starts(0x47, 0x49, 0x46, 0x38)) contentType = "image/gif";
      else if (bytes.length > 12 && starts(0x52, 0x49, 0x46, 0x46) &&
               bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
        contentType = "image/webp";
      if (!contentType) return err("Only JPG, PNG, WebP or GIF images allowed");
      const id = crypto.randomUUID();
      await env.PHOTOS.put("photo:" + id, bytes, { metadata: { contentType } });
      return json({ url: "/photos/" + id }, 201);
    }
  }

  return err("Not found", 404);
}

/* Dynamic PWA manifest so an uploaded logo becomes the install icon for
   new installs (already-installed icons only change after reinstall). */
async function manifest(env, admin) {
  await ensureSchema(env);
  const s = settingsOut(await getSettingsRow(env));
  const logo = admin ? s.adminLogoUrl : s.customerLogoUrl;
  const fallback = admin ? "/icons/admin-512.png" : "/icons/icon-512.png";
  const fallback192 = admin ? "/icons/admin-192.png" : "/icons/icon-192.png";
  const icons = logo
    ? [{ src: logo, sizes: "any", purpose: "any" },
       { src: fallback192, sizes: "192x192", type: "image/png", purpose: "any maskable" },
       { src: fallback, sizes: "512x512", type: "image/png", purpose: "any maskable" }]
    : [{ src: fallback192, sizes: "192x192", type: "image/png", purpose: "any maskable" },
       { src: fallback, sizes: "512x512", type: "image/png", purpose: "any maskable" }];
  const body = admin
    ? { name: "BazarHub Admin", short_name: "BH Admin", id: "/admin/", scope: "/admin/",
        start_url: "/admin/", display: "standalone", background_color: "#ffffff",
        theme_color: "#075e27", icons }
    : { name: "BazarHub — Fresh. Fast. Reliable.", short_name: "BazarHub", id: "/",
        scope: "/", start_url: "/", display: "standalone", background_color: "#ffffff",
        theme_color: "#0a7d33", icons };
  return new Response(JSON.stringify(body), { headers: {
    "content-type": "application/manifest+json; charset=utf-8",
    "cache-control": "no-cache",
  }});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const res = await handle(request, env, url);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  },
};

async function handle(request, env, url) {
    try {
      if (url.pathname === "/.well-known/assetlinks.json")
        return json(ASSETLINKS, 200, { "cache-control": "public, max-age=3600" });
      if (url.pathname === "/manifest.webmanifest") return await manifest(env, false);
      if (url.pathname === "/admin/manifest.webmanifest") return await manifest(env, true);
      if (url.pathname === "/download" || url.pathname === "/BazarHub.apk") {
        // Customer app APK only — the admin app is never linked publicly.
        const asset = await env.ASSETS.fetch(new Request(new URL("/BazarHub.apk", url.origin), request));
        if (!asset.ok) return new Response("Not found", { status: 404 });
        const headers = new Headers(asset.headers);
        headers.set("content-type", "application/vnd.android.package-archive");
        headers.set("content-disposition", 'attachment; filename="BazarHub.apk"');
        headers.set("cache-control", "public, max-age=3600");
        return new Response(asset.body, { status: 200, headers });
      }
      if (url.pathname.startsWith("/api/")) return await api(request, env, url);
      if (url.pathname.startsWith("/photos/")) {
        const id = url.pathname.slice("/photos/".length);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
          return new Response("Not found", { status: 404 });
        const { value, metadata } = await env.PHOTOS.getWithMetadata("photo:" + id, "arrayBuffer");
        if (!value) return new Response("Not found", { status: 404 });
        const stored = metadata && metadata.contentType;
        const safeType = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(stored)
          ? stored : "image/jpeg";
        return new Response(value, { headers: {
          "content-type": safeType,
          "content-disposition": "inline",
          "cache-control": "public, max-age=31536000, immutable",
        }});
      }
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response("Not found", { status: 404 });
    } catch (e) {
      console.error(e); // details stay server-side, never sent to clients
      return err("Something went wrong. Please try again.", 500);
    }
}
