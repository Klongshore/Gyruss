/*
 * Glimmerdeep: every sound is made on the fly with the Web Audio API.
 * The music is a short original loop in D minor.
 */
(function (root) {
  'use strict';

  function Sound() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.musicOn = false;
    this.nextNoteTime = 0;
    this.step = 0;
    this.timer = null;
  }

  Sound.prototype.unlock = function () {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
      return;
    }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.master);
    this.noise = this.makeNoise();
  };

  Sound.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  };

  Sound.prototype.makeNoise = function () {
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  };

  /** One tone with a pitch slide and a quick fade. */
  Sound.prototype.tone = function (type, f0, f1, dur, vol, when, dest) {
    if (!this.ctx) return;
    const t = (when || this.ctx.currentTime) + 0.001;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest || this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  Sound.prototype.hiss = function (freq, q, dur, vol, when) {
    if (!this.ctx) return;
    const t = (when || this.ctx.currentTime) + 0.001;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  };

  Sound.prototype.notes = function (freqs, gap, type, vol) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < freqs.length; i++) this.tone(type || 'sine', freqs[i], freqs[i], gap * 1.8, vol || 0.12, t + i * gap);
  };

  Sound.prototype.play = function (name, detail) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'shoot':
        this.tone('triangle', 1250, 520, 0.09, 0.07);
        if (detail && detail.twin) this.tone('sine', 1700, 800, 0.07, 0.03);
        break;
      case 'kill':
        this.hiss(1400, 1.2, 0.16, 0.12);
        this.tone('sine', 260, 980, 0.12, 0.08);
        break;
      case 'split':
        this.tone('square', 700, 300, 0.12, 0.04);
        break;
      case 'clank':
        this.tone('square', 330, 250, 0.06, 0.05);
        this.hiss(3000, 4, 0.05, 0.05);
        break;
      case 'playerHit':
        this.tone('sawtooth', 420, 50, 0.9, 0.13);
        this.hiss(500, 0.7, 0.8, 0.2);
        break;
      case 'enemyShot':
        this.tone('sine', 240, 140, 0.12, 0.04);
        break;
      case 'dive':
        this.tone('sine', 900, 420, 0.3, 0.025);
        break;
      case 'pearl':
        this.notes([880, 1320], 0.09, 'triangle', 0.06);
        break;
      case 'powerup':
        this.notes([523, 659, 784, 1047, 1319], 0.065, 'triangle', 0.1);
        break;
      case 'extra':
        this.notes([784, 988, 1175, 1568, 1175, 1568], 0.08, 'sine', 0.11);
        break;
      case 'stage':
        this.notes([294, 440, 587], 0.16, 'triangle', 0.1);
        break;
      case 'clear':
        this.notes([587, 698, 880], 0.1, 'sine', 0.09);
        break;
      case 'perfect':
        this.notes([587, 740, 880, 1175, 1480, 1760], 0.09, 'triangle', 0.11);
        break;
      case 'gameover':
        this.notes([440, 349, 294, 220], 0.28, 'triangle', 0.1);
        break;
      default:
        break;
    }
  };

  // Original loop, 16 eighth notes per bar, 4 bars. Numbers are semitones above D3; null is a rest.
  const BASS = [
    0, null, 0, 7, null, 0, 5, null, 0, null, 0, 7, null, 10, 8, null,
    -2, null, -2, 5, null, -2, 3, null, -4, null, -4, 3, null, 1, 3, null,
  ];
  const LEAD = [
    12, null, 15, 17, null, 19, null, 17, 15, null, 12, null, 10, 12, null, null,
    14, null, 15, 14, null, 10, null, 12, 8, null, 10, null, 12, null, null, null,
    12, null, 15, 17, null, 22, null, 20, 19, null, 17, null, 15, 17, null, null,
    19, null, 17, 15, null, 14, null, 15, 12, null, null, null, 7, null, 12, null,
  ];
  const D3 = 146.83;
  const semi = (n) => D3 * Math.pow(2, n / 12);

  Sound.prototype.startMusic = function () {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    const self = this;
    this.timer = setInterval(function () {
      self.schedule();
    }, 50);
  };

  Sound.prototype.stopMusic = function () {
    this.musicOn = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  };

  Sound.prototype.schedule = function () {
    if (!this.ctx || !this.musicOn) return;
    const eighth = 60 / 112 / 2;
    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      const t = this.nextNoteTime;
      const b = BASS[this.step % BASS.length];
      const l = LEAD[this.step % LEAD.length];
      if (b !== null) this.tone('triangle', semi(b - 12), semi(b - 12), eighth * 1.6, 0.22, t, this.musicGain);
      if (l !== null) this.tone('sine', semi(l), semi(l), eighth * 1.9, 0.12, t, this.musicGain);
      if (this.step % 4 === 2) this.tone('sine', 2600, 1800, 0.03, 0.02, t, this.musicGain);
      this.step++;
      this.nextNoteTime += eighth;
    }
  };

  root.GD = root.GD || {};
  root.GD.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
