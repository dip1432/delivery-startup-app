# Delivery Startup App (Customer + Admin + Riders)

A complete, white-label delivery startup app for a local store and its
tie-up (partner) stores. Set your own store name, logo and colours;
products can be groceries or any store items. Everything runs on **one free Cloudflare account** —
one Worker serves the customer app, the admin app, the API and photos.
No second service, no paid plan, no domain required to start.

- **Customer app:** `https://<your-worker>.<your-subdomain>.workers.dev/`
- **Admin app:** `https://<your-worker>.<your-subdomain>.workers.dev/admin`

After the one-time deploy, the store owner only ever uses the `/admin`
link. Everything saved there (stores, products, photos, prices,
availability, settings) is written automatically to the database
(Cloudflare D1); photo uploads go to Cloudflare KV. Tables and a generic
demo catalog are created automatically on the first request — no manual
database work, ever. Replace the demo stores/products from the admin
panel with the real catalog.

## Features

### Customer app
- Browse/search products grouped by category sections (Dry Fruits always
  last), English default with a Bengali language option
- Tie-up Stores tab: tap a store to see only that store's menu
- Bottom navigation: Home | Cart | Tie-up Stores | Orders | Profile;
  phone Back steps back screen by screen, exits only from Home
- Login with name + mobile number only (no password/OTP), stays logged in
- Saved address + exact current location (GPS with network fallback,
  accuracy shown); delivery charge by distance (per-km + minimum)
- Payment: UPI (ID/QR shown at checkout) and Cash on Delivery
- My Orders with live status timeline and order code
- Direct call button to the store; delivery on/off + hours shown
- Installable app (PWA) + "Download App" button for the Android APK
- Order-status push notifications (Web Push, works when app is closed)
- All times in 12-hour AM/PM

### Admin app (PIN-protected)
- New orders ring loudly for ~30 seconds (4 ringtone choices) plus Web
  Push, stopping on Accept/Decline; customer location opens in
  Google Maps with directions
- Accept (with optional **extra delivery charge** after seeing the
  address/distance), collect, out-for-delivery, delivered,
  decline/cancel with reasons
- Full catalog control: tie-up stores, products, photos, prices,
  availability; category **sections** add/rename/reorder/show-hide/remove
  (products are never deleted — they move to "Other")
- Settings: delivery on/off, hours, per-km charge, minimum charge,
  store phone, UPI ID + QR (add/replace/remove), customer + admin logos
- Live active-customer count; stats: orders received, payments received,
  delivery charges collected (today + total)
- Photo uploads are compressed in the browser before saving, so the free
  storage holds thousands of product photos

### Riders (delivery partners)
- Each rider logs in on the same admin link with their own 4-digit PIN
  into a limited orders-only view (no settings/catalog access)
- Online/offline toggle; new-order alerts go to the main admin and
  online riders only
- First rider to accept an order owns it (accept-locking); the customer
  sees the rider's name and phone number
- Main admin sees per-rider counts (accepted / delivered / cancelled),
  can add riders and change any rider's PIN

## Tech

| Piece | Service | Free tier (approx.) |
|---|---|---|
| App + API | Cloudflare Workers | 100k requests/day |
| Database | Cloudflare D1 | 5 GB storage |
| Photos + sessions | Cloudflare KV | 1 GB storage |
| Push | Web Push (VAPID, self-generated) | free, no paid service |
| Android apps | TWA (Trusted Web Activity) | two APKs: customer + admin |

UI updates deploy to the same links and reach installed apps on reopen;
only the home-screen icon/name needs a new APK.

## Setup for a new store (one time)

Prerequisite: a Cloudflare account.

```bash
git clone <this-repo>
cd delivery-startup-app
python3 tools/generate-icons.py     # placeholder icons (replace with your logo)
cp wrangler.toml.example wrangler.toml
npx wrangler login --device         # one-tap Allow link, no token copying
npx wrangler d1 create delivery-db  # copy the database_id it prints
npx wrangler kv namespace create PHOTOS   # copy the id it prints
# paste both IDs into wrangler.toml (database_id / id)
npx wrangler deploy
```

Then:

1. Open `https://<your-worker>.<your-subdomain>.workers.dev/admin` and
   create the **admin PIN** (first visit only — remember it).
2. In admin Settings: set store phone, delivery hours, per-km charge,
   UPI ID/QR, and upload your logos. Allow notifications.
3. Replace the demo stores/products with the real catalog; save each
   store's real current location while standing at the store.
4. Add riders (name + phone) in the admin panel; each rider gets a
   4-digit PIN to log in on the admin link.
5. Optional custom domain: add the domain to the same Cloudflare
   account (Free plan), point the registrar's nameservers to Cloudflare,
   then attach the domain + `www` as custom domains to the Worker
   (Workers & Pages → your worker → Settings → Domains & Routes).
   The workers.dev links keep working alongside it.
6. Optional Android APKs: see `apk/README.md`. Build with your own
   signing keystore (never commit it), put your certificate SHA-256
   fingerprint in `src/worker.js` (`ASSETLINKS`), and place the customer
   APK at `public/BazarHub.apk` (rename in code if you rebrand) for the Download App button.

### White-label / rebranding

- Store name, logos, phone, hours, charges, UPI: admin Settings (no code).
- App name/colours: `public/index.html`, `public/admin/index.html`,
  `public/manifest.webmanifest`, `public/admin/manifest.webmanifest`,
  `public/assets/styles.css`.
- Worker/database names: `wrangler.toml`.
- Demo seed data: `src/worker.js` (schema + seed section) and
  `schema.sql` (reference only).

### Security notes

- Never commit `wrangler.toml` with real IDs, keystores, PINs, or tokens
  (see `.gitignore`). PINs are stored only as salted hashes in D1.
- The admin link is PIN-protected and not linked from the customer app.

## বাংলা সংক্ষেপ

এটা একটা সম্পূর্ণ ডেলিভারি অ্যাপ — কাস্টমার অ্যাপ, অ্যাডমিন অ্যাপ আর
রাইডারদের লগইনসহ। সবকিছু একটা ফ্রি Cloudflare অ্যাকাউন্টেই চলে,
আলাদা সার্ভার বা টাকা লাগে না। নতুন দোকানের জন্য উপরের Setup ধাপগুলো
একবার করলেই হবে: D1 ডেটাবেস আর KV তৈরি করে, `wrangler.toml`-এ ID
দুটো বসিয়ে `npx wrangler deploy` দিলেই অ্যাপ লাইভ। তারপর অ্যাডমিন
লিংকে প্রথমবার PIN বানিয়ে, সেটিংসে দোকানের ফোন/সময়/ডেলিভারি চার্জ/
UPI বসিয়ে, ডেমো প্রোডাক্ট বদলে আসল প্রোডাক্ট তুললেই অর্ডার আসা শুরু।
রাইডার যোগ করলে প্রত্যেকে নিজের ৪ সংখ্যার PIN দিয়ে লগইন করে অর্ডার
নিতে পারবে। নিজের ডোমেইন থাকলে সেটাও পরে যোগ করা যায়, পুরনো লিংক
তখনও চালু থাকে।
