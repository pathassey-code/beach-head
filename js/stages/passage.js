// STAGE 1: the hidden passage. Steer the lead destroyer through a rocky channel past drifting mines and torpedoes.
import * as THREE from 'three';
import { makeShip, makeMine, makeTorpedo, makeRockGeo, M } from '../models.js?v=3';
import { segDist } from './common.js?v=3';
import { rand, clamp, damp, pick } from '../util.js?v=3';

const L = 1500;
const center = (z) => 40 * Math.sin(z * 0.0042) + 16 * Math.sin(z * 0.011 + 1.3);
const width = (z) => 66 - 22 * (0.5 + 0.5 * Math.sin(z * 0.0071 + 2.0));
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class PassageStage {
  static title = 'THE HIDDEN PASSAGE';
  static short = 'PASSAGE';
  static brief = 'Lead the fleet through the secret channel into the enemy bay. The narrows are sown with mines and covered by hidden torpedo tubes. Touch the rocks, a mine or a torpedo and you lose a ship. Shoot mines out of your path.';
  static touch = 'Left thumb: steer left/right, push up for speed · Right thumb: deck gun';
  static keys = 'A/D or arrows: steer · W/S: speed · Space: deck gun';
  constructor(G) { this.G = G; }
  enter() {
    const G = this.G, lvl = G.state.level;
    G.env.apply('passage');
    this.root = new THREE.Group(); G.scene.add(this.root);
    G.setFov(58);
    // rocks: instanced displaced icosahedra with PBR cliff texture
    const geos = [makeRockGeo(1.3, 3), makeRockGeo(4.7, 3), makeRockGeo(9.1, 3)];
    const counts = [0, 0, 0], mats = [[], [], []];
    const add = (x, y, z, sx, sy, sz, ry) => { const k = Math.floor(Math.random() * 3); _e.set(rand(-0.2, 0.2), ry, rand(-0.2, 0.2)); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); mats[k].push(_m.clone()); counts[k]++; };
    for (let z = -160; z < L + 260; z += rand(12, 18)) {
      const w = width(z), c = center(z);
      for (const side of [-1, 1]) {
        const r = rand(9, 17), sx = r * rand(1.0, 1.4), sy = r * rand(0.7, 1.3), sz = r * rand(1.0, 1.5);
        add(c + side * (w / 2 + sx * 1.0), rand(-3, 1), z + rand(-4, 4), sx, sy, sz, rand(0, 6));
        if (Math.random() < 0.8) { const R = rand(20, 45); add(c + side * (w / 2 + R * 1.3 + rand(10, 40)), rand(-4, 4), z + rand(-10, 10), R * rand(1, 1.5), R * rand(1.0, 1.9), R * rand(1, 1.4), rand(0, 6)); }
        if (Math.random() < 0.35) { const r2 = rand(2, 4); add(c + side * (w / 2 - rand(0, 2)), -0.5, z + rand(-6, 6), r2, r2 * 0.7, r2, rand(0, 6)); }
      }
    }
    this.rocks = geos.map((g, k) => { const im = new THREE.InstancedMesh(g, M.rock, counts[k]); mats[k].forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); this.root.add(im); return im; });
    // headland at the exit with a lighthouse
    const lh = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 22, 16), new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.7 })); tower.position.y = 11; tower.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.75, 4, 16), new THREE.MeshStandardMaterial({ color: 0x9c2a22, roughness: 0.6 })); band.position.y = 12;
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3, 12), new THREE.MeshStandardMaterial({ color: 0xffeeaa, emissive: 0xffd27a, emissiveIntensity: 2 })); lamp.position.y = 23.5;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.5, 12), M.darkMetal); cap.position.y = 26.2;
    lh.add(tower, band, lamp, cap);
    const lx = center(L + 40) + width(L + 40) / 2 + 26;
    lh.position.set(lx, 6, L + 40);
    const lhRock = new THREE.Mesh(makeRockGeo(2.2, 3), M.rock); lhRock.scale.set(24, 12, 24); lhRock.position.set(lx, -2, L + 40); lhRock.castShadow = lhRock.receiveShadow = true;
    this.root.add(lh, lhRock);
    // player ship
    this.ship = makeShip('destroyer'); this.ship.scale.setScalar(0.62); this.root.add(this.ship);
    this.pos = new THREE.Vector3(center(0), 0, 0); this.vx = 0; this.speed = 20; this.yaw = 0; this.roll = 0; this.inv = 0;
    // following fleet (cosmetic)
    this.followers = [];
    for (let i = 0; i < Math.min(3, G.state.fleet - 1); i++) { const f = makeShip(i === 1 ? 'transport' : 'destroyer'); f.scale.setScalar(0.62); this.root.add(f); this.followers.push(f); }
    // mines
    this.mines = [];
    const nm = 24 + lvl * 6;
    for (let i = 0; i < nm; i++) {
      const z = 170 + (i / nm) * (L - 230) + rand(-20, 20), w = width(z);
      const m = makeMine(); const off = rand(-0.4, 0.4) * w;
      m.position.set(center(z) + off, 0, z); this.root.add(m);
      this.mines.push({ m, off, z, vx: Math.random() < 0.4 + lvl * 0.1 ? rand(-4, 4) : 0, phase: rand(0, 6), alive: true });
    }
    // torpedo ambush points
    this.torpPoints = [];
    for (let z = 260; z < L - 60; z += rand(120, 170) - lvl * 10) this.torpPoints.push({ z, side: pick([-1, 1]), fired: false, salvo: lvl > 0 && Math.random() < 0.4 ? 2 : 1 });
    this.torps = []; this.shells = [];
    this.cool = 0; this.losses = 0; this.t = 0; this.done = false; this.shotMines = 0;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    this.placeCamera(1);
    G.hud.setBar(0, 'PASSAGE');
    this.wakeAcc = 0;
  }
  start() { this.G.audio.engine('ship', 38, 'sawtooth', 240); this.G.hud.showBanner('FULL AHEAD', 'THREAD THE NEEDLE', 1.8); }
  exit() { this.G.scene.remove(this.root); }
  placeCamera(k) {
    const G = this.G, f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _v.copy(this.pos).addScaledVector(f, -58).add(_w.set(0, 24, 0));
    this.camPos.lerp(_v, k);
    _v.copy(this.pos).addScaledVector(f, 55).add(_w.set(0, 3, 0));
    this.camLook.lerp(_v, k);
    G.camera.position.copy(this.camPos); G.camera.lookAt(this.camLook);
  }
  loseShip(msg, at) {
    const G = this.G;
    G.fx.explosion(at || this.pos.clone().setY(3), 2.4); G.fx.splash(at || this.pos, 2.5);
    G.audio.explosion(1); G.shake(1.1);
    this.losses++;
    G.loseShip(msg);
    // next ship takes the lead
    this.pos.x = center(this.pos.z); this.vx = 0; this.inv = 2.8;
    for (const m of this.mines) if (m.alive && m.z > this.pos.z - 20 && m.z < this.pos.z + 50) { m.alive = false; m.m.visible = false; }
  }
  update(dt) {
    const G = this.G, inp = G.input, t = (this.t += dt);
    const playing = G.playing;
    // control
    // Camera faces +Z, therefore screen-right is negative world X.
    const targetVx = playing ? -inp.stick.x * 20 : 0;
    this.vx = damp(this.vx, targetVx, 2.5, dt);
    const targetSpeed = playing ? 21 + inp.stick.y * 11 : 12;
    this.speed = damp(this.speed, targetSpeed, 1.2, dt);
    if (playing && !this.done) { this.pos.z += this.speed * dt; this.pos.x += this.vx * dt; }
    else if (this.done) this.pos.z += 18 * dt;
    const pathSlope = (center(this.pos.z + 5) - center(this.pos.z - 5)) / 10;
    if (!playing && !this.done && G.mode === 'card') this.pos.x = center(this.pos.z);
    this.yaw = damp(this.yaw, Math.atan2(this.vx + (playing ? 0 : pathSlope * this.speed), this.speed), 4, dt);
    this.roll = damp(this.roll, -this.vx * 0.012, 3, dt);
    const s = this.ship;
    s.position.set(this.pos.x, Math.sin(t * 1.4) * 0.25, this.pos.z);
    s.rotation.set(Math.sin(t * 0.9) * 0.01, this.yaw, this.roll);
    this.inv = Math.max(0, this.inv - dt);
    s.visible = this.inv <= 0 || Math.floor(t * 10) % 2 === 0;
    G.audio.engineSet('ship', 0.45, 0.7 + this.speed / 40);
    // wake + bow spray
    const f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.wakeAcc += dt;
    if (this.wakeAcc >= 1/30) { this.wakeAcc %= 1/30;
    for (let i = 0; i < 2; i++) {
      G.fx.wake(_v.copy(this.pos).addScaledVector(f, -30), 1.6, 1.3);
      G.fx.wake(_v.copy(this.pos).addScaledVector(f, 26 + rand(0, 4)).add(_w.set(rand(-3, 3), 0, 0)), 1.0, 3);
    }
    }
    // followers trail behind along the path
    this.followers.forEach((fs, i) => {
      const z = this.pos.z - 110 * (i + 1), x = center(z);
      fs.position.set(x, Math.sin(t * 1.3 + i) * 0.25, z); fs.rotation.y = Math.atan2(center(z + 5) - center(z - 5), 10);
      if (Math.random() < 0.6) G.fx.wake(_v.set(x, 0, z - 28), 1.5, 1.2);
    });
    // deck gun
    this.cool -= dt;
    if (playing && inp.fire && this.cool <= 0) {
      this.cool = 0.32;
      const from = _v.copy(this.pos).addScaledVector(f, 22).add(_w.set(0, 6, 0)).clone();
      const dir = f.clone().add(_w.set(0, 0.035, 0)).normalize();
      this.shells.push({ pos: from, prev: from.clone(), vel: dir.multiplyScalar(320).add(_w.set(this.vx, 0, this.speed)), t: 0 });
      G.fx.muzzle(from, dir, 1.0); G.audio.gun(); G.shake(0.1);
    }
    this.shells = this.shells.filter((sh) => {
      sh.prev.copy(sh.pos); sh.vel.y -= 9.8 * dt; sh.pos.addScaledVector(sh.vel, dt); sh.t += dt;
      for (const m of this.mines) {
        if (!m.alive) continue;
        if (segDist(sh.prev, sh.pos, m.m.position) < 4.5) { this.blowMine(m, true); return false; }
      }
      for (const tp of this.torps) if (tp.alive && segDist(sh.prev, sh.pos, tp.pos) < 4) { tp.alive = false; this.root.remove(tp.m); G.fx.explosion(tp.pos.clone().setY(0.5), 1.2); G.fx.splash(tp.pos, 1.5); G.addScore(200, tp.pos); G.audio.explosion(0.6); return false; }
      if (sh.pos.y < 0) { G.fx.splash(sh.pos, 0.6); return false; }
      if (sh.t > 3) return false;
      G.fx.tracer(sh.pos, _w.copy(sh.vel).normalize(), 5, 'yellow', 1.4);
      return true;
    });
    // mines
    for (const m of this.mines) {
      if (!m.alive) continue;
      m.off += m.vx * dt; const w = width(m.z);
      if (Math.abs(m.off) > w * 0.42) m.vx = -m.vx;
      m.m.position.set(center(m.z) + m.off, Math.sin(t * 1.6 + m.phase) * 0.35 - 0.3, m.z);
      m.m.rotation.set(Math.sin(t + m.phase) * 0.2, t * 0.2 + m.phase, Math.cos(t * 0.8 + m.phase) * 0.2);
      if (playing && this.inv <= 0 && !this.done && Math.abs(m.z - this.pos.z) < 30) {
        for (let k = -1; k <= 1; k++) {
          _v.copy(this.pos).addScaledVector(f, k * 20);
          if (_v.distanceTo(m.m.position) < (k === 0 ? 5.5 : 4.5)) { this.blowMine(m, false); this.loseShip('STRUCK A MINE', m.m.position.clone()); break; }
        }
      }
    }
    // torpedoes
    for (const tp of this.torpPoints) {
      if (tp.fired || !playing) continue;
      const w = width(tp.z), lead = (w / 2 + 25) / 24;
      if (tp.z - this.pos.z < this.speed * lead + 40) {
        tp.fired = true;
        for (let k = 0; k < tp.salvo; k++) {
          const sx = center(tp.z) + tp.side * (w / 2 + 25), z = tp.z + k * 28 - (tp.salvo - 1) * 14;
          const m = makeTorpedo(); this.root.add(m);
          const vel = new THREE.Vector3(-tp.side * 24, 0, rand(-3, 3));
          m.rotation.y = Math.atan2(vel.x, vel.z);
          this.torps.push({ m, pos: new THREE.Vector3(sx, -0.45, z), vel, alive: true, t: 0 });
        }
        G.hud.showBanner('TORPEDO!', tp.side < 0 ? '◀ FROM PORT' : 'FROM STARBOARD ▶', 1.4); G.audio.alarm();
      }
    }
    this.torps = this.torps.filter((tp) => {
      if (!tp.alive) return false;
      tp.pos.addScaledVector(tp.vel, dt); tp.t += dt;
      tp.m.position.copy(tp.pos);
      if (Math.random() < 0.9) G.fx.wake(_v.copy(tp.pos).addScaledVector(tp.vel, -0.15).setY(0), 0.9, 0.6);
      if (playing && this.inv <= 0 && !this.done) {
        _w.copy(this.pos).addScaledVector(f, -22); _v.copy(this.pos).addScaledVector(f, 22);
        if (segDist(_w, _v, tp.pos) < 4.5) { tp.alive = false; this.root.remove(tp.m); this.loseShip('TORPEDOED', tp.pos.clone().setY(1)); return false; }
      }
      if (tp.t > 8) { this.root.remove(tp.m); return false; }
      return true;
    });
    // rocks
    if (playing && this.inv <= 0 && !this.done) {
      for (let k = -1; k <= 1; k++) {
        _v.copy(this.pos).addScaledVector(f, k * 21);
        if (Math.abs(_v.x - center(_v.z)) > width(_v.z) / 2 - 3.2) { this.loseShip('RAN AGROUND', _v.clone().setY(3)); break; }
      }
    }
    // progress + finish
    const prog = clamp(this.pos.z / L, 0, 1);
    G.hud.setBar(prog, 'PASSAGE ' + Math.round(prog * 100) + '%');
    G.hud.setInfo('SPEED ' + Math.round(this.speed * 1.94) + ' KN');
    if (playing && !this.done && this.pos.z >= L) {
      this.done = true;
      G.audio.engineStop('ship');
      G.hud.showBanner('PASSAGE CLEARED', 'THE FLEET IS THROUGH', 2.5);
      G.complete({ title: 'PASSAGE CLEARED', bonus: 1000 + G.state.fleet * 150 - this.losses * 100 + this.shotMines * 25, lines: ['Ships lost in the narrows <b>' + this.losses + '</b>', 'Mines destroyed <b>' + this.shotMines + '</b>'], delay: 2200 });
    }
    G.env.follow(this.pos, 90);
    this.placeCamera(1 - Math.exp(-4 * dt));
  }
  blowMine(m, shot) {
    const G = this.G;
    m.alive = false; m.m.visible = false;
    const p = m.m.position.clone();
    G.fx.splash(p, 2.6); G.fx.explosion(p.setY(1), 1.6, { debris: false });
    const d = p.distanceTo(G.camera.position);
    G.audio.explosion(Math.min(1, 160 / d)); G.audio.splash(Math.min(1, 160 / d));
    if (shot) { this.shotMines++; G.addScore(150, p); }
  }
}
