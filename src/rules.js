/*
 * Glimmerdeep: scoring, lives, stage names, difficulty and the high score table.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else Object.assign((root.GD = root.GD || {}), api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const START_LIVES = 3;
  const MAX_LIVES = 6;
  const HIGH_SCORE_SLOTS = 5;

  /** Points for each creature: more when it is on the move than when it waits in the ring. */
  const POINTS = {
    jelly: { ring: 50, moving: 100 },
    angler: { ring: 80, moving: 160 },
    shellback: { ring: 150, moving: 300 },
    puffer: { ring: 100, moving: 200 },
    puffling: { ring: 60, moving: 60 },
    shrimp: { ring: 120, moving: 120 },
  };
  const PEARL_POINTS = 500;
  const GLOW_TIDE_PERFECT_BONUS = 6000;

  /** Extra lives at 20,000, 60,000, then every 60,000 after that. */
  function extraLifeThreshold(index) {
    if (index <= 0) return 20000;
    return 60000 * index;
  }

  const ZONES = [
    'Sunlit Shelf',
    'Kelp Hollow',
    'Twilight Drop',
    'Lantern Reef',
    'Midnight Trench',
    'Brine Falls',
    'Abyssal Gate',
    'Pressure Deep',
    'Hadal Throne',
  ];

  /** Every fourth stage is a Glow Tide bonus stage. */
  function isBonusStage(stage) {
    return stage > 0 && stage % 4 === 0;
  }

  /** How many dive stages (not bonus stages) have been reached, counting this one. */
  function diveNumber(stage) {
    return stage - Math.floor(stage / 4);
  }

  function roman(n) {
    const map = [
      [10, 'X'],
      [9, 'IX'],
      [5, 'V'],
      [4, 'IV'],
      [1, 'I'],
    ];
    let out = '';
    for (const [v, s] of map) {
      while (n >= v) {
        out += s;
        n -= v;
      }
    }
    return out;
  }

  function stageName(stage) {
    if (isBonusStage(stage)) return 'Glow Tide';
    const idx = diveNumber(stage) - 1;
    const cycle = Math.floor(idx / ZONES.length);
    const name = ZONES[idx % ZONES.length];
    return cycle > 0 ? name + ' ' + roman(cycle + 1) : name;
  }

  /** How hard a stage is. Everything grows with the dive number and then levels off. */
  function difficulty(stage) {
    const n = Math.max(1, diveNumber(stage)) - 1;
    return {
      speed: Math.min(1.75, 1 + 0.07 * n),
      diveInterval: Math.max(0.8, 3.0 - 0.2 * n),
      divers: Math.min(3, 1 + Math.floor(n / 3)),
      fireChance: Math.min(0.9, 0.3 + 0.07 * n),
      shotSpeed: Math.min(0.85, 0.42 + 0.03 * n),
      ringFireRate: Math.min(0.09, 0.012 + 0.008 * n),
    };
  }

  function isValidDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  }

  /** Keep only well-formed entries, best first, at most five. */
  function sanitizeHighScores(raw) {
    if (!Array.isArray(raw)) return [];
    const clean = raw
      .filter(
        (e) =>
          e &&
          Number.isInteger(e.score) &&
          e.score > 0 &&
          Number.isInteger(e.stage) &&
          e.stage >= 1 &&
          isValidDate(e.date)
      )
      .map((e) => ({ score: e.score, stage: e.stage, date: e.date }));
    clean.sort((a, b) => b.score - a.score);
    return clean.slice(0, HIGH_SCORE_SLOTS);
  }

  function qualifiesForHighScore(list, score) {
    if (!(score > 0)) return false;
    if (list.length < HIGH_SCORE_SLOTS) return true;
    return score > list[list.length - 1].score;
  }

  /**
   * Add an entry. A new score that ties an old one goes below it.
   * Returns the new list and the 0-based rank, or -1 if it did not make the table.
   */
  function insertHighScore(list, entry) {
    if (!qualifiesForHighScore(list, entry.score)) return { list: list.slice(), rank: -1 };
    const next = list.slice();
    let i = 0;
    while (i < next.length && next[i].score >= entry.score) i++;
    next.splice(i, 0, entry);
    return { list: next.slice(0, HIGH_SCORE_SLOTS), rank: i };
  }

  /** Today's date in the player's own time zone, as yyyy-mm-dd. */
  function localDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  return {
    START_LIVES,
    MAX_LIVES,
    HIGH_SCORE_SLOTS,
    POINTS,
    PEARL_POINTS,
    GLOW_TIDE_PERFECT_BONUS,
    ZONES,
    extraLifeThreshold,
    isBonusStage,
    diveNumber,
    stageName,
    difficulty,
    sanitizeHighScores,
    qualifiesForHighScore,
    insertHighScore,
    localDate,
  };
});
