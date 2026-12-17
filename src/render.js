/*
 * Glimmerdeep: drawing. Everything is painted with canvas paths; there are no image files.
 * Each creature is drawn in its own little frame where +x points out toward the rim.
 */
(function (root) {
  'use strict';

  const GD = root.GD;
  const TAU = Math.PI * 2;

  const COLORS = {
    jelly: '#ff7ac8',
    angler: '#ffc24a',
    shellback: '#3fd1b0',
    puffer: '#ffd84a',
    puffling: '#ff9e3d',
    shrimp: '#8ff9ff',
    pearl: '#ffe9a8',
    player: '#ff8a5c',
  };

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.cx = 0;
    this.cy = 0;
    this.R = 0;
    this.dpr = 1;
    this.snow = [];
    this.particles = [];
    this.popups = [];
    this.shake = 0;
    this.lastDeath = null;
    for (let i = 0; i < 170; i++) this.snow.push(this.newFlake(Math.random() * 1.2));
    this.resize();
  }

  Renderer.prototype.newFlake = function (r) {
    return {
      r: r,
      a: Math.random() * TAU,
      v: 0.05 + Math.random() * 0.12,
      size: 0.6 + Math.random() * 1.6,
      tint: Math.random() < 0.12 ? 1 : 0,
    };
  };

  Renderer.prototype.resize = function () {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, root.devicePixelRatio || 1);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.cx = this.w / 2;
    this.cy = this.h / 2;
    this.R = Math.min(this.w, this.h) * 0.47;
  };

  Renderer.prototype.pos = function (r, a) {
    return { x: this.cx + r * this.R * Math.cos(a), y: this.cy + r * this.R * Math.sin(a) };
  };

  /** Turn game events into bursts, bubbles and floating scores. */
  Renderer.prototype.onEvent = function (e) {
    switch (e.type) {
      case 'kill': {
        const p = this.pos(e.r, e.a);
        const scale = GD.depthScale(e.r);
        this.burst(p.x, p.y, COLORS[e.enemy] || '#fff', 14, scale);
        if (e.points >= 100) this.popups.push({ x: p.x, y: p.y, text: String(e.points), life: 0.9 });
        break;
      }
      case 'powerup': {
        const p = this.pos(e.r, e.a);
        this.burst(p.x, p.y, COLORS.pearl, 26, 0.6);
        this.popups.push({ x: p.x, y: p.y, text: 'Twin beams', life: 1.4 });
        break;
      }
      case 'clank': {
        const p = this.pos(e.r, e.a);
        this.burst(p.x, p.y, '#ffffff', 5, GD.depthScale(e.r) * 0.6);
        break;
      }
      case 'playerHit': {
        const p = this.pos(GD.PLAYER_R, e.angle);
        this.burst(p.x, p.y, COLORS.player, 40, 1.3);
        this.burst(p.x, p.y, '#bffcff', 20, 1);
        this.shake = 0.5;
        break;
      }
      default:
        break;
    }
  };

  Renderer.prototype.burst = function (x, y, color, n, scale) {
    const u = this.R / 300;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = (30 + Math.random() * 140) * u * scale;
      const bubble = Math.random() < 0.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (bubble ? 20 * u : 0),
        life: 0.5 + Math.random() * 0.6,
        max: 1.1,
        size: (bubble ? 2 + Math.random() * 4 : 1 + Math.random() * 2) * u * Math.max(0.5, scale),
        color: bubble ? '#cfffff' : color,
        bubble,
      });
    }
  };

  Renderer.prototype.draw = function (game, dt) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const time = game.time + (game.mode === 'title' || game.mode === 'gameover' ? performance.now() / 1000 : 0);
    const moving = !game.paused;

    let sx = 0;
    let sy = 0;
    if (this.shake > 0 && moving) {
      this.shake = Math.max(0, this.shake - dt);
      const k = this.shake * this.R * 0.03;
      sx = (Math.random() - 0.5) * k;
      sy = (Math.random() - 0.5) * k;
    }

    this.drawWater(time);
    ctx.save();
    ctx.translate(sx, sy);
    this.drawSnow(moving ? dt : 0);
    this.drawRift(time);
    this.drawTrack(time);

    if (game.pearl) this.drawPearl(game.pearl, time);
    const sorted = game.enemies.slice().sort((a, b) => a.r - b.r);
    for (const e of sorted) this.drawCreature(e, time);
    for (const s of game.shots) this.drawShot(s, game.player.twin);
    for (const s of game.enemyShots) this.drawInk(s, time);

    if (game.mode === 'title' || game.mode === 'gameover') {
      this.drawGlim((time * 0.5) % TAU + Math.PI / 2, false, 1, time);
    } else if (game.player.alive) {
      const blink = game.player.invuln > 0 && Math.floor(game.player.invuln * 10) % 2 === 0;
      this.drawGlim(game.player.angle, game.player.twin, blink ? 0.35 : 1, time);
    }

    this.drawParticles(moving ? dt : 0);
    ctx.restore();
  };

  Renderer.prototype.drawWater = function (time) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, Math.max(this.w, this.h) * 0.75);
    g.addColorStop(0, '#02070f');
    g.addColorStop(0.18, '#04182a');
    g.addColorStop(0.55, '#073450');
    g.addColorStop(1, '#0b4d63');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    // Faint light shafts from above, swaying slowly.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = this.w * (0.15 + i * 0.24) + Math.sin(time * 0.3 + i * 1.7) * this.w * 0.05;
      const grad = ctx.createLinearGradient(x, 0, x, this.h * 0.7);
      grad.addColorStop(0, 'rgba(120,220,230,0.06)');
      grad.addColorStop(1, 'rgba(120,220,230,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - this.w * 0.02, 0);
      ctx.lineTo(x + this.w * 0.03, 0);
      ctx.lineTo(x + this.w * 0.12, this.h * 0.7);
      ctx.lineTo(x - this.w * 0.06, this.h * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  /** Marine snow drifts out from the deep, which makes it feel like sinking toward the Rift. */
  Renderer.prototype.drawSnow = function (dt) {
    const ctx = this.ctx;
    for (let i = 0; i < this.snow.length; i++) {
      const f = this.snow[i];
      f.r += f.v * (0.25 + f.r) * dt;
      f.a += 0.03 * dt;
      if (f.r > 1.3) this.snow[i] = this.newFlake(Math.random() * 0.08);
      const p = this.pos(f.r, f.a);
      const alpha = Math.min(1, f.r * 1.6) * 0.55;
      ctx.fillStyle = f.tint ? 'rgba(150,255,220,' + alpha + ')' : 'rgba(200,235,245,' + alpha + ')';
      const s = f.size * (0.3 + f.r) * (this.R / 320);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
  };

  Renderer.prototype.drawRift = function (time) {
    const ctx = this.ctx;
    const R = this.R;
    ctx.save();
    ctx.translate(this.cx, this.cy);
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.2);
    core.addColorStop(0, 'rgba(120,60,200,0.35)');
    core.addColorStop(0.4, 'rgba(20,10,50,0.5)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.2, 0, TAU);
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.006);
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      for (let j = 0; j <= 30; j++) {
        const r = 0.015 + j * 0.009;
        const a = (k * TAU) / 5 - time * 0.5 + r * 9;
        const x = Math.cos(a) * r * R;
        const y = Math.sin(a) * r * R;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(110,200,230,0.10)';
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawTrack = function (time) {
    const ctx = this.ctx;
    const r = GD.PLAYER_R * this.R;
    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.strokeStyle = 'rgba(140,230,235,0.13)';
    ctx.lineWidth = Math.max(1, this.R * 0.004);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,240,240,0.22)';
    for (let i = 0; i < 48; i++) {
      const a = (i * TAU) / 48 + time * 0.02;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(0.8, this.R * 0.0035), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  /** Glim, the player's lantern fish. Its lantern always points at the Rift. */
  Renderer.prototype.drawGlim = function (angle, twin, alpha, time) {
    const ctx = this.ctx;
    const p = this.pos(GD.PLAYER_R, angle);
    const s = this.R * 0.05;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(angle + Math.PI); // +x now points inward
    ctx.scale(s, s);

    // Glow from the lantern.
    const bulbs = twin ? [-0.55, 0.55] : [0];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const by of bulbs) {
      const glow = ctx.createRadialGradient(1.55, by, 0, 1.55, by, 1.6);
      glow.addColorStop(0, 'rgba(190,255,245,0.7)');
      glow.addColorStop(1, 'rgba(190,255,245,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(1.55, by, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Tail fin, waving.
    const wag = Math.sin(time * 9) * 0.18;
    ctx.fillStyle = '#d8573a';
    ctx.beginPath();
    ctx.moveTo(-0.7, 0);
    ctx.lineTo(-1.45, -0.6 + wag);
    ctx.quadraticCurveTo(-1.2, 0, -1.45, 0.6 + wag);
    ctx.closePath();
    ctx.fill();

    // Body.
    const body = ctx.createLinearGradient(0, -0.6, 0, 0.6);
    body.addColorStop(0, '#ffb07a');
    body.addColorStop(0.55, COLORS.player);
    body.addColorStop(1, '#c9452f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.95, 0.58, 0, 0, TAU);
    ctx.fill();

    // Side fins.
    ctx.fillStyle = '#e46a45';
    ctx.beginPath();
    ctx.moveTo(-0.1, -0.5);
    ctx.lineTo(-0.55, -0.95);
    ctx.lineTo(0.2, -0.52);
    ctx.closePath();
    ctx.moveTo(-0.1, 0.5);
    ctx.lineTo(-0.55, 0.95);
    ctx.lineTo(0.2, 0.52);
    ctx.closePath();
    ctx.fill();

    // Glowing dots along the side.
    ctx.fillStyle = 'rgba(200,255,250,0.9)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-0.45 + i * 0.3, 0.3, 0.06, 0, TAU);
      ctx.fill();
    }

    // Eyes.
    for (const ey of [-0.24, 0.24]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0.48, ey, 0.17, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#10223a';
      ctx.beginPath();
      ctx.arc(0.53, ey, 0.09, 0, TAU);
      ctx.fill();
    }

    // Lantern stalks and bulbs.
    ctx.strokeStyle = '#ffcf9e';
    ctx.lineWidth = 0.09;
    for (const by of bulbs) {
      ctx.beginPath();
      ctx.moveTo(0.35, by * 0.3 - 0.4);
      ctx.quadraticCurveTo(1.0, by - 0.9, 1.55, by);
      ctx.stroke();
      ctx.fillStyle = '#eafffb';
      ctx.beginPath();
      ctx.arc(1.55, by, 0.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawCreature = function (e, time) {
    const ctx = this.ctx;
    const p = this.pos(e.r, e.a);
    const s = GD.SIZE[e.type] * GD.depthScale(e.r) * this.R;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(e.a);
    ctx.scale(s, s);
    const flash = e.flash > 0;
    const t = time + e.id * 0.37;
    switch (e.type) {
      case 'jelly':
        drawJelly(ctx, t, flash);
        break;
      case 'angler':
        drawAngler(ctx, t, flash);
        break;
      case 'shellback':
        drawShellback(ctx, t, flash, e.hp);
        break;
      case 'puffer':
        drawPuffer(ctx, t, flash, COLORS.puffer, 1);
        break;
      case 'puffling':
        drawPuffer(ctx, t, flash, COLORS.puffling, 0.85);
        break;
      case 'shrimp':
        drawShrimp(ctx, t);
        break;
      default:
        break;
    }
    ctx.restore();
  };

  function drawJelly(ctx, t, flash) {
    const pulse = 1 + Math.sin(t * 6) * 0.08;
    ctx.strokeStyle = 'rgba(255,170,220,0.75)';
    ctx.lineWidth = 0.09;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.1, i * 0.22);
      for (let k = 1; k <= 6; k++) {
        const x = -0.1 - k * 0.22;
        const y = i * 0.22 + Math.sin(t * 5 + k * 0.9 + i) * 0.12;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = flash ? '#ffffff' : 'rgba(255,122,200,0.88)';
    ctx.beginPath();
    ctx.moveTo(0, -0.75 * pulse);
    ctx.bezierCurveTo(1.15, -0.85 * pulse, 1.15, 0.85 * pulse, 0, 0.75 * pulse);
    ctx.quadraticCurveTo(-0.15, 0, 0, -0.75 * pulse);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,245,0.7)';
    ctx.beginPath();
    ctx.ellipse(0.45, -0.2, 0.18, 0.3, 0, 0, TAU);
    ctx.fill();
  }

  function drawAngler(ctx, t, flash) {
    // Lure, out in front, glowing.
    const lx = 1.35;
    const ly = -0.55 + Math.sin(t * 3) * 0.1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 0.6);
    g.addColorStop(0, 'rgba(255,200,80,0.8)');
    g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, 0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#8a6a9a';
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(0.2, -0.7);
    ctx.quadraticCurveTo(0.9, -1.2, lx, ly);
    ctx.stroke();
    ctx.fillStyle = COLORS.angler;
    ctx.beginPath();
    ctx.arc(lx, ly, 0.16, 0, TAU);
    ctx.fill();
    // Body.
    ctx.fillStyle = flash ? '#ffffff' : '#5b3b70';
    ctx.beginPath();
    ctx.arc(0, 0, 0.85, 0.35, TAU - 0.35);
    ctx.lineTo(0.3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b2450';
    ctx.beginPath();
    ctx.moveTo(-0.75, 0);
    ctx.lineTo(-1.3, -0.5);
    ctx.lineTo(-1.3, 0.5);
    ctx.closePath();
    ctx.fill();
    // Teeth.
    ctx.fillStyle = '#f4f0ff';
    for (let i = 0; i < 4; i++) {
      const a = 0.38 + i * 0.12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.8, Math.sin(a) * 0.8);
      ctx.lineTo(Math.cos(a) * 0.55, Math.sin(a) * 0.55 - 0.05);
      ctx.lineTo(Math.cos(a + 0.06) * 0.8, Math.sin(a + 0.06) * 0.8);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(Math.cos(-a) * 0.8, Math.sin(-a) * 0.8);
      ctx.lineTo(Math.cos(-a) * 0.55, Math.sin(-a) * 0.55 + 0.05);
      ctx.lineTo(Math.cos(-a - 0.06) * 0.8, Math.sin(-a - 0.06) * 0.8);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(0.2, -0.42, 0.14, 0, TAU);
    ctx.fill();
  }

  function drawShellback(ctx, t, flash, hp) {
    ctx.strokeStyle = '#1e7a69';
    ctx.lineWidth = 0.12;
    for (let i = 0; i < 3; i++) {
      const y = -0.45 + i * 0.45;
      const k = Math.sin(t * 8 + i) * 0.15;
      ctx.beginPath();
      ctx.moveTo(-0.2, y);
      ctx.lineTo(-0.95, y * 1.5 + k);
      ctx.stroke();
    }
    ctx.fillStyle = flash ? '#ffffff' : COLORS.shellback;
    ctx.beginPath();
    ctx.ellipse(0.1, 0, 0.85, 1.0, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,60,55,0.55)';
    ctx.lineWidth = 0.08;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0.1 - i * 0.22, 0, 0.85 - i * 0.05, 1.0 - i * 0.12, 0, -1.2, 1.2);
      ctx.stroke();
    }
    if (hp < 2) {
      ctx.strokeStyle = '#eafff9';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.moveTo(0.7, -0.3);
      ctx.lineTo(0.35, -0.05);
      ctx.lineTo(0.5, 0.2);
      ctx.lineTo(0.15, 0.45);
      ctx.stroke();
    }
    ctx.fillStyle = '#10223a';
    for (const ey of [-0.3, 0.3]) {
      ctx.beginPath();
      ctx.arc(0.82, ey, 0.1, 0, TAU);
      ctx.fill();
    }
  }

  function drawPuffer(ctx, t, flash, color, k) {
    const puff = 0.85 + Math.sin(t * 4) * 0.06;
    ctx.strokeStyle = '#c49a1e';
    ctx.lineWidth = 0.08;
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * puff * 0.9, Math.sin(a) * puff * 0.9);
      ctx.lineTo(Math.cos(a) * puff * 1.25, Math.sin(a) * puff * 1.25);
      ctx.stroke();
    }
    ctx.fillStyle = flash ? '#ffffff' : color;
    ctx.beginPath();
    ctx.arc(0, 0, puff * k, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(-0.1, -0.25, 0.4 * k, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#10223a';
    for (const ey of [-0.3, 0.3]) {
      ctx.beginPath();
      ctx.arc(0.5, ey, 0.12, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#7a4a10';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.arc(0.62, 0, 0.12, -1, 1);
    ctx.stroke();
  }

  function drawShrimp(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.4);
    g.addColorStop(0, 'rgba(140,250,255,0.55)');
    g.addColorStop(1, 'rgba(140,250,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1.4, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = COLORS.shrimp;
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.4;
      const x = Math.cos(a) * 0.6 - 0.1;
      const y = Math.sin(a) * 0.6;
      ctx.beginPath();
      ctx.arc(x, y, 0.28 - i * 0.03, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(200,255,255,0.8)';
    ctx.lineWidth = 0.05;
    const wave = Math.sin(t * 7) * 0.2;
    ctx.beginPath();
    ctx.moveTo(0.4, -0.5);
    ctx.quadraticCurveTo(1.2, -0.9 + wave, 1.5, -0.4);
    ctx.moveTo(0.4, -0.45);
    ctx.quadraticCurveTo(1.1, -0.2 - wave, 1.45, 0.1);
    ctx.stroke();
  }

  Renderer.prototype.drawPearl = function (pearl, time) {
    const ctx = this.ctx;
    const p = this.pos(pearl.r, pearl.a);
    const s = 0.05 * GD.depthScale(pearl.r) * this.R;
    const open = 0.35 + Math.sin(time * 3) * 0.15;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(pearl.a);
    ctx.scale(s, s);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0.2, 0, 0, 0.2, 0, 1.8);
    g.addColorStop(0, 'rgba(255,230,150,0.7)');
    g.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0.2, 0, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    const shell = pearl.flash > 0 ? '#ffffff' : '#b9a7d6';
    ctx.fillStyle = shell;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * open);
      ctx.beginPath();
      ctx.moveTo(-0.6, 0);
      ctx.quadraticCurveTo(0.3, side * 1.2, 1.1, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = COLORS.pearl;
    ctx.beginPath();
    ctx.arc(0.25, 0, 0.38, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.arc(0.15, -0.12, 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawShot = function (s, twin) {
    const ctx = this.ctx;
    const p = this.pos(s.r, s.a);
    const k = GD.depthScale(s.r) * this.R;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(s.a);
    ctx.globalCompositeOperation = 'lighter';
    const len = 0.045 * k;
    const wid = 0.011 * k;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len);
    g.addColorStop(0, twin ? 'rgba(255,240,180,0.95)' : 'rgba(200,255,250,0.95)');
    g.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, wid * 1.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.4, wid * 0.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawInk = function (s, time) {
    const ctx = this.ctx;
    const p = this.pos(s.r, s.a);
    const rad = 0.016 * GD.depthScale(s.r) * this.R;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 2.2);
    g.addColorStop(0, 'rgba(255,90,150,0.95)');
    g.addColorStop(0.45, 'rgba(170,30,110,0.7)');
    g.addColorStop(1, 'rgba(90,0,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad * 2.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2a0420';
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad * (0.45 + 0.1 * Math.sin(time * 20)), 0, TAU);
    ctx.fill();
  };

  Renderer.prototype.drawParticles = function (dt) {
    const ctx = this.ctx;
    const keep = [];
    for (const q of this.particles) {
      q.life -= dt;
      if (q.life <= 0) continue;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 1 - 1.8 * dt;
      q.vy *= 1 - 1.8 * dt;
      const a = Math.min(1, q.life / 0.4);
      if (q.bubble) {
        ctx.strokeStyle = 'rgba(210,255,255,' + a * 0.8 + ')';
        ctx.lineWidth = Math.max(0.8, q.size * 0.25);
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size, 0, TAU);
        ctx.stroke();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      keep.push(q);
    }
    this.particles = keep;

    const font = Math.max(12, this.R * 0.045);
    ctx.font = '600 ' + font + 'px Fredoka, "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pops = [];
    for (const p of this.popups) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.y -= 26 * dt;
      ctx.fillStyle = 'rgba(255,240,200,' + Math.min(1, p.life * 2) + ')';
      ctx.fillText(p.text, p.x, p.y);
      pops.push(p);
    }
    this.popups = pops;
  };

  Renderer.prototype.reset = function () {
    this.particles = [];
    this.popups = [];
    this.shake = 0;
  };

  root.GD.Renderer = Renderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
