/*
 * Glimmerdeep: wires the game, drawing, sound, controls and the page together.
 */
(function (root) {
  'use strict';

  const GD = root.GD;
  const doc = root.document;
  const $ = (id) => doc.getElementById(id);

  const SCORES_KEY = 'glimmerdeep.highscores.v1';
  const MUTE_KEY = 'glimmerdeep.muted';

  const store = {
    get(key) {
      try {
        return root.localStorage.getItem(key);
      } catch (e) {
        return null;
      }
    },
    set(key, value) {
      try {
        root.localStorage.setItem(key, value);
      } catch (e) {
        /* storage blocked: scores last for this visit only */
      }
    },
  };

  function loadScores() {
    try {
      return GD.sanitizeHighScores(JSON.parse(store.get(SCORES_KEY) || '[]'));
    } catch (e) {
      return [];
    }
  }

  const canvas = $('sea');
  const game = GD.createGame();
  const renderer = new GD.Renderer(canvas);
  const sound = new GD.Sound();
  const input = new GD.Input(canvas);
  let scores = loadScores();
  let lastRank = -1;
  let gameOverAt = 0;
  let bannerTimer = 0;

  sound.muted = store.get(MUTE_KEY) === '1';

  function setOverlay(id) {
    for (const el of doc.querySelectorAll('.overlay')) el.hidden = el.id !== id;
  }

  function scoreRows(list, highlight) {
    if (!list.length) return '<li class="empty">No scores yet. Yours could be first.</li>';
    return list
      .map(
        (e, i) =>
          '<li' +
          (i === highlight ? ' class="new"' : '') +
          '><span>' +
          (i + 1) +
          '</span><b>' +
          e.score.toLocaleString() +
          '</b><small>stage ' +
          e.stage +
          ' · ' +
          e.date +
          '</small></li>'
      )
      .join('');
  }

  function showTitle() {
    $('title-scores').innerHTML = scoreRows(scores, -1);
    setOverlay('title');
  }

  function startGame() {
    sound.unlock();
    renderer.reset();
    GD.startGame(game);
    lastRank = -1;
    setOverlay(null);
    if (!sound.muted) sound.startMusic();
    canvas.focus();
  }

  function togglePause() {
    if (!GD.togglePause(game) && game.mode !== 'title' && game.mode !== 'gameover') {
      setOverlay(null);
      if (!sound.muted) sound.startMusic();
    } else if (game.paused) {
      setOverlay('paused');
      sound.stopMusic();
    }
    updateButtons();
  }

  function toggleMute() {
    sound.unlock();
    sound.setMuted(!sound.muted);
    store.set(MUTE_KEY, sound.muted ? '1' : '0');
    if (sound.muted) sound.stopMusic();
    else if (game.mode !== 'title' && game.mode !== 'gameover' && !game.paused) sound.startMusic();
    updateButtons();
  }

  function updateButtons() {
    $('mute').textContent = sound.muted ? 'Sound off' : 'Sound on';
    $('mute').setAttribute('aria-pressed', String(sound.muted));
    $('pause').textContent = game.paused ? 'Resume' : 'Pause';
    $('pause').disabled = game.mode === 'title' || game.mode === 'gameover';
  }

  function showBanner(main, sub, seconds) {
    $('banner-main').textContent = main;
    $('banner-sub').textContent = sub;
    $('banner').hidden = false;
    $('banner').classList.remove('show');
    void $('banner').offsetWidth;
    $('banner').classList.add('show');
    bannerTimer = seconds;
  }

  function gameOver(score, stage) {
    sound.stopMusic();
    const result = GD.insertHighScore(scores, { score, stage, date: GD.localDate(new Date()) });
    if (result.rank >= 0) {
      scores = result.list;
      store.set(SCORES_KEY, JSON.stringify(scores));
    }
    lastRank = result.rank;
    $('final-score').textContent = score.toLocaleString();
    $('final-note').textContent =
      result.rank === 0 && scores.length > 1
        ? 'A new best!'
        : result.rank >= 0
          ? 'You made the top five.'
          : 'You reached ' + GD.stageName(stage) + '.';
    $('over-scores').innerHTML = scoreRows(scores, lastRank);
    gameOverAt = performance.now();
    setOverlay('gameover');
    updateButtons();
  }

  function handleEvent(e) {
    renderer.onEvent(e);
    switch (e.type) {
      case 'stage':
        showBanner(e.bonus ? 'Glow Tide' : 'Stage ' + e.stage, e.bonus ? 'Catch every glowing shrimp' : e.name, 2.2);
        sound.play('stage');
        break;
      case 'clear':
        if (e.bonus) {
          showBanner(
            e.hits + ' of ' + e.total + ' shrimp',
            e.perfect ? 'Perfect! +' + e.bonusPoints.toLocaleString() : 'No bonus this time',
            3.2
          );
          sound.play(e.perfect ? 'perfect' : 'clear');
        } else {
          sound.play('clear');
        }
        break;
      case 'gameover':
        sound.play('gameover');
        gameOver(e.score, e.stage);
        break;
      case 'extra':
        showBanner('Extra ship', 'Glim has a new friend', 1.6);
        sound.play('extra');
        break;
      default:
        sound.play(e.type, e);
        break;
    }
  }

  const hud = { score: -1, best: -1, lives: -1, stage: -1, twin: null };
  function updateHud() {
    const best = Math.max(game.score, scores.length ? scores[0].score : 0);
    if (hud.score !== game.score) {
      hud.score = game.score;
      $('score').textContent = game.score.toLocaleString();
    }
    if (hud.best !== best) {
      hud.best = best;
      $('best').textContent = best.toLocaleString();
    }
    if (hud.stage !== game.stage) {
      hud.stage = game.stage;
      $('stage').textContent = game.stage > 0 ? game.stage + ' · ' + GD.stageName(game.stage) : '';
    }
    const lives = game.mode === 'title' ? 0 : game.lives;
    if (hud.lives !== lives) {
      hud.lives = lives;
      $('lives').innerHTML = '<i></i>'.repeat(Math.max(0, lives));
      $('lives').setAttribute('aria-label', lives + (lives === 1 ? ' ship' : ' ships'));
    }
    const twin = game.player.twin && game.player.alive;
    if (hud.twin !== twin) {
      hud.twin = twin;
      $('twin').hidden = !twin;
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    GD.update(game, dt, input.read());
    for (const e of GD.takeEvents(game)) handleEvent(e);
    renderer.draw(game, dt);
    if (bannerTimer > 0 && !game.paused) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) $('banner').hidden = true;
    }
    updateHud();
    root.requestAnimationFrame(frame);
  }

  root.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      togglePause();
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      if (game.mode === 'title') {
        e.preventDefault();
        startGame();
      } else if (game.mode === 'gameover' && performance.now() - gameOverAt > 900) {
        e.preventDefault();
        startGame();
      } else if (game.paused && e.code === 'Enter') {
        togglePause();
      }
    }
  });

  $('start').addEventListener('click', startGame);
  $('again').addEventListener('click', startGame);
  $('resume').addEventListener('click', togglePause);
  $('pause').addEventListener('click', togglePause);
  $('mute').addEventListener('click', toggleMute);
  root.addEventListener('resize', function () {
    renderer.resize();
  });
  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden && !game.paused && game.mode !== 'title' && game.mode !== 'gameover') togglePause();
  });

  showTitle();
  updateButtons();
  updateHud();
  root.requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
