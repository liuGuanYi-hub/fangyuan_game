/* 蛊真人：春秋重来 2.0 — Web Audio 合成音效（无外部素材） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  var A = FY2.Audio = {
    ctx: null,
    muted: false,

    unlock: function () {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
        return;
      }
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
    },

    setMuted: function (m) { this.muted = !!m; },

    tone: function (freq, endFreq, dur, type, vol, delay) {
      if (this.muted || !this.ctx) return;
      var t0 = this.ctx.currentTime + (delay || 0);
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol || 0.06, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    },

    moon: function () { this.tone(720, 300, 0.1, 'triangle', 0.035); },
    hit: function () { this.tone(190, 75, 0.06, 'square', 0.025); },
    hurt: function () { this.tone(150, 52, 0.2, 'sawtooth', 0.08); },
    dash: function () { this.tone(240, 620, 0.12, 'triangle', 0.05); },
    pickup: function () { this.tone(860, 1280, 0.08, 'sine', 0.03); },
    levelUp: function () {
      this.tone(392, 392, 0.26, 'sine', 0.06, 0);
      this.tone(523, 523, 0.32, 'sine', 0.06, 0.08);
      this.tone(784, 784, 0.44, 'triangle', 0.05, 0.16);
    },
    cicada: function () {
      this.tone(180, 960, 0.5, 'triangle', 0.1, 0);
      this.tone(270, 1440, 0.6, 'sine', 0.08, 0.06);
    },
    portal: function () {
      this.tone(330, 660, 0.35, 'sine', 0.06, 0);
      this.tone(495, 990, 0.4, 'triangle', 0.05, 0.1);
    },
    boss: function () { this.tone(90, 55, 0.6, 'sawtooth', 0.1, 0); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
