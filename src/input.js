/*
 * Glimmerdeep: keyboard, mouse and touch, turned into "where to swim" and "fire".
 * Keys work like a joystick: hold a direction and Glim swims round the rim to that side.
 */
(function (root) {
  'use strict';

  const LEFT = ['ArrowLeft', 'KeyA'];
  const RIGHT = ['ArrowRight', 'KeyD'];
  const UP = ['ArrowUp', 'KeyW'];
  const DOWN = ['ArrowDown', 'KeyS'];
  const FIRE = ['Space', 'KeyZ', 'KeyX', 'KeyJ'];
  const CAPTURED = LEFT.concat(RIGHT, UP, DOWN, FIRE);

  function Input(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseAim = null;
    this.mouseFire = false;
    this.touchId = null;
    this.touchAim = null;
    const self = this;

    root.addEventListener('keydown', function (e) {
      if (CAPTURED.indexOf(e.code) >= 0) e.preventDefault();
      self.keys.add(e.code);
      if (LEFT.concat(RIGHT, UP, DOWN).indexOf(e.code) >= 0) self.mouseAim = null;
    });
    root.addEventListener('keyup', function (e) {
      self.keys.delete(e.code);
    });
    root.addEventListener('blur', function () {
      self.keys.clear();
      self.mouseFire = false;
      self.touchId = null;
      self.touchAim = null;
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) self.mouseFire = true;
        self.mouseAim = self.aimAt(e);
      } else if (self.touchId === null) {
        self.touchId = e.pointerId;
        self.touchAim = self.aimAt(e);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {
          /* not supported */
        }
      }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse') self.mouseAim = self.aimAt(e);
      else if (e.pointerId === self.touchId) self.touchAim = self.aimAt(e);
    });
    const end = function (e) {
      if (e.pointerType === 'mouse') self.mouseFire = false;
      if (e.pointerId === self.touchId) {
        self.touchId = null;
        self.touchAim = null;
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    root.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'mouse') self.mouseFire = false;
    });
    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });
  }

  /** Angle from the middle of the playfield to the pointer, or null if it is right in the middle. */
  Input.prototype.aimAt = function (e) {
    const rect = this.canvas.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 6) return null;
    return Math.atan2(dy, dx);
  };

  Input.prototype.any = function (codes) {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  };

  Input.prototype.read = function () {
    const dx = (this.any(RIGHT) ? 1 : 0) - (this.any(LEFT) ? 1 : 0);
    const dy = (this.any(DOWN) ? 1 : 0) - (this.any(UP) ? 1 : 0);
    let targetAngle = null;
    if (dx || dy) targetAngle = Math.atan2(dy, dx);
    else if (this.touchAim !== null) targetAngle = this.touchAim;
    else if (this.mouseAim !== null) targetAngle = this.mouseAim;
    const fire = this.any(FIRE) || this.mouseFire || this.touchId !== null;
    return { targetAngle, fire };
  };

  root.GD = root.GD || {};
  root.GD.Input = Input;
})(typeof globalThis !== 'undefined' ? globalThis : this);
