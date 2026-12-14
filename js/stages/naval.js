// STAGE 3: surface action. Range the main battery onto the enemy fleet before their salvos find you.
import * as THREE from 'three';
import { makeShip, makeBigTurret } from '../models.js?v=3';
import { bob, shipHit } from './common.js?v=3';
import { rand, pick, clamp, expo, damp } from '../util.js?v=3';

import { settings } from '../settings.js?v=3';

const V0 = 330, GR = 22;
const rangeFor = (e) => (V0 * V0 * Math.sin(2 * e)) / GR;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();

export class NavalStage {
  static title = 'FLEET ACTION';
  static short = 'FLEET';
  static brief = 'The enemy fleet is steaming across the bay. Train the main battery, set the elevation to match the range and drop your salvos on them. Watch your splashes and correct. Their gunners get closer with every salvo.';
  static touch = 'Left thumb: left/right to train, up/down to set range · Right thumb: fire salvo · ZOOM: binoculars';
  static keys = 'A/D: train · W/S: range · Space: fire · Z or right-click: binoculars · mouse to aim (click to lock)';
  static pointerLock = true;
  constructor(G) { this.G = G; }
  enter() {
    const G = this.G, lvl = G.state.level;
    G.env.apply('naval');
    this.root = new THREE.Group(); G.scene.add(this.root);
    G.setFov(50); this.fov = 50;
    this.own = makeShip('cruiserNoFwd'); this.own.position.set(0, 0, -45); this.root.add(this.own);
    this.turret = makeBigTurret(); this.turret.position.set(0, 7.0, 0); this.root.add(this.turret);
    this.pivot = this.turret.getObjectByName('pivot');
    this.m1 = this.turret.getObjectByName('m1'); this.m2 = this.turret.getObjectByName('m2');
    const spots = [[-230, -120, 'destroyer'], [250, -170, 'transport'], [-110, -330, 'transport']];
    this.friends = [];
    for (let i = 0; i < Math.min(3, G.state.fleet - 1); i++) { const [x, z, t] = spots[i]; const s = makeShip(t); s.position.set(x, 0, z); s.userData.phase = i * 2; s.userData.alive = true; s.userData.sink = 0; this.root.add(s); this.friends.push(s); }
    this.yaw = 0; this.elev = 0.06; this.cool = 0; this.zoom = false;
    this.total = 4 + lvl; this.spawned = 0; this.sunk = 0; this.reinforcements = [];
    this.enemies = []; this.shells = []; this.incoming = [];
    this.enemyShots = 0; this.salvos = 0; this.hits = 0;
    for (let i = 0; i < 2; i++) this.spawnEnemy(i);
    this.updateView(0);
    G.env.follow(new THREE.Vector3(0, 0, 10), 70);
  }
  start() { this.G.hud.showBanner('ENEMY FLEET SIGHTED', 'OPEN FIRE WHEN READY', 2); this.G.audio.alarm(); this.G.hud.crosshair(true); this.G.hud.alt('ZOOM'); }
  exit() { this.G.scene.remove(this.root); }
  spawnEnemy(i = 0) {
    if (this.spawned >= this.total) return;
    this.spawned++;
    const type = pick(['destroyer', 'cruiser', 'destroyer', 'transport']);
    const s = makeShip(type, true);
    const z = rand(800, 1500) + i * 150, maxX = z * 0.7;
    const dir = Math.random() < 0.5 ? 1 : -1;
    s.position.set(-dir * rand(0.2, 0.7) * maxX, 0, z);
    s.rotation.y = dir * Math.PI / 2 + rand(-0.25, 0.25);
    s.userData.phase = rand(0, 6);
    this.root.add(s);
    this.enemies.push({ s, hp: type === 'cruiser' ? 4 : 3, max: type === 'cruiser' ? 4 : 3, speed: rand(6, 10) + this.G.state.level * 1.5, fireT: rand(4, 7), sink: 0, zig: rand(0, 6), type, burn: 0 });
  }
  updateView(dt) {
    const G = this.G, cam = G.camera;
    this.turret.rotation.y = this.yaw;
    this.pivot.rotation.x = -this.elev;
    _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    cam.position.set(0, 16.5, 0).addScaledVector(_d, -17);
    const look = _v.set(0, 9, 0).addScaledVector(_d, 400);
    look.y += Math.tan(this.elev * 0.4) * 400;
    cam.lookAt(look);
    const fov = this.zoom ? 18 : 50;
    if (Math.abs(this.fov - fov) > 0.1) { this.fov = damp(this.fov, fov, 10, Math.max(dt, 0.016)); G.setFov(this.fov); }
  }
  fire() {
    const G = this.G;
    this.salvos++;
    for (const m of [this.m1, this.m2]) {
      const from = m.getWorldPosition(new THREE.Vector3());
      const yaw = this.yaw + rand(-0.004, 0.004), e = this.elev + rand(-0.0025, 0.0025);
      const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e));
      this.shells.push({ pos: from.clone(), vel: dir.clone().multiplyScalar(V0), t: 0 });
      G.fx.muzzle(from, dir, 4.5);
      for (let i = 0; i < 6; i++) G.fx.smoke.emit({ x: from.x + dir.x * 6, y: from.y + dir.y * 6, z: from.z + dir.z * 6, vx: dir.x * rand(8, 20) + rand(-2, 2), vy: rand(1, 4), vz: dir.z * rand(8, 20) + rand(-2, 2), drag: 1, life: rand(2, 4), s0: 4, s1: rand(14, 22), c0: [0.6, 0.58, 0.55, 0.55], c1: [0.75, 0.75, 0.75, 0] });
    }
    G.audio.bigGun(); G.shake(0.5);
    this.recoil = 1;
  }
  enemyFire(e) {
    const G = this.G;
    _v.copy(e.s.position).setY(8);
    G.fx.muzzle(_v, _d.set(-e.s.position.x, 0, -e.s.position.z).normalize(), 3);
    const d = e.s.position.length();
    const flight = d / 260;
    const live = this.friends.filter((f) => f.userData.alive);
    const target = live.length && Math.random() < 0.45 ? pick(live) : null;
    const tp = target ? target.position : new THREE.Vector3(0, 0, -45);
    this.enemyShots++;
    const err = Math.max(8, 150 - this.enemyShots * 16 - G.state.level * 15) * rand(0.3, 1.1);
    const a = rand(0, Math.PI * 2);
    this.incoming.push({ t: flight, at: new THREE.Vector3(tp.x + Math.cos(a) * err, 0, tp.z + Math.sin(a) * err * 1.5), target, whistled: false, own: !target });
    setTimeout(() => G.current === this && G.playing && G.audio.ok && G.audio._noise({ buf: 'brown', dur: 1.2, gain: 0.25 * Math.min(1, 900 / d), f0: 300, f1: 60 }), (d / 340) * 250);
  }
  update(dt) {
    const G = this.G, inp = G.input, t = G.time;
    if (G.playing) {
      this.reinforcements = this.reinforcements.filter(delay => { if(delay-dt <= 0) { this.spawnEnemy(); return false; } return true; }).map(delay=>delay-dt);
      this.yaw -= expo(inp.stick.x, 1.8) * (this.zoom ? 0.12 : 0.35) * dt;
      const inv=settings.invertY?-1:1;
      this.elev += expo(inp.stick.y, 1.8) * (this.zoom ? 0.02 : 0.05) * dt * inv;
      const a = inp.consumeAim(); this.yaw -= a.x * (this.zoom ? 0.0005 : 0.0015); this.elev -= a.y * 0.0004 * inv;
      if (inp.altPressed) this.zoom = !this.zoom;
    }
    this.yaw = clamp(this.yaw, -0.9, 0.9); this.elev = clamp(this.elev, 0.012, 0.3);
    this.recoil = Math.max(0, (this.recoil || 0) - dt * 2);
    this.pivot.position.z = 3.6 - this.recoil * 1.2;
    this.updateView(dt);
    this.cool -= dt;
    if (G.playing && inp.fire && this.cool <= 0) { this.fire(); this.cool = 1.8; }
    // shells
    this.shells = this.shells.filter((s) => {
      s.vel.y -= GR * dt; s.pos.addScaledVector(s.vel, dt); s.t += dt;
      G.fx.glowDot(s.pos, 3.5, 0.06);
      if (s.pos.y <= 0) {
        for (const e of this.enemies) {
          if (e.sink === 0 && shipHit(e.s, s.pos.x, s.pos.z, 4)) {
            e.hp--; this.hits++;
            G.fx.explosion(_v.copy(s.pos).setY(7), 3.2); G.audio.explosion(0.55); G.addScore(100, _v);
            e.burn = Math.min(3, e.burn + 1);
            if (e.hp <= 0) {
              e.sink = 0.001; this.sunk++; G.addScore(500, _v);
              G.fx.explosion(_v.copy(e.s.position).setY(10), 6); G.audio.explosion(1);
              G.hud.showBanner('ENEMY SHIP SUNK', this.total - this.sunk > 0 ? (this.total - this.sunk) + ' REMAINING' : 'FLEET DESTROYED', 1.8);
              this.reinforcements.push(2.5);
            }
            return false;
          }
        }
        G.fx.splash(s.pos, 4.5);
        const d = s.pos.length(); G.audio.splash(Math.min(0.7, 600 / d));
        return false;
      }
      return true;
    });
    // enemies
    for (const e of this.enemies) {
      const s = e.s;
      if (e.sink > 0) {
        e.sink += dt; s.position.y -= dt * 1.2; s.rotation.z += dt * 0.04; s.rotation.x += dt * 0.02;
        if (Math.random() < 0.8) G.fx.fire(_v.copy(s.position).setY(Math.max(2, s.position.y + 7)), 4);
        if (s.position.y < -35) { s.visible = false; e.sink = -1; }
        continue;
      }
      if (e.sink < 0) continue;
      e.zig += dt * 0.15;
      s.rotation.y += Math.sin(e.zig) * 0.02 * dt;
      const fwd = _d.set(Math.sin(s.rotation.y), 0, Math.cos(s.rotation.y));
      s.position.addScaledVector(fwd, e.speed * dt);
      // stay inside the arc of fire
      const ang = Math.atan2(s.position.x, s.position.z);
      if (Math.abs(ang) > 0.8 && Math.sign(fwd.x) === Math.sign(ang)) s.rotation.y += Math.sign(-fwd.x) * 0.3 * dt * 3;
      bob(s, t, s.userData.phase, 1);
      if (Math.random() < 0.6) G.fx.wake(_v.copy(s.position).addScaledVector(fwd, -s.userData.L * 0.5), 3, 1.5);
      if (Math.random() < 0.4) G.fx.wake(_v.copy(s.position).addScaledVector(fwd, s.userData.L * 0.46), 2.5, 3);
      if (e.burn > 0 && Math.random() < 0.25 * e.burn) G.fx.fire(_v.copy(s.position).setY(8).addScaledVector(fwd, rand(-20, 20)), 2.5);
      if (G.playing) { e.fireT -= dt; if (e.fireT <= 0) { e.fireT = rand(5, 8) - G.state.level * 0.6; this.enemyFire(e); } }
    }
    this.enemies = this.enemies.filter((e) => e.sink >= 0 || (this.root.remove(e.s), false));
    // incoming enemy shells
    this.incoming = this.incoming.filter((ic) => {
      ic.t -= dt;
      if (!ic.whistled && ic.t < 1.4) { ic.whistled = true; G.audio.whistle(1.4, 0.12); }
      if (ic.t > 0) return true;
      const tgt = ic.target;
      const hit = G.playing && (tgt ? tgt.userData.alive && shipHit(tgt, ic.at.x, ic.at.z, 2) : Math.abs(ic.at.x) < 10 && ic.at.z > -125 && ic.at.z < 35);
      if (hit) {
        G.fx.explosion(_v.copy(ic.at).setY(8), 3.5); G.audio.explosion(1); G.shake(tgt ? 0.4 : 1.2);
        if (tgt) { tgt.userData.alive = false; tgt.userData.sink = 0.001; G.loseShip('SHIP SUNK'); }
        else G.loseShip('WE ARE HIT');
      } else {
        G.fx.splash(ic.at, 4.2);
        const d = ic.at.distanceTo(G.camera.position); G.audio.splash(Math.min(1, 300 / d)); if (d < 80) G.shake(0.5);
      }
      return false;
    });
    bob(this.own, t, 0, 0.5);
    this.turret.position.y = 7.0 + this.own.position.y;
    for (const f of this.friends) {
      if (f.userData.sink > 0) { f.position.y -= dt * 1.3; f.rotation.z += dt * 0.05; if (Math.random() < 0.7) G.fx.fire(_v.copy(f.position).setY(Math.max(1, f.position.y + 6)), 3); if (f.position.y < -40) { f.visible = false; f.userData.sink = -1; } }
      else if (f.userData.alive) bob(f, t, f.userData.phase);
    }
    // HUD: rangefinder + target lock
    const hud = G.hud; hud.markersBegin();
    let best = null, bestA = 0.12;
    for (const e of this.enemies) {
      if (e.sink !== 0) continue;
      const a = Math.abs(Math.atan2(e.s.position.x, e.s.position.z) - this.yaw);
      if (a < bestA) { bestA = a; best = e; }
    }
    const gunR = Math.round(rangeFor(this.elev) / 10) * 10;
    let txt = 'GUN RANGE <b>' + gunR + ' m</b>';
    if (best) {
      const r = Math.round(best.s.position.length() / 10) * 10;
      txt += ' · TARGET <b>' + r + ' m</b>';
      const sc = G.toScreen(_v.copy(best.s.position).setY(10));
      if (!sc.behind) hud.marker('lock', sc.x, sc.y, 0, best.type.toUpperCase() + ' ' + '▮'.repeat(best.hp));
    }
    txt += ' · ' + (this.cool > 0 ? 'LOADING' : 'READY');
    hud.markersEnd();
    hud.setInfo(txt);
    hud.setBar(1 - Math.max(0, this.cool) / 1.8, 'SUNK ' + this.sunk + ' / ' + this.total);
    if (G.playing && this.sunk >= this.total && this.enemies.every((e) => e.sink !== 0)) {
      G.complete({ title: 'ENEMY FLEET DESTROYED', bonus: this.sunk * 200 + G.state.fleet * 100 + Math.round((this.hits / Math.max(1, this.salvos * 2)) * 1000), lines: ['Ships sunk <b>' + this.sunk + '</b>', 'Salvos fired <b>' + this.salvos + '</b> · Hits <b>' + this.hits + '</b>'], delay: 3000 });
    }
  }
  debug() { return { enemies: this.enemies.map((e) => [Math.round(e.s.position.x), Math.round(e.s.position.z)]), elev: this.elev }; }
}
