'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/geometry.js');

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);

test('angles_just_either_side_of_zero_differ_by_the_short_way_round', () => {
  close(G.angleDiff(G.TAU - 0.1, 0.1), 0.2);
  close(G.angleDiff(0.1, G.TAU - 0.1), -0.2);
});

test('negative_or_huge_angle_wraps_into_one_turn', () => {
  close(G.wrapAngle(-0.5), G.TAU - 0.5);
  close(G.wrapAngle(3 * G.TAU + 1), 1);
});

test('target_within_reach_is_reached_exactly', () => {
  close(G.stepToward(1, 1.05, 0.1), 1.05);
});

test('target_out_of_reach_moves_only_the_step_across_zero', () => {
  close(G.stepToward(0.05, G.TAU - 0.5, 0.1), G.TAU - 0.05);
});

test('points_opposite_each_other_on_the_rim_are_two_apart', () => {
  close(G.polarDistance(1, 0, 1, Math.PI), 2);
});

test('things_at_the_centre_are_drawn_smaller_than_at_the_rim', () => {
  assert.ok(G.depthScale(0.1) < G.depthScale(0.9));
  close(G.depthScale(1), 1);
});

test('same_seed_gives_the_same_random_numbers', () => {
  const a = G.mulberry32(42);
  const b = G.mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  const r = G.mulberry32(7)();
  assert.ok(r >= 0 && r < 1);
});
