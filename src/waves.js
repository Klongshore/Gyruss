/*
 * Glimmerdeep: stage plans (who swims out of the Rift, when, and where they settle)
 * and the swim paths they follow.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? Object.assign({}, require('./geometry.js'), require('./rules.js'))
    : root.GD;
  const api = factory(deps);
  if (isNode) module.exports = api;
  else Object.assign((root.GD = root.GD || {}), api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GD) {
  'use strict';

  const { TAU, angleDiff, wrapAngle, easeOutCubic, smoothstep, clamp } = GD;

  /** Radii of the four rings the creatures circle on while they wait. */
  const RING_RADII = [0.26, 0.36, 0.46, 0.56];
  const SLOTS_PER_RING = 12;
  const WAVE_SIZE = 8;
  const SPAWN_GAP = 0.14; // seconds between creatures in one wave
  const WAVE_GAP = 3.2; // seconds between waves
  const ENTER_TIME = 3.0; // seconds for the swim out to the ring (at speed 1)

  /** Spread each ring's slots so a wave of eight is evenly spaced. */
  const SLOT_ORDER = [0, 6, 3, 9, 1, 7, 4, 10, 2, 8, 5, 11];

  const MIXES = [
    ['jelly'],
    ['jelly', 'angler'],
    ['angler', 'puffer'],
    ['shellback', 'jelly'],
    ['puffer', 'shellback', 'angler'],
  ];

  const PATTERNS = ['spiral', 'loop', 'weave'];

  function allSlots() {
    const out = [];
    for (let ring = 0; ring < RING_RADII.length; ring++) {
      for (const index of SLOT_ORDER) out.push({ ring, index });
    }
    return out;
  }

  /** Where a ring slot sits right now. The rings breathe and turn, alternately. */
  function slotPosition(slot, time, spin) {
    const base = RING_RADII[slot.ring];
    const r = base * (1 + 0.04 * Math.sin(time * 1.6 + slot.ring));
    const dir = slot.ring % 2 === 0 ? 1 : -1;
    const a = wrapAngle((slot.index * TAU) / SLOTS_PER_RING + (slot.ring * TAU) / 48 + dir * spin);
    return { r, a };
  }

  /**
   * Position along a swim path at progress u (0..1).
   * Paths that end in the ring finish exactly on (targetR, targetA).
   */
  function pathPosition(pattern, u, startAngle, dir, targetR, targetA) {
    const k = clamp(u, 0, 1);
    let r;
    let base;
    switch (pattern) {
      case 'loop':
        r = targetR * easeOutCubic(k) + 0.4 * Math.sin(Math.PI * k);
        base = startAngle + dir * 1.2 * Math.PI * k;
        break;
      case 'weave':
        r = targetR * k + 0.14 * Math.sin(2 * Math.PI * k);
        base = startAngle + dir * (0.7 * Math.PI * k + 0.45 * Math.sin(4 * Math.PI * k));
        break;
      case 'tide': {
        // Bonus shrimp: sweep out almost to the rim and sink back into the Rift.
        r = 0.02 + 0.9 * Math.pow(Math.sin(Math.PI * k), 0.8);
        return { r, a: wrapAngle(startAngle + dir * 2.2 * Math.PI * k) };
      }
      case 'spiral':
      default:
        r = targetR * easeOutCubic(k);
        base = startAngle + dir * 1.6 * Math.PI * k;
        break;
    }
    r = Math.max(0.02, r);
    const blend = smoothstep(0.55, 1, k);
    const a = wrapAngle(base + angleDiff(base, targetA) * blend);
    return { r, a };
  }

  /**
   * Build the list of creatures for a stage. `rng` gives each wave its start angle.
   * Every entry has `at` (seconds into the stage) and is ready to spawn.
   */
  function buildStagePlan(stage, rng) {
    if (GD.isBonusStage(stage)) {
      const spawns = [];
      for (let w = 0; w < 4; w++) {
        const startAngle = rng() * TAU;
        const dir = w % 2 === 0 ? 1 : -1;
        for (let i = 0; i < WAVE_SIZE; i++) {
          spawns.push({ at: 0.5 + w * 2.6 + i * 0.16, type: 'shrimp', pattern: 'tide', dir, startAngle, slot: null });
        }
      }
      return { bonus: true, spawns, pearlAt: null };
    }

    const n = GD.diveNumber(stage);
    const waveCount = Math.min(5, 4 + Math.floor((n - 1) / 4));
    const slots = allSlots();
    const spawns = [];
    for (let w = 0; w < waveCount; w++) {
      const mix = n === 1 ? MIXES[w % 4] : MIXES[(w + n - 1) % MIXES.length];
      const pattern = PATTERNS[(w + n - 1) % PATTERNS.length];
      const dir = w % 2 === 0 ? 1 : -1;
      const startAngle = rng() * TAU;
      for (let i = 0; i < WAVE_SIZE; i++) {
        spawns.push({
          at: 0.5 + w * WAVE_GAP + i * SPAWN_GAP,
          type: mix[i % mix.length],
          pattern,
          dir,
          startAngle,
          slot: slots[w * WAVE_SIZE + i],
        });
      }
    }
    return { bonus: false, spawns, pearlAt: 7.5 };
  }

  return {
    RING_RADII,
    SLOTS_PER_RING,
    WAVE_SIZE,
    ENTER_TIME,
    allSlots,
    slotPosition,
    pathPosition,
    buildStagePlan,
  };
});
