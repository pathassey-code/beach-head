// STAGE 2: anti-aircraft gun. First-person twin 40mm against waves of dive bombers, level bombers and strafers.
import * as THREE from 'three';
import { makeShip, makePlane, makeAAGun, makeBomb } from '../models.js?v=1.1.0';
import { bob, segDist, shipHit } from './common.js?v=1.1.0';
import { rand, pick, clamp, expo, damp } from '../util.js?v=1.1.0';
import { settings } from '../settings.js?v=1.1.0';

const V_SHELL = 720, G_ACC = 9.8, FUSE_T = 3.0;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class AAStage {
  static title = 'AIR RAID';
  static short = 'AIR RAID';
  static brief = 'Enemy aircraft are diving on the fleet. Man the twin 40mm and knock them out of the sky before their bombs find your ships. Lead your targets — shells take time to reach them and burst close to aircraft.';
  static touch = 'Left thumb: swing the gun · Right thumb: hold to fire · Gold diamonds show where to aim';
  static keys = 'Mouse (click to lock) or WASD/arrows to aim · Hold click or Space to fire';
  static pointerLock = true;
  constructor(G) { this.G = G; }
  enter() {
    const G = this.G, lvl = G.state.level;
    G.env.apply('aa');
    this.root = new THREE.Group(); G.scene.add(this.root);
    G.camera.near = 0.08; G.setFov(62);
    this.camPos = new THREE.Vector3(0, 13, 0);
    // own ship (gun platform)
    this.own = makeShip('cruiserNoFwd'); this.own.position.set(0, 0, -58); this.root.add(this.own);
    // the rest of the fleet at anchor
    const spots = [[-240, 160, 'destroyer', 0.3], [280, 90, 'transport', -0.2], [-420, -180, 'transport', 0.1], [470, -240, 'destroyer', 0.5], [-130, 470, 'destroyer', -0.4], [160, 640, 'transport', 0.2], [-560, 320, 'transport', 0.6], [600, 380, 'destroyer', -0.1]];
    const n = Math.min(spots.length, Math.max(0, G.state.fleet - 1));
    this.fleet = [];
    for (let i = 0; i < n; i++) {
      const [x, z, t, h] = spots[i]; const s = makeShip(t); s.position.set(x, 0, z); s.rotation.y = h; s.userData.phase = i * 1.3; s.userData.alive = true; s.userData.sink = 0;
      this.root.add(s); this.fleet.push(s);
    }
    this.gun = makeAAGun(); G.camera.add(this.gun);
    this.barrelIdx = 0; this.cool = 0; this.recoil = [0, 0];
    this.yaw = 0; this.pitch = 0.22;
    this.planes = []; this.shells = []; this.bombs = []; this.bullets = [];
    this.total = 14 + lvl * 4; this.toSpawn = this.total; this.spawnT = 2.5; this.kills = 0; this.escaped = 0; this.doneT = -1;
    this.lvl = lvl;
    G.env.follow(new THREE.Vector3(0, 0, -10), 90);
    this.updateCamera(0);
    this.hudInfo();
    G.hud.setBar(null);
  }
  start() { this.G.audio.engine('planes', 58, 'sawtooth', 380); this.G.hud.showBanner('AIRCRAFT INBOUND', 'DEFEND THE FLEET', 2); this.G.audio.alarm(); }
  exit() { this.G.camera.remove(this.gun); this.G.scene.remove(this.root); }
  hudInfo() { this.G.hud.setInfo('AIRCRAFT ' + (this.toSpawn + this.planes.length) + ' · KILLS ' + this.kills); }
  forward(out) { const cp = Math.cos(this.pitch); return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp); }
  updateCamera(dt) {
    const cam = this.G.camera;
    cam.position.copy(this.camPos);
    cam.position.y += Math.sin(this.G.time * 0.7) * 0.25;
    cam.up.set(0, 1, 0);
    cam.lookAt(_v.copy(cam.position).add(this.forward(_w)));
    cam.rotateZ(Math.sin(this.G.time * 0.55) * 0.012);
  }
  spawnGroup() {
    const lvl = this.lvl;
    const type = pick(['dive', 'dive', 'bomber', 'strafe', lvl > 0 ? 'strafe' : 'bomber']);
    const count = Math.min(this.toSpawn, type === 'bomber' ? 3 : type === 'dive' ? pick([1, 2, 2]) : pick([1, 1, 2]));
    const ang = rand(-0.9, 0.9), dist = 2500;
    const alt = type === 'strafe' ? rand(45, 70) : type === 'dive' ? rand(550, 800) : rand(380, 520);
    let target;
    const live = this.fleet.filter((s) => s.userData.alive);
    if (type === 'strafe' || !live.length || Math.random() < 0.35) target = { own: true, pos: new THREE.Vector3(0, 0, -40) };
    else { const s = pick(live); target = { ship: s, pos: s.position.clone() }; }
    for (let i = 0; i < count; i++) {
      const mesh = makePlane(); mesh.scale.setScalar(1.6); this.root.add(mesh);
      const side = new THREE.Vector3(Math.cos(ang), 0, -Math.sin(ang));
      const pos = new THREE.Vector3(Math.sin(ang) * dist, alt + i * 8, Math.cos(ang) * dist).addScaledVector(side, (i - (count - 1) / 2) * 45).add(new THREE.Vector3(0, 0, i * 30));
      const tgt = target.pos.clone().add(new THREE.Vector3(rand(-14, 14), 0, rand(-30, 30)));
      const dir = new THREE.Vector3().subVectors(tgt, pos).setY(0).normalize();
      const speed = (type === 'bomber' ? 82 : type === 'dive' ? 95 : 110) * (1 + lvl * 0.08);
      this.planes.push({ mesh, pos, dir, speed, type, state: 'inbound', target, tgt, alt: pos.y, t: 0, roll: 0, falling: false, fireT: 0, prop: mesh.getObjectByName('prop'), bombMesh: mesh.getObjectByName('bomb') });
      this.toSpawn--;
    }
  }
  steer(p, desired, rate, dt) {
    _d.copy(desired).normalize();
    const ang = p.dir.angleTo(_d);
    if (ang > 1e-4) p.dir.lerp(_d, Math.min(1, (rate * dt) / ang)).normalize();
  }
  dropBomb(p) {
    if (!p.bombMesh.visible) return;
    p.bombMesh.visible = false;
    const m = makeBomb(); this.root.add(m);
    this.bombs.push({ mesh: m, pos: p.pos.clone().add(new THREE.Vector3(0, -1.2, 0)), vel: p.dir.clone().multiplyScalar(p.speed), target: p.target, whistled: false });
  }
  updatePlane(p, dt) {
    const G = this.G;
    p.t += dt;
    const prev = _c.copy(p.dir);
    if (p.falling) {
      p.dir.y -= dt * 0.35; p.dir.normalize();
      p.roll += dt * p.spin;
      p.pos.addScaledVector(p.dir, p.speed * dt);
      _v.copy(p.dir).multiplyScalar(-4).add(p.pos); G.fx.trail(_v, 1.4);
      if (Math.random() < 0.5) G.fx.fire(_v, 0.6);
      if (p.pos.y <= 1) {
        G.fx.splash(p.pos, 2.6); G.fx.explosion(p.pos, 1.4, { debris: false });
        const d = p.pos.distanceTo(this.camPos); G.audio.splash(Math.min(1, 900 / d)); G.audio.explosion(Math.min(1, 500 / d));
        return false;
      }
    } else {
      const toT = _w.subVectors(p.tgt, p.pos); const hd = Math.hypot(toT.x, toT.z);
      if (p.type === 'bomber') {
        if (p.state === 'inbound') {
          _d.set(toT.x, 0, toT.z); this.steer(p, _d, 0.35, dt);
          const tf = Math.sqrt((2 * p.pos.y) / G_ACC);
          if (hd < p.speed * tf + 10) { this.dropBomb(p); p.state = 'egress'; p.t = 0; }
        }
      } else if (p.type === 'dive') {
        if (p.state === 'inbound') {
          _d.set(toT.x, 0, toT.z); this.steer(p, _d, 0.45, dt);
          if (hd < p.pos.y * 1.05) { p.state = 'dive'; G.audio.whistle(2.2, 0.08); }
        } else if (p.state === 'dive') {
          this.steer(p, toT, 1.1, dt);
          if (p.pos.y < 260) { this.dropBomb(p); p.state = 'egress'; p.t = 0; }
        }
      } else if (p.type === 'strafe') {
        if (p.state === 'inbound') {
          _d.set(toT.x, (p.alt - p.pos.y) * 0.02, toT.z); this.steer(p, _d, 0.5, dt);
          const dc = p.pos.distanceTo(this.camPos);
          if (dc < 1100 && dc > 160) {
            p.fireT -= dt;
            if (p.fireT <= 0) { p.fireT = 0.07; this.enemyBurst(p); }
          }
          const tf = Math.sqrt((2 * p.pos.y) / G_ACC);
          if (hd < p.speed * tf + 5) { this.dropBomb(p); p.state = 'egress'; p.t = 0; }
        }
      }
      if (p.state === 'egress') {
        _d.set(p.dir.x, 0.55, p.dir.z); this.steer(p, _d, 0.7, dt);
        if (p.t > 22 || p.pos.length() > 3600) { this.escaped++; return false; }
      }
      p.pos.addScaledVector(p.dir, p.speed * dt);
      const yawRate = (prev.x * p.dir.z - prev.z * p.dir.x) / Math.max(dt, 1e-4);
      p.roll = damp(p.roll, clamp(yawRate * 2.2, -1.2, 1.2), 3, dt);
    }
    p.mesh.position.copy(p.pos);
    p.mesh.lookAt(_v.copy(p.pos).add(p.dir));
    p.mesh.rotateZ(p.roll);
    p.prop.rotation.z += dt * 70;
    return true;
  }
  enemyBurst(p) {
    const G = this.G;
    for (const sx of [-2.6, 2.6]) {
      const from = new THREE.Vector3(sx, -0.3, 1.5).applyQuaternion(p.mesh.quaternion).add(p.pos);
      const aim = this.camPos.clone().add(new THREE.Vector3(rand(-9, 9), rand(-6, 6), rand(-9, 9)));
      const vel = aim.sub(from).normalize().multiplyScalar(650).addScaledVector(p.dir, p.speed);
      this.bullets.push({ pos: from, prev: from.clone(), vel, t: 0 });
    }
    if (Math.random() < 0.3) G.audio._noise && G.audio.ok && G.audio._noise({ dur: 0.06, gain: 0.08, f0: 2400, f1: 900, filter: 'bandpass', q: 1 });
  }
  hitPlane(p, at) {
    const G = this.G;
    const pts = p.type === 'strafe' ? 250 : p.type === 'dive' ? 200 : 150;
    G.addScore(pts, p.pos);
    this.kills++;
    const d = p.pos.distanceTo(this.camPos);
    if (Math.random() < 0.45) {
      G.fx.explosion(p.pos, 1.5); G.fx.debrisBurst(p.pos, 10, 1);
      G.audio.explosion(Math.min(1, 700 / d));
      p.dead = true;
    } else {
      p.falling = true; p.spin = rand(-3, 3) || 2; G.fx.explosion(at, 0.7, { debris: true });
      G.audio.explosion(Math.min(0.8, 500 / d));
      if (p.bombMesh.visible && Math.random() < 0.5) this.dropBomb(p);
    }
  }
  fire() {
    const G = this.G;
    const b = this.gun.userData.barrels[this.barrelIdx];
    const muzzle = b.getObjectByName('muzzle');
    const from = muzzle.getWorldPosition(new THREE.Vector3());
    const dir = this.forward(new THREE.Vector3());
    dir.x += rand(-0.004, 0.004); dir.y += rand(-0.004, 0.004); dir.z += rand(-0.004, 0.004); dir.normalize();
    // converge on the sight line ~600m out
    const conv = this.camPos.clone().addScaledVector(dir, 600);
    const vdir = conv.sub(from).normalize();
    this.shells.push({ pos: from.clone(), prev: from.clone(), vel: vdir.multiplyScalar(V_SHELL), t: 0 });
    G.fx.muzzle(from, vdir, 0.55);
    this.recoil[this.barrelIdx] = 1;
    this.barrelIdx ^= 1;
    G.audio.gun(this.barrelIdx ? 0.2 : -0.2);
    G.shake(0.12);
  }
  sinkFleetShip(s, at) {
    const G = this.G;
    s.userData.alive = false; s.userData.sink = 0.001;
    G.fx.explosion(at.setY(4), 3); G.fx.debrisBurst(at, 14, 2);
    G.audio.explosion(1);
    G.loseShip('SHIP SUNK');
  }
  update(dt) {
    const G = this.G, inp = G.input;
    // aim
    const ex = expo(inp.stick.x, 1.6), ey = expo(inp.stick.y, 1.6);
    // +yaw swings the aim toward +x, which is screen-LEFT when looking down +z, so stick/mouse right must lower yaw
    const inv = settings.invertY ? -1 : 1;
    this.yaw -= ex * 1.5 * dt; this.pitch += ey * 1.1 * dt * inv;
    const a = inp.consumeAim(); this.yaw -= a.x * 0.0022; this.pitch -= a.y * 0.0022 * inv;
    if (G.params.has('auto') && G.playing) this.autopilot(dt);
    this.yaw = clamp(this.yaw, -1.5, 1.5); this.pitch = clamp(this.pitch, -0.02, 1.35);
    this.updateCamera(dt);
    // gun recoil
    this.gun.userData.barrels.forEach((b, i) => { this.recoil[i] = Math.max(0, this.recoil[i] - dt * 7); b.position.z = b.userData.rest + this.recoil[i] * 0.22; });
    this.gun.position.set(0, -this.recoil[0] * 0.006 - this.recoil[1] * 0.006, 0);
    this.cool -= dt;
    if (G.playing && (inp.fire || this.autoFire) && this.cool <= 0) { this.fire(); this.cool = 0.15; }
    // spawn
    if (G.playing && this.toSpawn > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.planes.length < 4 + this.lvl) { this.spawnGroup(); this.spawnT = rand(3.2, 5.5) - this.lvl * 0.4; }
    }
    // planes
    let near = 1e9;
    this.planes = this.planes.filter((p) => {
      if (p.dead) { this.root.remove(p.mesh); return false; }
      const keep = this.updatePlane(p, dt);
      if (!keep) { this.root.remove(p.mesh); return false; }
      near = Math.min(near, p.pos.distanceTo(this.camPos));
      return true;
    });
    G.audio.engineSet('planes', this.planes.length ? clamp(500 / near, 0.05, 1) : 0, 1 + clamp(300 / near, 0, 0.6));
    // player shells
    this.shells = this.shells.filter((s) => {
      s.prev.copy(s.pos); s.vel.y -= G_ACC * dt; s.pos.addScaledVector(s.vel, dt); s.t += dt;
      for (const p of this.planes) {
        if (p.falling || p.dead) continue;
        const d = segDist(s.prev, s.pos, p.pos, _c);
        if (d < 15) { G.fx.flak(_c); this.hitPlane(p, _c.clone()); return false; }
      }
      if (s.t > FUSE_T) {
        G.fx.flak(s.pos);
        for (const p of this.planes) if (!p.falling && !p.dead && p.pos.distanceTo(s.pos) < 22) { this.hitPlane(p, s.pos.clone()); break; }
        G.audio.flak(Math.min(0.5, 900 / s.pos.distanceTo(this.camPos)));
        return false;
      }
      if (s.pos.y < 0) { G.fx.splash(s.pos, 0.4); return false; }
      _d.copy(s.vel).normalize();
      if (s.t > 0.05) G.fx.tracer(s.pos, _d, Math.min(14, 4 + s.t * 30), 'yellow', 1 + s.t * 1.5);
      return true;
    });
    // enemy bullets
    this.bullets = this.bullets.filter((b) => {
      b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); b.t += dt;
      const d = segDist(b.prev, b.pos, this.camPos);
      if (d < 4 && b.t > 0.05) { G.shake(0.08); if (Math.random() < 0.3) G.audio.clang(); return false; }
      if (b.pos.y < 0) { if (Math.random() < 0.4) G.fx.smoke.emit({ x: b.pos.x, y: 0.3, z: b.pos.z, vy: 6, grav: 10, life: 0.8, s0: 0.8, s1: 2, c0: [0.95, 0.97, 1, 0.7] }); return false; }
      if (b.t > 2.5) return false;
      _d.copy(b.vel).normalize(); G.fx.tracer(b.pos, _d, 6, 'red', 0.9);
      return true;
    });
    // bombs
    this.bombs = this.bombs.filter((b) => {
      b.vel.y -= G_ACC * dt; b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos); b.mesh.lookAt(_v.copy(b.pos).add(b.vel));
      const dc = b.pos.distanceTo(this.camPos);
      if (!b.whistled && dc < 600 && b.vel.y < 0) { b.whistled = true; G.audio.whistle(Math.min(2.5, b.pos.y / Math.max(10, -b.vel.y)), 0.12); }
      if (b.pos.y <= 0) {
        this.root.remove(b.mesh);
        const hitOwn = Math.abs(b.pos.x) < 10 && b.pos.z > -135 && b.pos.z < 18;
        if (hitOwn) {
          G.fx.explosion(b.pos.clone().setY(6), 2.2); G.audio.explosion(1); G.shake(1.2);
          if (G.playing) G.loseShip('YOUR SHIP IS HIT');
          return false;
        }
        for (const s of this.fleet) {
          if (s.userData.alive && shipHit(s, b.pos.x, b.pos.z, 1)) { if (G.playing) this.sinkFleetShip(s, b.pos.clone()); else G.fx.explosion(b.pos, 2); return false; }
        }
        G.fx.splash(b.pos, 2.2); G.audio.splash(Math.min(1, 700 / dc)); G.audio.explosion(Math.min(0.6, 300 / dc));
        if (dc < 60) G.shake(0.6);
        return false;
      }
      return true;
    });
    // ships
    const t = G.time;
    bob(this.own, t, 0, 0.6);
    for (const s of this.fleet) {
      if (s.userData.sink > 0) {
        s.userData.sink += dt;
        s.position.y -= dt * 1.4; s.rotation.z += dt * 0.05; s.rotation.x -= dt * 0.03;
        if (Math.random() < 0.7) G.fx.fire(_v.copy(s.position).setY(Math.max(1, s.position.y + 6)), 2.2);
        if (s.position.y < -40) { s.visible = false; s.userData.sink = -1; }
      } else if (s.userData.alive) bob(s, t, s.userData.phase);
    }
    // HUD: lead markers + off-screen arrows
    const hud = G.hud; hud.markersBegin();
    const W = innerWidth, H = innerHeight;
    for (const p of this.planes) {
      if (p.falling) continue;
      const d = p.pos.distanceTo(this.camPos);
      const s = G.toScreen(p.pos);
      const on = !s.behind && s.x > 0 && s.x < W && s.y > 0 && s.y < H;
      if (on) {
        if (d < 2400) {
          const tf = d / V_SHELL;
          _v.copy(p.pos).addScaledVector(p.dir, p.speed * tf); _v.y += 0.5 * G_ACC * tf * tf;
          const l = G.toScreen(_v);
          if (!l.behind) hud.marker('lead', l.x, l.y, Math.PI / 4);
        }
      } else {
        let nx = s.ndc.x, ny = s.ndc.y; if (s.behind) { nx = -nx; ny = -ny; }
        const ang = Math.atan2(-ny, nx);
        const r = Math.min(W, H) * 0.42;
        hud.marker('arrow', W / 2 + Math.cos(ang) * r * (W / H) * 0.9, H / 2 + Math.sin(ang) * r, ang + Math.PI / 2);
      }
    }
    hud.markersEnd();
    this.hudInfo();
    // end of wave
    if (G.playing && this.toSpawn === 0 && this.planes.length === 0 && this.bombs.length === 0) {
      if (this.doneT < 0) this.doneT = 1.5;
      this.doneT -= dt;
      if (this.doneT <= 0) {
        G.audio.engineStop('planes');
        const bonus = this.kills * 50 + G.state.fleet * 100;
        G.complete({ title: 'AIR RAID REPELLED', bonus, lines: ['Aircraft destroyed <b>' + this.kills + ' / ' + this.total + '</b>', 'Escaped <b>' + this.escaped + '</b>'] });
      }
    }
  }
  autopilot(dt) {
    // test hook (?auto): track the lead point of the nearest aircraft and fire when on target
    let best = null, bd = 1e9;
    for (const p of this.planes) { if (p.falling) continue; const d = p.pos.distanceTo(this.camPos); if (d < bd) { bd = d; best = p; } }
    this.autoFire = false;
    if (!best) return;
    const tf = bd / V_SHELL;
    _v.copy(best.pos).addScaledVector(best.dir, best.speed * tf); _v.y += 0.5 * G_ACC * tf * tf; _v.sub(this.camPos).normalize();
    const wy = Math.atan2(_v.x, _v.z), wp = Math.asin(_v.y);
    this.yaw = damp(this.yaw, wy, 6, dt); this.pitch = damp(this.pitch, wp, 6, dt);
    this.autoFire = bd < 1800 && Math.abs(wy - this.yaw) < 0.05 && Math.abs(wp - this.pitch) < 0.05;
  }
  debug() { return { planes: this.planes.length, toSpawn: this.toSpawn, kills: this.kills, shells: this.shells.length, bombs: this.bombs.length, near: Math.round(Math.min(1e9, ...this.planes.map((p) => p.pos.distanceTo(this.camPos)))) }; }
}
