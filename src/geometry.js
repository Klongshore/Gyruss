/*
 * Glimmerdeep: polar geometry helpers.
 * The playfield is a circle of radius 1. Angles are in radians, measured the
 * way the canvas draws them (0 = right, PI/2 = bottom, because y points down).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign((root.GD = root.GD || {}), api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = Math.PI * 2;

  function wrapAngle(a) {
    const w = a % TAU;
    return w < 0 ? w + TAU : w;
  }

  /** Shortest signed turn from `from` to `to`, in (-PI, PI]. */
  function angleDiff(from, to) {
    let d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d <= -Math.PI) d += TAU;
    return d;
  }

  /** Turn `current` toward `target` by at most `maxStep`, the short way round. */
  function stepToward(current, target, maxStep) {
    const d = angleDiff(current, target);
    if (Math.abs(d) <= maxStep) return wrapAngle(target);
    return wrapAngle(current + Math.sign(d) * maxStep);
  }

  function toXY(r, a) {
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  }

  function polarDistance(r1, a1, r2, a2) {
    const p = toXY(r1, a1);
    const q = toXY(r2, a2);
    return Math.hypot(p.x - q.x, p.y - q.y);
  }

  /** Things near the centre are far away, so they are drawn smaller. */
  function depthScale(r) {
    const c = Math.min(1.2, Math.max(0, r));
    return 0.22 + 0.78 * c;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function easeOutCubic(u) {
    const k = 1 - clamp(u, 0, 1);
    return 1 - k * k * k;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /** Small seeded random number generator, so tests and replays are repeatable. */
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  return {
    TAU,
    wrapAngle,
    angleDiff,
    stepToward,
    toXY,
    polarDistance,
    depthScale,
    clamp,
    easeOutCubic,
    smoothstep,
    mulberry32,
  };
});
