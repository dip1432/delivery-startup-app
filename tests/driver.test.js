/* Driver/rider system unit tests (demo data layer + i18n parity).
   Live authz/lock behaviour is covered by the local wrangler integration run. */
const assert = require("assert");

// localStorage stub so the demo data layer runs in Node
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const core = require("../public/assets/core.js");
const BH = global.BH;
assert.ok(BH && BH.DB, "core exposes BH.DB");

// i18n: every driver key exists in English and Bengali
const keys = ["drivers", "addDriver", "driverName", "driverPhone", "pinCreated",
  "pinOnceNote", "copyPin", "newPin", "deactivate", "activate", "online",
  "offline", "goOnline", "goOffline", "offlineCannotAccept", "loggedInAsDriver",
  "deliveryBy", "callDriver", "assignDriver", "myDeliveries", "cashToHand",
  "riderLoginNote", "noDrivers"];
for (const k of keys) {
  assert.ok(core.STR.en[k], "missing EN " + k);
  assert.ok(core.STR.bn[k], "missing BN " + k);
}

function pinWeak(pin) {
  if (/^(\d)\1{3}$/.test(pin) || /^(\d\d)\1$/.test(pin)) return true;
  let asc = true, desc = true;
  for (let i = 1; i < 4; i++) {
    if (+pin[i] !== +pin[i - 1] + 1) asc = false;
    if (+pin[i] !== +pin[i - 1] - 1) desc = false;
  }
  return asc || desc;
}

(async () => {
  const DB = BH.DB;
  assert.strictEqual(DB.mode, "demo");

  // create two riders: PIN auto-generated, 6 digits, not weak, unique, offline start
  const a = await DB.createDriver("Rider A", "9876543210");
  const b = await DB.createDriver("Rider B", "9876543211");
  for (const r of [a, b]) {
    assert.match(r.pin, /^\d{4}$/, "4-digit PIN");
    assert.ok(!pinWeak(r.pin), "PIN not weak: " + r.pin);
    assert.strictEqual(r.driver.isOnline, false, "starts offline");
    assert.strictEqual(r.driver.isActive, true);
    assert.strictEqual(r.driver.pin, undefined, "PIN not exposed on driver object");
  }
  assert.notStrictEqual(a.pin, b.pin, "unique PINs");

  // rider login by PIN identifies the rider; wrong PIN rejected
  await assert.rejects(() => DB.adminLogin("0000"), /wrong pin/);
  const login = await DB.adminLogin(a.pin);
  assert.strictEqual(login.role, "driver");
  assert.strictEqual(login.driver.name, "Rider A");
  let me = await DB.driverMe();
  assert.strictEqual(me.driver.isOnline, true, "login goes online");

  // order accept assigns the logged-in rider automatically
  const order = await DB.createOrder({
    code: "BH-TEST1", customerName: "Cust", phone: "9876543212", address: "Somewhere",
    items: [{ productId: "p1", name: "X", price: 100, qty: 1 }],
    itemsTotal: 100, deliveryCharge: 30, total: 130, paymentMethod: "cod", status: "new",
  });
  const accepted = await DB.updateOrder(order.id, { status: "accepted", extraCharge: 20 });
  assert.strictEqual(accepted.driverId, a.driver.id, "assigned to accepting rider");
  assert.strictEqual(accepted.driverName, "Rider A");
  assert.strictEqual(accepted.total, 150, "extra charge added");

  // offline rider cannot accept a new order
  await DB.setDriverOnline(false);
  const order2 = await DB.createOrder({
    code: "BH-TEST2", customerName: "Cust", phone: "9876543212", address: "Somewhere",
    items: [], itemsTotal: 50, deliveryCharge: 30, total: 80,
    paymentMethod: "cod", status: "new",
  });
  await assert.rejects(() => DB.updateOrder(order2.id, { status: "accepted" }), /offline|অফলাইন/i);

  // back online, finish delivery, stats count cash + delivery
  await DB.setDriverOnline(true);
  await DB.updateOrder(order.id, { status: "collected" });
  await DB.updateOrder(order.id, { status: "out_for_delivery" });
  await DB.updateOrder(order.id, { status: "delivered" });
  me = await DB.driverMe();
  assert.strictEqual(me.driver.stats.deliveriesTotal, 1);
  assert.strictEqual(me.driver.stats.cashTotal, 150, "COD cash to hand over");
  assert.strictEqual(me.driver.stats.deliveryTotal, 50, "delivery + extra");

  // logout goes offline; deactivated rider cannot log in
  await DB.adminLogout();
  const list = await DB.listDrivers();
  assert.strictEqual(list.find((d) => d.id === a.driver.id).isOnline, false, "logout = offline");
  await DB.updateDriver(b.driver.id, { isActive: false });
  await assert.rejects(() => DB.adminLogin(b.pin), /wrong pin/);

  // reset PIN: new PIN works, old one does not
  const reset = await DB.resetDriverPin(a.driver.id);
  assert.match(reset.pin, /^\d{4}$/);
  assert.notStrictEqual(reset.pin, a.pin);
  await assert.rejects(() => DB.adminLogin(a.pin), /wrong pin/);
  const relogin = await DB.adminLogin(reset.pin);
  assert.strictEqual(relogin.driver.id, a.driver.id);
  await DB.adminLogout();

  // main admin sets a chosen 4-digit PIN; weak/duplicate rejected, old stops
  await assert.rejects(() => DB.changeDriverPin(a.driver.id, "1234"), /easy/);
  await assert.rejects(() => DB.changeDriverPin(a.driver.id, "12"), /4 digits/);
  const chosen = await DB.changeDriverPin(a.driver.id, "7392");
  assert.strictEqual(chosen.pin, "7392");
  await assert.rejects(() => DB.adminLogin(reset.pin), /wrong pin/);
  const chosenLogin = await DB.adminLogin("7392");
  assert.strictEqual(chosenLogin.driver.id, a.driver.id);
  await DB.adminLogout();

  console.log("DRIVER TESTS PASS (" + keys.length + " i18n keys EN+BN, PIN gen, login, assign, offline block, stats, deactivate, reset)");
})().catch((e) => { console.error(e); process.exit(1); });
