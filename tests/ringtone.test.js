const assert = require("assert");
const { create } = require("../public/assets/ringtone.js");
// fake timers
let now = 0, seq = 0; const timers = new Map();
const setT = (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms, every: 0 }); return id; };
const setI = (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms, every: ms }); return id; };
const clear = (id) => timers.delete(id);
function advance(ms) { const end = now + ms;
  for (;;) { let nxt = null;
    for (const [id, t] of timers) if (t.at <= end && (!nxt || t.at < nxt.t.at)) nxt = { id, t };
    if (!nxt) break; now = nxt.t.at;
    if (nxt.t.every) nxt.t.at += nxt.t.every; else timers.delete(nxt.id);
    nxt.t.fn(); }
  now = end; }
// fake audio
let tones = 0;
class FakeCtx { constructor(){ this.state="running"; this.currentTime=0; this.destination={}; }
  createGain(){ return { gain:{ value:0, setValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){} }; }
  createOscillator(){ tones++; return { type:"", frequency:{value:0}, connect(){}, start(){}, stop(){} }; }
  resume(){ this.state="running"; return Promise.resolve(); } }
let vib = [];
const stops = [];
const ring = create({ durationMs: 30000, setTimeout: setT, clearTimeout: clear,
  setInterval: setI, clearInterval: clear, AudioContext: FakeCtx,
  vibrate: (p) => vib.push(p), onStop: (r) => stops.push(r) });
assert.strictEqual(ring.durationMs, 30000);
assert.strictEqual(ring.start(), true);
assert.strictEqual(ring.isRinging(), true);
assert.ok(tones >= 4, "loud chirps scheduled");
assert.ok(vib.length >= 1, "vibration started");
advance(29999); assert.strictEqual(ring.isRinging(), true, "still ringing at 29.999s");
advance(1); assert.strictEqual(ring.isRinging(), false, "auto-stops at 30s");
assert.deepStrictEqual(stops, ["timeout"]);
// Accept stops immediately
ring.start(); advance(3000); ring.stop("accepted");
assert.strictEqual(ring.isRinging(), false); advance(40000);
assert.deepStrictEqual(stops, ["timeout", "accepted"], "no late timeout after accept");
// Decline stops immediately
ring.start(); advance(1000); ring.stop("declined");
assert.strictEqual(ring.isRinging(), false);
assert.deepStrictEqual(stops, ["timeout", "accepted", "declined"]);
console.log("RINGTONE TESTS PASS (30s ring, accept-stop, decline-stop, vibration)");
