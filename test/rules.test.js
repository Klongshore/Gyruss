'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/rules.js');

test('extra_life_thresholds_are_20k_60k_then_every_60k', () => {
  assert.deepEqual([0, 1, 2, 3].map(R.extraLifeThreshold), [20000, 60000, 120000, 180000]);
});

test('every_fourth_stage_is_a_glow_tide', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(R.isBonusStage), [false, false, false, true, false, true]);
  assert.equal(R.stageName(4), 'Glow Tide');
});

test('dive_stages_skip_bonus_stages_when_naming_zones', () => {
  assert.equal(R.stageName(1), 'Sunlit Shelf');
  assert.equal(R.stageName(5), 'Lantern Reef');
});

test('after_the_last_zone_names_repeat_with_a_numeral', () => {
  // The 10th dive stage is stage 13 (stages 4, 8 and 12 are Glow Tides).
  assert.equal(R.diveNumber(13), 10);
  assert.equal(R.stageName(13), 'Sunlit Shelf II');
});

test('later_stages_are_faster_and_dive_more_often_up_to_a_cap', () => {
  const first = R.difficulty(1);
  const later = R.difficulty(10);
  const far = R.difficulty(200);
  assert.ok(later.speed > first.speed);
  assert.ok(later.diveInterval < first.diveInterval);
  assert.equal(far.speed, 1.75);
  assert.equal(far.divers, 3);
});

test('a_bonus_stage_is_as_hard_as_the_dive_stage_before_it', () => {
  assert.deepEqual(R.difficulty(4), R.difficulty(3));
});

test('new_best_score_on_a_full_table_goes_first_and_drops_the_last', () => {
  const list = [500, 400, 300, 200, 100].map((score) => ({ score, stage: 1, date: '2026-12-17' }));
  const { list: next, rank } = R.insertHighScore(list, { score: 900, stage: 3, date: '2026-12-17' });
  assert.equal(rank, 0);
  assert.equal(next.length, 5);
  assert.equal(next[0].score, 900);
  assert.equal(next[4].score, 200);
});

test('tie_with_an_old_score_places_the_new_one_below_it', () => {
  const list = [{ score: 300, stage: 2, date: '2026-12-01' }];
  const { rank } = R.insertHighScore(list, { score: 300, stage: 1, date: '2026-12-17' });
  assert.equal(rank, 1);
});

test('score_below_a_full_table_does_not_get_in', () => {
  const list = [500, 400, 300, 200, 100].map((score) => ({ score, stage: 1, date: '2026-12-17' }));
  assert.equal(R.insertHighScore(list, { score: 100, stage: 1, date: '2026-12-17' }).rank, -1);
  assert.equal(R.qualifiesForHighScore([], 0), false);
});

test('damaged_saved_scores_are_cleaned_sorted_and_capped', () => {
  const raw = [
    { score: 10, stage: 1, date: '2026-12-17' },
    { score: 'lots', stage: 1, date: '2026-12-17' },
    null,
    { score: 50, stage: 2, date: '17/12/2026' },
    ...[90, 80, 70, 60, 40].map((score) => ({ score, stage: 3, date: '2026-12-16', extra: '<b>' })),
  ];
  const clean = R.sanitizeHighScores(raw);
  assert.deepEqual(clean.map((e) => e.score), [90, 80, 70, 60, 40]);
  assert.equal(clean[0].extra, undefined);
  assert.deepEqual(R.sanitizeHighScores('nope'), []);
});

test('local_date_is_written_year_month_day', () => {
  assert.equal(R.localDate(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
});
