/* BazarHub Admin new-order ringtone.
   Rings loudly for up to 30 seconds; stop() is called immediately when
   the admin Accepts or Declines/cancels the order, or taps Stop. */
(function (root) {
  "use strict";
  // 4 loud, distinct generated sounds (no copyrighted audio).
  var SOUNDS = {
    classic: { cycleMs: 2000, notes: [[1046,0,.22],[1318,.28,.22],[1046,.56,.22],[1318,.84,.22]] },
    bell:    { cycleMs: 1800, notes: [[1568,0,.3],[2093,.35,.3],[1568,.7,.3],[2093,1.05,.4]] },
    siren:   { cycleMs: 1600, notes: [[880,0,.3],[1320,.32,.3],[880,.64,.3],[1320,.96,.3]] },
    chime:   { cycleMs: 2200, notes: [[784,0,.22],[988,.24,.22],[1175,.48,.22],[1568,.72,.35],[1175,1.15,.22],[1568,1.39,.4]] }
  };
  function createRingtone(opts) {
    opts = opts || {};
    var durationMs = opts.durationMs || 30000;
    var setT = opts.setTimeout || setTimeout;
    var clearT = opts.clearTimeout || clearTimeout;
    var setI = opts.setInterval || setInterval;
    var clearI = opts.clearInterval || clearInterval;
    var vibrate = opts.vibrate || function (p) {
      try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) {}
    };
    var ctx = null, master = null, ringing = false;
    var sound = SOUNDS[opts.sound] ? opts.sound : "classic";
    var stopTimer = null, cycleTimer = null, vibTimer = null, previewTimer = null, previewing = null;

    function ensureCtx() {
      if (ctx) return ctx;
      var AC = opts.AudioContext || root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.95; // loud, like a phone ringtone
      master.connect(ctx.destination);
      return ctx;
    }
    function tone(freq, at, len) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.9, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g); g.connect(master);
      o.start(at); o.stop(at + len + 0.05);
    }
    function playPattern(id) {
      if (!ctx) return;
      var t0 = ctx.currentTime + 0.02;
      SOUNDS[id].notes.forEach(function (n) { tone(n[0], t0 + n[1], n[2]); });
    }
    function cycle() {
      if (!ringing || !ctx) return;
      playPattern(sound);
    }
    function setSound(id) { if (SOUNDS[id]) sound = id; return sound; }
    function stopPreview() {
      if (previewTimer) clearT(previewTimer);
      previewTimer = null; previewing = null;
    }
    function preview(id) {
      var c = ensureCtx();
      if (!c) return Promise.resolve(false);
      var use = SOUNDS[id] ? id : sound;
      var p = c.state === "suspended" && c.resume ? c.resume() : Promise.resolve();
      return Promise.resolve(p).then(function () {
        if (c.state !== "running") return false;
        stopPreview();
        previewing = use;
        playPattern(use);
        previewTimer = setT(function () {
          if (!ringing && previewing === use) playPattern(use);
          previewTimer = setT(function () { previewing = null; }, SOUNDS[use].cycleMs);
        }, SOUNDS[use].cycleMs);
        return true;
      }).catch(function () { return false; });
    }
    function unlock() {
      var c = ensureCtx();
      if (!c) return Promise.resolve(false);
      var p = c.state === "suspended" && c.resume ? c.resume() : Promise.resolve();
      return Promise.resolve(p).then(function () {
        // tiny confirmation chirp so the admin knows sound is on
        if (c.state === "running") tone(1318, c.currentTime + 0.02, 0.12);
        return c.state === "running";
      }).catch(function () { return false; });
    }
    function isUnlocked() { return !!ctx && ctx.state === "running"; }
    function start() {
      if (ringing) return false;
      stopPreview();
      var c = ensureCtx();
      ringing = true;
      if (c && c.state === "suspended" && c.resume) c.resume().catch(function () {});
      cycle();
      cycleTimer = setI(cycle, SOUNDS[sound].cycleMs);
      vibrate([600, 250, 600, 250, 600]);
      vibTimer = setI(function () { vibrate([600, 250, 600, 250, 600]); }, 2000);
      stopTimer = setT(function () { stop("timeout"); }, durationMs);
      if (opts.onStart) opts.onStart();
      return true;
    }
    function stop(reason) {
      if (!ringing) return false;
      ringing = false;
      if (stopTimer) clearT(stopTimer);
      if (cycleTimer) clearI(cycleTimer);
      if (vibTimer) clearI(vibTimer);
      stopTimer = cycleTimer = vibTimer = null;
      vibrate(0);
      if (opts.onStop) opts.onStop(reason || "stopped");
      return true;
    }
    return { start: start, stop: stop, unlock: unlock, isUnlocked: isUnlocked,
             setSound: setSound, getSound: function () { return sound; }, stopPreview: stopPreview,
             isPreviewing: function () { return previewing; },
             preview: preview,
             isRinging: function () { return ringing; }, durationMs: durationMs };
  }
  root.BHRingtone = { create: createRingtone, SOUNDS: SOUNDS };
  if (typeof module !== "undefined" && module.exports) module.exports = { create: createRingtone, SOUNDS: SOUNDS };
})(typeof window !== "undefined" ? window : globalThis);
