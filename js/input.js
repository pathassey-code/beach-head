// Touch (floating virtual stick + fire zone), mouse (pointer lock) and keyboard input
import { clamp } from './util.js?v=3';

export class Input {
  constructor(G) {
    this.G = G;
    this.stick = { x: 0, y: 0 };
    this.fire = false; this.firePressed = false; this.alt = false; this.altPressed = false;
    this.aim = { x: 0, y: 0 };
    this.keys = new Set();
    this.touchStick = null;
    this.firePointers = new Set();
    this.mouseFire = false;
    this._fp = false; this._ap = false;
    this.R = 48; this.mouseAlt = false; this.altId = null;
    this.layer = document.getElementById('touch');
    this.base = document.getElementById('stickBase');
    this.knob = document.getElementById('stickKnob');
    this.fireBtn = document.getElementById('fire');
    this.altBtn = document.getElementById('alt');
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) {
        if (e.code === 'Space' || e.code === 'Enter') this._fp = true;
        if (e.code === 'KeyZ' || e.code === 'ShiftLeft') this._ap = true;
      }
      this.keys.add(e.code);
      G.audio.unlock();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) { this.mouseFire = false; this.mouseAlt = false; this.aim.x = this.aim.y = 0; } });
    G.canvas.addEventListener('pointerdown', e => { if (document.pointerLockElement === G.canvas) this.down(e); });
    // iOS: stop page scroll, pinch-zoom, double-tap zoom, long-press menus
    const stop = (e) => e.preventDefault();
    document.addEventListener('touchmove', stop, { passive: false });
    document.addEventListener('gesturestart', stop);
    document.addEventListener('gesturechange', stop);
    document.addEventListener('dblclick', stop);
    document.addEventListener('contextmenu', stop);
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastTouchEnd < 300 && e.cancelable) e.preventDefault(); lastTouchEnd = n; }, { passive: false });
  }
  down(e) {
    const G = this.G;
    if (G.mode !== 'play' || !G.playing) return;
    G.audio.unlock();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) { this.mouseFire = true; this._fp = true; }
      if (e.button === 2) { this.mouseAlt = true; this._ap = true; }
      if (G.wantsPointerLock && !document.pointerLockElement && G.canvas.requestPointerLock) {
        try { const p = G.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) {}
      }
      return;
    }
    e.preventDefault();
    try { this.layer.setPointerCapture(e.pointerId); } catch (_) {}
    this.R = Math.max(34, Math.min(60, window.innerHeight * 0.125));
    const altR = this.altBtn.getBoundingClientRect();
    if (this.altBtn.offsetParent && e.clientX >= altR.left && e.clientX <= altR.right && e.clientY >= altR.top && e.clientY <= altR.bottom) {
      this._ap = true; this.altId = e.pointerId; this.altBtn.classList.add('on'); return;
    }
    if (e.clientX < window.innerWidth * 0.5 && !this.touchStick) {
      this.touchStick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      this.base.style.display = 'block';
      this.base.style.transform = 'translate(' + (e.clientX - 70) + 'px,' + (e.clientY - 70) + 'px)';
      this.knob.style.transform = 'translate(0px,0px)';
    } else if (e.clientX >= window.innerWidth * 0.5) {
      this.firePointers.add(e.pointerId); this._fp = true; this.fireBtn.classList.add('on');
    }
  }
  move(e) {
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement) { this.aim.x += e.movementX; this.aim.y += e.movementY; }
      return;
    }
    const s = this.touchStick;
    if (s && s.id === e.pointerId) {
      s.x = e.clientX; s.y = e.clientY;
      // floating stick: drag the origin along when the thumb runs past the rim
      const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), max = this.R * 1.35;
      if (d > max) { s.ox += (dx / d) * (d - max); s.oy += (dy / d) * (d - max); this.base.style.transform = 'translate(' + (s.ox - 70) + 'px,' + (s.oy - 70) + 'px)'; }
      const klen = Math.max(1, Math.hypot(s.x-s.ox, s.y-s.oy)/this.R);
      const kx = (s.x-s.ox)/klen, ky = (s.y-s.oy)/klen;
      this.knob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
    }
  }
  up(e) {
    if (e.pointerType === 'mouse') { if (e.button === 0) this.mouseFire = false; if (e.button === 2) this.mouseAlt = false; return; }
    if (this.touchStick && this.touchStick.id === e.pointerId) { this.touchStick = null; this.base.style.display = 'none'; }
    if (this.firePointers.delete(e.pointerId) && this.firePointers.size === 0) this.fireBtn.classList.remove('on');
    if (this.altId === e.pointerId) { this.altId = null; this.altBtn.classList.remove('on'); }
  }
  poll() {
    let x = 0, y = 0;
    const s = this.touchStick;
    if (s) {
      x = (s.x - s.ox) / this.R; y = -(s.y - s.oy) / this.R;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      const mag = Math.hypot(x,y); const dead = 0.09;
      if (mag <= dead) x = y = 0; else { const f = (mag-dead)/(1-dead)/mag; x*=f; y*=f; }
    }
    const k = this.keys;
    if (k.has('ArrowLeft') || k.has('KeyA')) x -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) x += 1;
    if (k.has('ArrowUp') || k.has('KeyW')) y += 1;
    if (k.has('ArrowDown') || k.has('KeyS')) y -= 1;
    this.stick.x = clamp(x, -1, 1); this.stick.y = clamp(y, -1, 1);
    this.fire = this._fp || this.firePointers.size > 0 || this.mouseFire || k.has('Space') || k.has('Enter');
    this.firePressed = this._fp; this._fp = false;
    this.alt = this.altId != null || !!this.mouseAlt || k.has('KeyZ') || k.has('ShiftLeft');
    this.altPressed = this._ap; this._ap = false;
  }
  consumeAim() { const a = { x: this.aim.x, y: this.aim.y }; this.aim.x = this.aim.y = 0; return a; }
  reset() { this.keys.clear(); this.firePointers.clear(); this.touchStick = null; this.altId = null; this.mouseFire = this.mouseAlt = false; this.fire = this.alt = this.firePressed = this.altPressed = false; this.stick.x = this.stick.y = this.aim.x = this.aim.y = 0; this.base.style.display = 'none'; this.fireBtn.classList.remove('on'); this.altBtn.classList.remove('on'); this._fp = false; this._ap = false; }
}
