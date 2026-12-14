const assert = require("assert");
// Mock geolocation before requiring core (it reads navigator at call time).
let calls = [], scenario;
Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
  geolocation: { getCurrentPosition(ok, err, opts) {
    calls.push({ ...opts });
    const s = scenario[calls.length - 1];
    if (s.pos) ok({ coords: { latitude: 26.337284, longitude: 89.213708, accuracy: s.acc } });
    else err({ code: s.code });
  } },
}});
const { getCurrentLocation } = require("../public/assets/core.js");
(async () => {
  // High-accuracy fresh GPS success: single exact attempt.
  calls = []; scenario = [{ pos: 1, acc: 12 }];
  let loc = await getCurrentLocation();
  assert.strictEqual(calls.length, 1);
  assert.deepStrictEqual(calls[0], { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  assert.strictEqual(loc.accuracy, 12); assert.strictEqual(loc.approx, false);
  // Timeout indoors -> automatic network/cached fallback succeeds.
  calls = []; scenario = [{ code: 3 }, { pos: 1, acc: 85 }];
  loc = await getCurrentLocation();
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[1], { enableHighAccuracy: false, timeout: 30000, maximumAge: 60000 });
  assert.strictEqual(loc.approx, true);
  // Position unavailable -> fallback too.
  calls = []; scenario = [{ code: 2 }, { pos: 1, acc: 40 }];
  loc = await getCurrentLocation(); assert.strictEqual(calls.length, 2);
  // Permission denied -> no retry, distinct code 1.
  calls = []; scenario = [{ code: 1 }];
  await assert.rejects(getCurrentLocation(), (e) => e.code === 1);
  assert.strictEqual(calls.length, 1);
  // Both attempts fail -> error surfaces.
  calls = []; scenario = [{ code: 3 }, { code: 2 }];
  await assert.rejects(getCurrentLocation(), (e) => e.code === 2);
  assert.strictEqual(calls.length, 2);
  console.log("LOCATION TESTS PASS (exact-first, timeout/unavailable fallback, denied no-retry, both-fail error)");
})().catch((e) => { console.error(e); process.exit(1); });
