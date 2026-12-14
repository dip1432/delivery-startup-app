/* Web Push (VAPID + RFC 8291 aes128gcm) for BazarHub.
   No paid service: the Worker itself signs (VAPID ES256 JWT) and encrypts
   payloads to each browser subscription. VAPID keys are generated once and
   kept server-side in KV ("vapid_keys"); if KV is wiped, old subscriptions
   stop working and phones simply re-subscribe on next open. */

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const raw = atob(String(str).replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}
async function hkdfExpand(prk, info, length) {
  const key = await crypto.subtle.importKey("raw", prk, "HKDF", false, ["deriveBits"]);
  // HKDF-Expand with empty salt == deriveBits with salt zero-filled via extract step done by caller:
  // We implement expand manually to match RFC 8291 exactly.
  const blocks = [];
  let t = new Uint8Array(0), produced = 0, counter = 1;
  const hmacKey = await crypto.subtle.importKey("raw", prk,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  while (produced < length) {
    t = new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey,
      concat(t, info, new Uint8Array([counter++]))));
    blocks.push(t); produced += t.length;
  }
  return concat(...blocks).slice(0, length);
}
async function hkdfExtract(salt, ikm) {
  const key = await crypto.subtle.importKey("raw", salt,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, ikm));
}

/* Encrypt one payload for one subscription (RFC 8291, aes128gcm). */
export async function encryptPayload(subscription, payloadText) {
  const uaPublic = b64urlDecode(subscription.keys.p256dh); // 65-byte uncompressed point
  const authSecret = b64urlDecode(subscription.keys.auth);
  const asKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic,
    { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaKey }, asKeys.privateKey, 256));

  const prkKey = await hkdfExtract(authSecret, ecdhSecret);
  const keyInfo = concat(enc.encode("WebPush: info"), new Uint8Array([0]), uaPublic, asPublic);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(prk, concat(enc.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])), 16);
  const nonce = await hkdfExpand(prk, concat(enc.encode("Content-Encoding: nonce"), new Uint8Array([0])), 12);

  const plaintext = concat(enc.encode(payloadText), new Uint8Array([2])); // last-record delimiter
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, plaintext));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}

/* VAPID keys: generated once, stored server-side in KV. */
export async function getVapidKeys(env) {
  const saved = await env.PHOTOS.get("vapid_keys", "json");
  if (saved && saved.publicKey && saved.privateJwk) return saved;
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const rawPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const keys = { publicKey: b64url(rawPublic), privateJwk };
  await env.PHOTOS.put("vapid_keys", JSON.stringify(keys));
  return keys;
}

async function vapidJwt(env, endpoint, subject) {
  const { publicKey, privateJwk } = await getVapidKeys(env);
  const aud = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject,
  })));
  const signingInput = header + "." + claims;
  const key = await crypto.subtle.importKey("jwk", privateJwk,
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, key, enc.encode(signingInput));
  return { jwt: signingInput + "." + b64url(sig), publicKey };
}

/* Send one push. Returns HTTP status; 404/410 mean the subscription is dead. */
export async function sendPush(env, subscription, payload, subject) {
  const { jwt, publicKey } = await vapidJwt(env, subscription.endpoint, subject);
  const body = await encryptPayload(subscription, JSON.stringify(payload));
  const res = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      "ttl": "86400",
      "urgency": "high",
      "authorization": `vapid t=${jwt}, k=${publicKey}`,
    },
    body,
  });
  return res.status;
}
