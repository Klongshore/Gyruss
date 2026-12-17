'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GM = require('../src/game.js');
const G = require('../src/geometry.js');

/** A game in the middle of stage `stage`, with the water empty and nothing more coming. */
function quietGame(stage = 1) {
  const game = GM.createGame({ rng: G.mulberry32(3) });
  GM.startGame(game, { stage });
  game.mode = 'play';
  game.spawnQueue = [];
  game.pearlAt = null;
  game.diveTimer = 999;
  GM.takeEvents(game);
  return game;
}

/** An anchored creature straight in front of the player, between the player and the Rift. */
function anchorAhead(game, type, r = 0.5) {
  return GM.spawnEnemy(game, { type, state: 'anchored', r, a: game.player.angle });
}

function run(game, seconds, input = {}) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) GM.update(game, dt, input);
}

test('new_game_starts_on_stage_one_with_three_ships_and_an_intro', () => {
  const game = GM.createGame({ rng: G.mulberry32(1) });
  GM.startGame(game);
  assert.equal(game.stage, 1);
  assert.equal(game.lives, 3);
  assert.equal(game.mode, 'intro');
  const kinds = GM.takeEvents(game).map((e) => e.type);
  assert.deepEqual(kinds, ['start', 'stage']);
  run(game, 2.5);
  assert.equal(game.mode, 'play');
});

test('title_screen_ignores_updates', () => {
  const game = GM.createGame();
  GM.update(game, 0.1, { fire: true, targetAngle: 0 });
  assert.equal(game.time, 0);
  assert.equal(game.shots.length, 0);
});

test('player_steering_toward_the_top_takes_the_short_way_at_limited_speed', () => {
  const game = quietGame();
  game.player.angle = Math.PI / 2;
  GM.update(game, 0.05, { targetAngle: 0 });
  assert.ok(Math.abs(game.player.angle - (Math.PI / 2 - 3.4 * 0.05)) < 1e-9);
  run(game, 2, { targetAngle: 0 });
  assert.ok(Math.abs(G.angleDiff(game.player.angle, 0)) < 1e-9);
});

test('holding_fire_never_puts_more_than_four_shots_in_the_water', () => {
  const game = quietGame();
  let most = 0;
  for (let i = 0; i < 120; i++) {
    GM.update(game, 1 / 60, { fire: true });
    most = Math.max(most, game.shots.length);
  }
  assert.ok(most <= GM.MAX_SHOTS);
  assert.ok(most >= 3);
});

test('jelly_waiting_in_the_ring_is_destroyed_by_one_shot_for_50', () => {
  const game = quietGame();
  const jelly = anchorAhead(game, 'jelly');
  anchorAhead(game, 'jelly', 0.12); // a second one deeper, so the stage does not end
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.5);
  assert.ok(!game.enemies.includes(jelly));
  assert.equal(game.score, 50);
  assert.ok(GM.takeEvents(game).some((e) => e.type === 'kill' && e.enemy === 'jelly'));
});

test('moving_creature_is_worth_double', () => {
  const game = quietGame();
  const jelly = anchorAhead(game, 'jelly');
  jelly.state = 'dive';
  jelly.r = 0.6;
  anchorAhead(game, 'jelly', 0.12);
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.15);
  assert.equal(game.score, 100);
});

test('shellback_survives_one_shot_and_breaks_on_the_second', () => {
  const game = quietGame();
  const shell = anchorAhead(game, 'shellback');
  anchorAhead(game, 'jelly', 0.12);
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.4);
  assert.ok(game.enemies.includes(shell));
  assert.equal(shell.hp, 1);
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.4);
  assert.ok(!game.enemies.includes(shell));
  assert.equal(game.score, 150);
});

test('puffer_popped_splits_into_two_pufflings_that_dive_at_the_player', () => {
  const game = quietGame();
  anchorAhead(game, 'puffer');
  anchorAhead(game, 'jelly', 0.12);
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.3);
  const pufflings = game.enemies.filter((e) => e.type === 'puffling');
  assert.equal(pufflings.length, 2);
  assert.ok(pufflings.every((e) => e.state === 'dive'));
});

test('pearl_struck_twice_gives_twin_beams_and_500', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = game.player.angle + 1; // out of the line of fire
  game.pearl = { r: 0.4, a: game.player.angle, hp: 2, life: 9, flash: 0 };
  for (let i = 0; i < 2; i++) {
    GM.update(game, 1 / 60, { fire: true });
    for (let k = 0; k < 24; k++) {
      if (game.pearl) game.pearl.a = game.player.angle; // hold the drifting pearl in the line of fire
      GM.update(game, 1 / 60, {});
    }
  }
  assert.equal(game.pearl, null);
  assert.equal(game.player.twin, true);
  assert.equal(game.score, 500);
  GM.update(game, 1 / 60, { fire: true });
  assert.equal(game.shots.length, 2);
});

test('enemy_shot_reaching_the_player_costs_a_ship_and_the_twin_beams', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = 3;
  game.player.twin = true;
  game.enemyShots.push({ r: 0.8, a: game.player.angle, speed: 0.6 });
  run(game, 0.3);
  assert.equal(game.lives, 2);
  assert.equal(game.mode, 'dying');
  assert.equal(game.player.twin, false);
  run(game, 2.2);
  assert.equal(game.mode, 'play');
  assert.equal(game.player.alive, true);
  assert.ok(game.player.invuln > 0);
});

test('fresh_ship_is_not_hurt_while_it_is_shielded', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = 3;
  game.player.invuln = 2;
  game.enemyShots.push({ r: 0.85, a: game.player.angle, speed: 0.6 });
  run(game, 0.3);
  assert.equal(game.lives, 3);
});

test('diving_creature_that_rams_the_player_is_lost_with_the_ship', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = 3;
  const diver = GM.spawnEnemy(game, { type: 'jelly', state: 'dive', r: 0.8, a: game.player.angle });
  diver.shotsLeft = 0;
  run(game, 0.5);
  assert.equal(game.lives, 2);
  assert.ok(!game.enemies.includes(diver));
});

test('losing_the_last_ship_ends_the_game_with_the_score', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = 3;
  game.lives = 1;
  game.score = 1234;
  game.enemyShots.push({ r: 0.8, a: game.player.angle, speed: 0.6 });
  run(game, 2.6);
  assert.equal(game.mode, 'gameover');
  const over = GM.takeEvents(game).find((e) => e.type === 'gameover');
  assert.equal(over.score, 1234);
});

test('diver_that_misses_swims_back_to_its_seat_in_the_ring', () => {
  const game = quietGame();
  game.player.alive = false; // nobody to chase or shoot at
  game.mode = 'dying';
  game.respawnTimer = 999;
  const e = GM.spawnEnemy(game, { type: 'jelly', state: 'dive', r: 1.1, a: 0, slot: { ring: 0, index: 0 } });
  run(game, 0.2);
  assert.equal(e.state, 'return');
  run(game, 3);
  assert.equal(e.state, 'ring');
});

test('clearing_the_water_moves_on_to_the_next_stage', () => {
  const game = quietGame();
  run(game, 0.1);
  assert.equal(game.mode, 'clear');
  run(game, 2);
  assert.equal(game.stage, 2);
  assert.equal(game.mode, 'intro');
});

test('crossing_20000_points_gives_an_extra_ship_once', () => {
  const game = quietGame();
  GM.addScore(game, 19990);
  assert.equal(game.lives, 3);
  GM.addScore(game, 20);
  assert.equal(game.lives, 4);
  GM.addScore(game, 100);
  assert.equal(game.lives, 4);
  assert.ok(GM.takeEvents(game).some((e) => e.type === 'extra'));
});

test('a_big_jump_past_two_thresholds_gives_two_ships_but_never_more_than_six', () => {
  const game = quietGame();
  GM.addScore(game, 60000);
  assert.equal(game.lives, 5);
  GM.addScore(game, 300000);
  assert.equal(game.lives, 6);
});

test('glow_tide_with_every_shrimp_caught_pays_the_perfect_bonus', () => {
  const game = quietGame(4);
  assert.equal(game.bonus, true);
  game.bonusTotal = 2;
  anchorAhead(game, 'shrimp', 0.6);
  anchorAhead(game, 'shrimp', 0.3);
  for (let i = 0; i < 2; i++) {
    GM.update(game, 1 / 60, { fire: true });
    run(game, 0.4);
  }
  assert.equal(game.mode, 'clear');
  assert.equal(game.clearInfo.perfect, true);
  assert.equal(game.score, 2 * 120 + 6000);
});

test('glow_tide_with_a_shrimp_missed_pays_no_bonus', () => {
  const game = quietGame(4);
  game.bonusTotal = 3;
  game.bonusHits = 0;
  anchorAhead(game, 'shrimp');
  GM.update(game, 1 / 60, { fire: true });
  run(game, 0.4);
  assert.equal(game.clearInfo.perfect, false);
  assert.equal(game.score, 120);
});

test('shrimp_cannot_hurt_the_player', () => {
  const game = quietGame(4);
  const s = GM.spawnEnemy(game, { type: 'shrimp', state: 'dive', r: 0.86, a: game.player.angle });
  s.shotsLeft = 0;
  run(game, 0.1);
  assert.equal(game.lives, 3);
});

test('paused_game_does_not_move_until_resumed', () => {
  const game = quietGame();
  anchorAhead(game, 'jelly', 0.12).a = 3;
  GM.togglePause(game);
  const before = game.time;
  run(game, 1, { targetAngle: 0, fire: true });
  assert.equal(game.time, before);
  assert.equal(game.shots.length, 0);
  GM.togglePause(game);
  run(game, 0.1);
  assert.ok(game.time > before);
});

test('whole_stages_play_out_without_errors_against_a_simple_autopilot', () => {
  const game = GM.createGame({ rng: G.mulberry32(11) });
  GM.startGame(game);
  let maxStage = 1;
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 240 && game.mode !== 'gameover'; i++) {
    // Aim at the nearest creature and keep firing.
    let target = game.player.angle;
    let best = Infinity;
    for (const e of game.enemies) {
      const d = Math.abs(G.angleDiff(game.player.angle, e.a));
      if (d < best) {
        best = d;
        target = e.a;
      }
    }
    GM.update(game, dt, { targetAngle: target, fire: true });
    GM.takeEvents(game);
    maxStage = Math.max(maxStage, game.stage);
    for (const e of game.enemies) assert.ok(Number.isFinite(e.r) && Number.isFinite(e.a));
  }
  assert.ok(maxStage >= 2, 'the autopilot should clear at least the first stage');
});
