/*
 * Glimmerdeep: the game itself, with no drawing and no sound.
 * update() moves everything forward and leaves what happened in `game.events`,
 * which the page turns into pictures and sounds.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? Object.assign({}, require('./geometry.js'), require('./rules.js'), require('./waves.js'))
    : root.GD;
  const api = factory(deps);
  if (isNode) module.exports = api;
  else Object.assign((root.GD = root.GD || {}), api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GD) {
  'use strict';

  const {
    TAU,
    wrapAngle,
    stepToward,
    polarDistance,
    depthScale,
    POINTS,
    PEARL_POINTS,
    GLOW_TIDE_PERFECT_BONUS,
    START_LIVES,
    MAX_LIVES,
  } = GD;

  const PLAYER_R = 0.88;
  const PLAYER_TURN_SPEED = 3.4; // radians per second
  const PLAYER_HIT_RADIUS = 0.034;
  const SHOT_SPEED = 1.6;
  const SHOT_COOLDOWN = 0.17;
  const MAX_SHOTS = 4;
  const TWIN_SPREAD = 0.055;
  const INTRO_TIME = 2.2;
  const RESPAWN_TIME = 2.0;
  const INVULN_TIME = 2.0;
  const PEARL_LIFE = 9;
  const DIVE_SPEED = 0.34;
  const DIVE_TURN = 1.1;

  /** Body size of each creature at the rim; it shrinks toward the centre. */
  const SIZE = {
    jelly: 0.05,
    angler: 0.052,
    shellback: 0.058,
    puffer: 0.054,
    puffling: 0.036,
    shrimp: 0.046,
  };
  const HP = { jelly: 1, angler: 1, shellback: 2, puffer: 1, puffling: 1, shrimp: 1 };

  function createGame(opts) {
    const o = opts || {};
    const game = {
      rng: o.rng || Math.random,
      mode: 'title',
      paused: false,
      time: 0,
      score: 0,
      lives: START_LIVES,
      stage: 0,
      nextExtraIndex: 0,
      player: newPlayer(),
      shots: [],
      enemies: [],
      enemyShots: [],
      pearl: null,
      spawnQueue: [],
      stageTime: 0,
      introTimer: 0,
      clearTimer: 0,
      respawnTimer: 0,
      diveTimer: 0,
      spin: 0,
      bonus: false,
      bonusHits: 0,
      bonusTotal: 0,
      clearInfo: null,
      nextId: 1,
      events: [],
    };
    return game;
  }

  function newPlayer() {
    return { angle: Math.PI / 2, r: PLAYER_R, alive: true, invuln: 0, cooldown: 0, twin: false };
  }

  function startGame(game, options) {
    const o = options || {};
    game.mode = 'intro';
    game.paused = false;
    game.score = 0;
    game.lives = START_LIVES;
    game.nextExtraIndex = 0;
    game.player = newPlayer();
    game.events.push({ type: 'start' });
    beginStage(game, o.stage || 1);
  }

  function beginStage(game, stage) {
    const plan = GD.buildStagePlan(stage, game.rng);
    game.stage = stage;
    game.bonus = plan.bonus;
    game.spawnQueue = plan.spawns.slice();
    game.pearlAt = plan.pearlAt;
    game.pearl = null;
    game.enemies = [];
    game.enemyShots = [];
    game.shots = [];
    game.stageTime = 0;
    game.spin = 0;
    game.bonusHits = 0;
    game.bonusTotal = plan.bonus ? plan.spawns.length : 0;
    game.clearInfo = null;
    game.diveTimer = GD.difficulty(stage).diveInterval + 2;
    game.introTimer = INTRO_TIME;
    game.mode = 'intro';
    game.events.push({ type: 'stage', stage, name: GD.stageName(stage), bonus: plan.bonus });
  }

  function togglePause(game) {
    if (game.mode === 'title' || game.mode === 'gameover') return false;
    game.paused = !game.paused;
    game.events.push({ type: game.paused ? 'pause' : 'resume' });
    return game.paused;
  }

  function addScore(game, pts) {
    game.score += pts;
    while (game.score >= GD.extraLifeThreshold(game.nextExtraIndex)) {
      game.nextExtraIndex++;
      if (game.lives < MAX_LIVES) {
        game.lives++;
        game.events.push({ type: 'extra', lives: game.lives });
      }
    }
  }

  /** Put a creature in the water. `state` is 'enter' (swim out to the ring), 'ring', 'dive', 'tide' or 'anchored'. */
  function spawnEnemy(game, spec) {
    const e = {
      id: game.nextId++,
      type: spec.type,
      hp: HP[spec.type],
      state: spec.state || 'enter',
      r: spec.r != null ? spec.r : 0.02,
      a: spec.a != null ? spec.a : spec.startAngle || 0,
      t: 0,
      dur: spec.dur || GD.ENTER_TIME,
      pattern: spec.pattern || 'spiral',
      dir: spec.dir || 1,
      startAngle: spec.startAngle != null ? spec.startAngle : spec.a || 0,
      slot: spec.slot || null,
      shotsLeft: 0,
      nextShotR: 0,
      flash: 0,
      wobble: game.rng() * TAU,
    };
    if (e.state === 'dive') prepareDive(game, e);
    game.enemies.push(e);
    return e;
  }

  function prepareDive(game, e) {
    const diff = GD.difficulty(game.stage);
    e.state = 'dive';
    e.t = 0;
    const shooter = e.type === 'angler';
    e.shotsLeft = shooter ? 2 + (game.rng() < diff.fireChance ? 1 : 0) : game.rng() < diff.fireChance ? 1 : 0;
    e.nextShotR = Math.max(e.r + 0.06, 0.38 + game.rng() * 0.18);
  }

  function update(game, dt, input) {
    const inp = input || {};
    const step = Math.min(Math.max(dt, 0), 0.05);
    if (game.paused || game.mode === 'title' || game.mode === 'gameover') return;
    game.time += step;

    updatePlayer(game, step, inp);

    if (game.mode === 'intro') {
      game.introTimer -= step;
      updateShots(game, step);
      if (game.introTimer <= 0) game.mode = 'play';
      return;
    }

    if (game.mode === 'clear') {
      game.clearTimer -= step;
      updateShots(game, step);
      if (game.clearTimer <= 0) beginStage(game, game.stage + 1);
      return;
    }

    // 'play' and 'dying' both keep the water moving.
    game.stageTime += step;
    game.spin += 0.2 * step;
    spawnFromQueue(game);
    updatePearl(game, step);
    updateEnemies(game, step);
    if (game.mode === 'play' && game.player.alive) scheduleDives(game, step);
    updateShots(game, step);
    updateEnemyShots(game, step);
    if (game.player.alive) checkPlayerHits(game);

    if (game.mode === 'dying') {
      game.respawnTimer -= step;
      if (game.respawnTimer <= 0) {
        if (game.lives > 0) {
          game.player = Object.assign(newPlayer(), { angle: game.player.angle, invuln: INVULN_TIME });
          game.enemyShots = [];
          game.mode = 'play';
          game.events.push({ type: 'respawn' });
        } else {
          game.mode = 'gameover';
          game.events.push({ type: 'gameover', score: game.score, stage: game.stage });
        }
      }
      return;
    }

    if (game.spawnQueue.length === 0 && game.enemies.length === 0) stageClear(game);
  }

  function updatePlayer(game, dt, inp) {
    const p = game.player;
    if (!p.alive) return;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
    if (typeof inp.targetAngle === 'number' && isFinite(inp.targetAngle)) {
      p.angle = stepToward(p.angle, wrapAngle(inp.targetAngle), PLAYER_TURN_SPEED * dt);
    }
    const canFire = game.mode === 'play' || game.mode === 'intro' || game.mode === 'clear';
    if (inp.fire && canFire && p.cooldown <= 0) fire(game);
  }

  function fire(game) {
    const p = game.player;
    const perVolley = p.twin ? 2 : 1;
    const limit = MAX_SHOTS * perVolley;
    if (game.shots.length + perVolley > limit) return false;
    const angles = p.twin ? [p.angle - TWIN_SPREAD, p.angle + TWIN_SPREAD] : [p.angle];
    for (const a of angles) game.shots.push({ r: p.r - 0.04, a: wrapAngle(a) });
    p.cooldown = SHOT_COOLDOWN;
    game.events.push({ type: 'shoot', twin: p.twin });
    return true;
  }

  function spawnFromQueue(game) {
    while (game.spawnQueue.length && game.spawnQueue[0].at <= game.stageTime) {
      const s = game.spawnQueue.shift();
      const speed = GD.difficulty(game.stage).speed;
      spawnEnemy(game, {
        type: s.type,
        state: s.type === 'shrimp' ? 'tide' : 'enter',
        pattern: s.pattern,
        dir: s.dir,
        startAngle: s.startAngle,
        a: s.startAngle,
        slot: s.slot,
        dur: (s.type === 'shrimp' ? 4.2 : GD.ENTER_TIME) / speed,
      });
    }
  }

  function updatePearl(game, dt) {
    if (game.pearlAt != null && game.stageTime >= game.pearlAt && game.mode === 'play') {
      game.pearlAt = null;
      game.pearl = { r: 0.02, a: game.rng() * TAU, hp: 2, life: PEARL_LIFE, flash: 0 };
      game.events.push({ type: 'pearl' });
    }
    const pearl = game.pearl;
    if (!pearl) return;
    pearl.life -= dt;
    if (pearl.r < 0.15) pearl.r = Math.min(0.15, pearl.r + 0.12 * dt);
    pearl.a = wrapAngle(pearl.a + 0.9 * dt);
    if (pearl.flash > 0) pearl.flash -= dt;
    if (pearl.life <= 0) {
      game.pearl = null;
      game.events.push({ type: 'pearlGone' });
    }
  }

  function updateEnemies(game, dt) {
    const diff = GD.difficulty(game.stage);
    const playerOk = game.player.alive && game.mode === 'play';
    const keep = [];
    for (const e of game.enemies) {
      if (e.flash > 0) e.flash -= dt;
      e.t += dt;
      let alive = true;
      switch (e.state) {
        case 'enter':
        case 'return': {
          const target = GD.slotPosition(e.slot, game.time, game.spin);
          const pos = GD.pathPosition(e.pattern, e.t / e.dur, e.startAngle, e.dir, target.r, target.a);
          e.r = pos.r;
          e.a = pos.a;
          if (e.t >= e.dur) e.state = 'ring';
          break;
        }
        case 'ring': {
          const pos = GD.slotPosition(e.slot, game.time, game.spin);
          e.r = pos.r;
          e.a = pos.a;
          const rate = e.type === 'angler' ? diff.ringFireRate * 2 : diff.ringFireRate;
          if (playerOk && game.rng() < rate * dt) enemyFire(game, e);
          break;
        }
        case 'dive': {
          e.r += DIVE_SPEED * diff.speed * dt;
          const target = game.player.alive ? game.player.angle : e.a;
          const wobble = Math.sin(e.t * 5 + e.wobble) * 0.5 * dt;
          e.a = stepToward(e.a, target, DIVE_TURN * diff.speed * dt);
          e.a = wrapAngle(e.a + wobble);
          if (playerOk && e.shotsLeft > 0 && e.r >= e.nextShotR) {
            enemyFire(game, e);
            e.shotsLeft--;
            e.nextShotR += 0.15;
          }
          if (e.r > 1.12) {
            if (e.slot) {
              e.state = 'return';
              e.t = 0;
              e.r = 0.02;
              e.startAngle = game.rng() * TAU;
              e.a = e.startAngle;
              e.pattern = 'spiral';
              e.dir = game.rng() < 0.5 ? 1 : -1;
              e.dur = 2.6 / diff.speed;
            } else {
              alive = false; // pufflings have no seat in the ring; they swim off
            }
          }
          break;
        }
        case 'tide': {
          const pos = GD.pathPosition('tide', e.t / e.dur, e.startAngle, e.dir, 0, 0);
          e.r = pos.r;
          e.a = pos.a;
          if (e.t >= e.dur) {
            alive = false;
            game.events.push({ type: 'shrimpEscaped' });
          }
          break;
        }
        case 'anchored':
        default:
          break;
      }
      if (alive) keep.push(e);
    }
    game.enemies = keep;
  }

  function scheduleDives(game, dt) {
    const diff = GD.difficulty(game.stage);
    game.diveTimer -= dt;
    if (game.diveTimer > 0) return;
    const allOut = game.spawnQueue.length === 0;
    const interval = diff.diveInterval * (allOut ? 0.6 : 1);
    game.diveTimer = interval * (0.7 + 0.6 * game.rng());
    const waiting = game.enemies.filter((e) => e.state === 'ring');
    const count = Math.min(waiting.length, diff.divers + (allOut && waiting.length <= 6 ? 1 : 0));
    for (let i = 0; i < count; i++) {
      const pick = Math.floor(game.rng() * waiting.length);
      const e = waiting.splice(pick, 1)[0];
      prepareDive(game, e);
      game.events.push({ type: 'dive', enemy: e.type });
    }
  }

  function enemyFire(game, e) {
    const diff = GD.difficulty(game.stage);
    game.enemyShots.push({ r: e.r + 0.02, a: e.a, speed: diff.shotSpeed });
    game.events.push({ type: 'enemyShot' });
  }

  function hitRadius(e) {
    return SIZE[e.type] * 0.75 * depthScale(e.r);
  }

  function updateShots(game, dt) {
    const keep = [];
    for (const s of game.shots) {
      const travel = SHOT_SPEED * dt;
      const steps = Math.max(1, Math.ceil(travel / 0.01));
      let spent = false;
      for (let k = 0; k < steps && !spent; k++) {
        s.r -= travel / steps;
        spent = shotHits(game, s);
      }
      if (!spent && s.r > 0.05) keep.push(s);
    }
    game.shots = keep;
  }

  function shotHits(game, s) {
    const shotR = 0.012;
    const pearl = game.pearl;
    if (pearl && polarDistance(s.r, s.a, pearl.r, pearl.a) < 0.05 * depthScale(pearl.r) + shotR) {
      pearl.hp--;
      pearl.flash = 0.15;
      if (pearl.hp <= 0) {
        game.pearl = null;
        game.player.twin = true;
        addScore(game, PEARL_POINTS);
        game.events.push({ type: 'powerup', r: pearl.r, a: pearl.a });
      } else {
        game.events.push({ type: 'clank', r: pearl.r, a: pearl.a });
      }
      return true;
    }
    for (const e of game.enemies) {
      if (polarDistance(s.r, s.a, e.r, e.a) < hitRadius(e) + shotR) {
        damageEnemy(game, e);
        return true;
      }
    }
    return false;
  }

  function damageEnemy(game, e) {
    e.hp--;
    e.flash = 0.15;
    if (e.hp > 0) {
      game.events.push({ type: 'clank', r: e.r, a: e.a });
      return;
    }
    const idx = game.enemies.indexOf(e);
    if (idx >= 0) game.enemies.splice(idx, 1);
    const table = POINTS[e.type];
    const pts = e.state === 'ring' || e.state === 'anchored' ? table.ring : table.moving;
    addScore(game, pts);
    game.events.push({ type: 'kill', enemy: e.type, r: e.r, a: e.a, points: pts });
    if (e.type === 'shrimp') game.bonusHits++;
    if (e.type === 'puffer') {
      for (const off of [-0.22, 0.22]) {
        spawnEnemy(game, { type: 'puffling', state: 'dive', r: e.r, a: wrapAngle(e.a + off) });
      }
      game.events.push({ type: 'split', r: e.r, a: e.a });
    }
  }

  function updateEnemyShots(game, dt) {
    const keep = [];
    for (const s of game.enemyShots) {
      s.r += s.speed * dt;
      if (s.r < 1.1) keep.push(s);
    }
    game.enemyShots = keep;
  }

  function checkPlayerHits(game) {
    const p = game.player;
    if (p.invuln > 0) return;
    for (let i = 0; i < game.enemyShots.length; i++) {
      const s = game.enemyShots[i];
      if (polarDistance(s.r, s.a, p.r, p.angle) < PLAYER_HIT_RADIUS + 0.01) {
        game.enemyShots.splice(i, 1);
        loseLife(game);
        return;
      }
    }
    if (game.bonus) return; // Glow Tide shrimp are harmless
    for (const e of game.enemies) {
      if (e.state !== 'dive') continue;
      if (polarDistance(e.r, e.a, p.r, p.angle) < PLAYER_HIT_RADIUS + hitRadius(e)) {
        game.enemies.splice(game.enemies.indexOf(e), 1);
        game.events.push({ type: 'kill', enemy: e.type, r: e.r, a: e.a, points: 0 });
        loseLife(game);
        return;
      }
    }
  }

  function loseLife(game) {
    const p = game.player;
    p.alive = false;
    p.twin = false;
    game.lives--;
    game.shots = [];
    game.mode = 'dying';
    game.respawnTimer = RESPAWN_TIME;
    game.events.push({ type: 'playerHit', angle: p.angle, lives: game.lives });
  }

  function stageClear(game) {
    let bonusPoints = 0;
    let perfect = false;
    if (game.bonus) {
      perfect = game.bonusHits === game.bonusTotal;
      if (perfect) {
        bonusPoints = GLOW_TIDE_PERFECT_BONUS;
        addScore(game, bonusPoints);
      }
    }
    game.clearInfo = {
      bonus: game.bonus,
      hits: game.bonusHits,
      total: game.bonusTotal,
      perfect,
      bonusPoints,
    };
    game.pearl = null;
    game.enemyShots = [];
    game.mode = 'clear';
    game.clearTimer = game.bonus ? 3.5 : 1.6;
    game.events.push(Object.assign({ type: 'clear', stage: game.stage }, game.clearInfo));
  }

  /** Hand over what happened since the last call, and forget it. */
  function takeEvents(game) {
    const out = game.events;
    game.events = [];
    return out;
  }

  return {
    PLAYER_R,
    MAX_SHOTS,
    SIZE,
    createGame,
    startGame,
    beginStage,
    togglePause,
    spawnEnemy,
    update,
    takeEvents,
    addScore,
  };
});
