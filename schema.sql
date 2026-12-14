-- BazarHub D1 schema — REFERENCE ONLY.
-- The Worker creates these tables and the demo seed automatically on the
-- first request, so nobody has to run this by hand. It is kept here so the
-- data model is easy to inspect. (Same DDL as src/worker.js ensureSchema.)

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_bn TEXT, photo_url TEXT,
  is_open INTEGER NOT NULL DEFAULT 1, opens TEXT NOT NULL DEFAULT '09:00',
  closes TEXT NOT NULL DEFAULT '21:00', lat REAL, lng REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL, name_bn TEXT, price REAL NOT NULL DEFAULT 0,
  unit TEXT, category TEXT NOT NULL DEFAULT 'other', photo_url TEXT,
  available INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL,
  lat REAL, lng REAL, items TEXT NOT NULL DEFAULT '[]',
  items_total REAL NOT NULL DEFAULT 0, delivery_charge REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0, distance_km REAL,
  payment_method TEXT NOT NULL DEFAULT 'cod',
  status TEXT NOT NULL DEFAULT 'new', cancel_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  delivery_on INTEGER NOT NULL DEFAULT 1,
  delivery_start TEXT NOT NULL DEFAULT '09:00',
  delivery_end TEXT NOT NULL DEFAULT '21:00',
  per_km REAL NOT NULL DEFAULT 10, min_charge REAL NOT NULL DEFAULT 30,
  phone TEXT NOT NULL DEFAULT '+91 90000 00000',
  upi_id TEXT, upi_qr_url TEXT,
  customer_logo_url TEXT, admin_logo_url TEXT,
  admin_pin_salt TEXT, admin_pin_hash TEXT);

CREATE TABLE IF NOT EXISTS customers (
  phone TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT, last_login_at TEXT);
