'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/waves.js');
const G = require('../src/geometry.js');

const rng = () => G.mulberry32(1);

test('first_stage_sends_four_waves_of_eight_with_a_pearl', () => {
  const plan = W.buildStagePlan(1, rng());
  assert.equal(plan.bonus, false);
  assert.equal(plan.spawns.length, 32);
  assert.ok(plan.pearlAt > 0);
  assert.ok(plan.spawns.every((s) => s.slot));
});

test('later_stage_sends_a_fifth_wave', () => {
  assert.equal(W.buildStagePlan(7, rng()).spawns.length, 40);
});

test('no_two_creatures_in_a_stage_share_a_ring_seat', () => {
  const plan = W.buildStagePlan(9, rng());
  const keys = plan.spawns.map((s) => s.slot.ring + ':' + s.slot.index);
  assert.equal(new Set(keys).size, keys.length);
});

test('spawn_times_never_go_backwards', () => {
  const plan = W.buildStagePlan(6, rng());
  for (let i = 1; i < plan.spawns.length; i++) assert.ok(plan.spawns[i].at >= plan.spawns[i - 1].at);
});

test('glow_tide_sends_32_shrimp_with_no_seats_and_no_pearl', () => {
  const plan = W.buildStagePlan(4, rng());
  assert.equal(plan.bonus, true);
  assert.equal(plan.spawns.length, 32);
  assert.ok(plan.spawns.every((s) => s.type === 'shrimp' && s.slot === null));
  assert.equal(plan.pearlAt, null);
});

for (const pattern of ['spiral', 'loop', 'weave']) {
  test(`${pattern}_path_starts_at_the_rift_and_ends_on_its_seat`, () => {
    const start = W.pathPosition(pattern, 0, 1.0, 1, 0.46, 4.0);
    const end = W.pathPosition(pattern, 1, 1.0, 1, 0.46, 4.0);
    assert.ok(start.r < 0.05);
    assert.ok(Math.abs(end.r - 0.46) < 1e-9);
    assert.ok(Math.abs(G.angleDiff(end.a, 4.0)) < 1e-9);
  });
}

test('tide_path_sweeps_out_near_the_rim_and_sinks_back', () => {
  const mid = W.pathPosition('tide', 0.5, 0, 1, 0, 0);
  const end = W.pathPosition('tide', 1, 0, 1, 0, 0);
  assert.ok(mid.r > 0.85);
  assert.ok(end.r < 0.05);
});

test('neighbouring_rings_turn_opposite_ways', () => {
  const a0 = W.slotPosition({ ring: 0, index: 0 }, 0, 0).a;
  const a1 = W.slotPosition({ ring: 0, index: 0 }, 0, 0.1).a;
  const b0 = W.slotPosition({ ring: 1, index: 0 }, 0, 0).a;
  const b1 = W.slotPosition({ ring: 1, index: 0 }, 0, 0.1).a;
  assert.ok(G.angleDiff(a0, a1) > 0);
  assert.ok(G.angleDiff(b0, b1) < 0);
});
