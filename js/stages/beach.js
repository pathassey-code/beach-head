// STAGE 4: the landing. Drive your tank up the beach, knock out pillboxes and armour, and destroy the fortress Kuhn-Lin.
import * as THREE from 'three';
import { makeTank, makeShip, makePillbox, makeFortress, hedgehogGeo, makeRockGeo, M } from '../models.js?v=3';
import { rand, clamp, damp, smoothstep, fbm2, pick } from '../util.js?v=3';

const FZ = 780; // fortress z
const FY = 37.5; // fortress base height
export function heightAt(x, z) {
  let h;
  if (z < 0) h = z * 0.06 + 0.7;
  else h = z * 0.032 + 0.7;
  h += 7 * smoothstep(200, 330, z);
  h += 5 * smoothstep(380, 520, z);
  const dunes = (fbm2(x * 0.018 + 3.1, z * 0.018 - 1.7, 4) - 0.45) * 9 * smoothstep(150, 320, z);
  h += dunes;
  h += (fbm2(x * 0.06, z * 0.06, 3) - 0.5) * 0.8 * smoothstep(-10, 40, z);
  const ax = Math.abs(x);
  if (ax > 170) h += Math.pow(ax - 170, 1.3) * 0.2;
  // flatten the fortress pad
  const fd = Math.hypot(x / 1.6, z - FZ);
  const pad = 1 - smoothstep(70, 130, fd);
  h = h * (1 - pad) + (FY + 0.5) * pad;
  return h;
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _n = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class BeachStage {
  static title = 'STORM KUHN-LIN';
  static short = 'BEACH';
  static brief = 'Your tanks are ashore. Fight up the beach past the tank traps, knock out the pillboxes and enemy armour, then pound the fortress of Kuhn-Lin until it falls. The gun automatically lays onto the target ahead of you.';
  static touch = 'Left thumb: drive (up = forward, left/right = turn) · Right thumb: fire main gun';
  static keys = 'WASD / arrows: drive · Space or click: fire';
  static fleetLabel = 'TANKS';
  constructor(G) { this.G = G; }
  enter() {
    const G = this.G, lvl = G.state.level;
    G.env.apply('beach');
    this.root = new THREE.Group(); G.scene.add(this.root);
    G.setFov(60);
    G.groundHeight = heightAt;
    // terrain
    const W = 560, Z0 = -140, Z1 = 980;
    const geo = new THREE.PlaneGeometry(W, Z1 - Z0, 140, 280);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i) + (Z0 + Z1) / 2;
      const h = heightAt(x, z);
      pos.setXYZ(i, x, h, z);
      uv.setXY(i, x / 9, z / 9);
      const wet = 1 - smoothstep(-0.5, 2.5, h);
      const grass = smoothstep(12, 24, h) * smoothstep(0.35, 0.65, fbm2(x * 0.025, z * 0.025, 3));
      let r = 1, g = 0.97, b = 0.92;
      r = r * (1 - wet * 0.45); g = g * (1 - wet * 0.42); b = b * (1 - wet * 0.35);
      r = r * (1 - grass * 0.3); g = g * (1 - grass * 0.18); b = b * (1 - grass * 0.5);
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.terrain = new THREE.Mesh(geo, M.sand); this.terrain.receiveShadow = true; this.root.add(this.terrain);
    // Coastal scrub and scattered shingle: instancing preserves the mobile draw-call budget.
    const grassGeo = new THREE.BufferGeometry();
    const blades = [];
    for(let i=0;i<7;i++){
      const a=i*2.399963, x=Math.cos(a)*.24, z=Math.sin(a)*.24;
      const h=.55+((i*37)%11)*.047, w=.085;
      blades.push(x-w*Math.cos(a),0,z-w*Math.sin(a), x+w*Math.cos(a),0,z+w*Math.sin(a), x+.24*Math.cos(a),h,z+.24*Math.sin(a));
    }
    grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
    grassGeo.computeVertexNormals();
    const grassMat = new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,side:THREE.DoubleSide});
    const grassMesh = new THREE.InstancedMesh(grassGeo,grassMat,1250);
    const grassColor = new THREE.Color();
    for(let i=0;i<1250;i++){
      const z=rand(110,730), x=rand(-155,155), h=heightAt(x,z);
      const clump=rand(.55,1.8);
      _e.set(0,rand(0,Math.PI*2),0); _q.setFromEuler(_e);
      _m.compose(_v.set(x,h-.05,z),_q,_s.set(clump,clump*rand(.7,1.3),clump));
      grassMesh.setMatrixAt(i,_m);
      grassColor.setHSL(rand(.12,.20),rand(.18,.37),rand(.23,.44)); grassMesh.setColorAt(i,grassColor);
    }
    grassMesh.computeBoundingSphere(); this.root.add(grassMesh);
    const gravel = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.5,0),M.rock,420);
    for(let i=0;i<420;i++){
      const z=rand(0,700), x=rand(-165,165), scale=rand(.25,1.3);
      _e.set(rand(-.3,.3),rand(0,6.28),rand(-.3,.3)); _q.setFromEuler(_e);
      _m.compose(_v.set(x,heightAt(x,z)-.06,z),_q,_s.set(scale,scale*.45,scale*.8)); gravel.setMatrixAt(i,_m);
    }
    gravel.computeBoundingSphere(); gravel.receiveShadow=true; this.root.add(gravel);
    // landing craft at the waterline
    this.lcs = [];
    for (const x of [-70, 0, 70]) { const s = makeShip('transport'); s.scale.setScalar(0.55); s.position.set(x + rand(-10, 10), -0.3, -28); s.rotation.y = rand(-0.1, 0.1); this.root.add(s); this.lcs.push(s); }
    for (let i = 0; i < 4; i++) { const s = makeShip(i % 2 ? 'destroyer' : 'cruiser'); s.position.set(rand(-500, 500), 0, rand(-900, -500)); s.rotation.y = rand(-1, 1); this.root.add(s); }
    // tank traps
    this.traps = [];
    const hh = new THREE.InstancedMesh(hedgehogGeo(), M.rust, 70);
    let k = 0;
    for (let i = 0; i < 70; i++) {
      const x = rand(-150, 150), z = rand(30, 330);
      if (Math.abs(x) < 8 && z < 60) continue;
      const y = heightAt(x, z);
      _e.set(0, rand(0, 6), 0); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s.set(1.3, 1.3, 1.3)); hh.setMatrixAt(k++, _m);
      this.traps.push({ x, z, r: 2.6, index:k-1, alive:true });
    }
    this.trapMesh=hh; hh.count = k; hh.castShadow = true; hh.receiveShadow = true; this.root.add(hh);
    // boulders on the flanks
    const rg = makeRockGeo(5.5, 2), rocks = new THREE.InstancedMesh(rg, M.rock, 40);
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 1 : -1, x = side * rand(140, 185), z = rand(20, 700), r = rand(3, 9);
      _e.set(rand(-0.2, 0.2), rand(0, 6), 0); _q.setFromEuler(_e); _m.compose(_v.set(x, heightAt(x, z) - r * 0.25, z), _q, _s.set(r, r * rand(0.8, 1.2), r)); rocks.setMatrixAt(i, _m);
    }
    rocks.castShadow = true; rocks.receiveShadow = true; this.root.add(rocks);
    // enemies
    this.targets = [];
    const pbx = [[-110, 345], [-40, 330], [40, 360], [115, 340], [-80, 520], [80, 540], [0, 600]];
    for (const [x, z] of pbx.slice(0, 5 + Math.min(2, lvl))) {
      const m = makePillbox(); const y = heightAt(x, z); m.position.set(x, y - 0.6, z); m.rotation.y = Math.PI + Math.atan2(x, 400) * 0.3; this.root.add(m);
      this.targets.push({ kind: 'pillbox', label: 'PILLBOX', m, pos: new THREE.Vector3(x, y + 2, z), r: 6, hp: 2, fireT: rand(2, 5), range: 330, alive: true });
    }
    for (let i = 0; i < 3 + lvl; i++) {
      const m = makeTank(true); const x = rand(-120, 120), z = rand(450, 680); m.position.set(x, heightAt(x, z), z); m.rotation.y = Math.PI; this.root.add(m);
      this.targets.push({ kind: 'tank', label: 'TANK', m, pos: new THREE.Vector3(x, 0, z), r: 4.5, hp: 2, fireT: rand(3, 6), range: 280, alive: true, yaw: Math.PI });
    }
    this.fort = makeFortress(); this.fort.position.set(0, FY, FZ); this.root.add(this.fort);
    this.fortT = { kind: 'fort', label: 'KUHN-LIN', m: this.fort, pos: new THREE.Vector3(0, FY + 12, FZ - 12), r: 38, hp: 18 + lvl * 4, max: 18 + lvl * 4, fireT: 6, range: 650, alive: true };
    this.targets.push(this.fortT);
    this.flag = this.fort.getObjectByName('flag'); this.flagBase = this.flag.geometry.attributes.position.array.slice();
    // player tank
    this.tank = makeTank(false); this.root.add(this.tank);
    this.shells = []; this.eshells = [];
    this.spawnTank(true);
    this.camPos = new THREE.Vector3(0, 12, -30); this.camLook = new THREE.Vector3();
    this.placeCamera(1);
    this.kills = 0; this.done = false;
  }
  start() { this.G.audio.engine('tank', 34, 'sawtooth', 200); this.G.hud.showBanner('TANKS ASHORE', 'TAKE THE BEACH', 1.8); }
  exit() { this.G.scene.remove(this.root); }
  spawnTank(first) {
    const lc = this.lcs[Math.floor(Math.random() * this.lcs.length)];
    this.pos = new THREE.Vector3(lc.position.x, 0, first ? 4 : 6); this.yaw = 0; this.speed = 0; this.hp = 3; this.cool = 0; this.dead = 0; this.turretYaw = 0; this.elev = 0.04; this.inv = 2;
    this.tank.visible = true;
  }
  placeCamera(k) {
    const G = this.G, f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _v.copy(this.pos).addScaledVector(f, -17); _v.y = Math.max(heightAt(_v.x, _v.z) + 3, this.pos.y + 7.5);
    this.camPos.lerp(_v, k);
    _w.copy(this.pos).addScaledVector(f, 22); _w.y = this.pos.y + 3;
    this.camLook.lerp(_w, k);
    G.camera.position.copy(this.camPos); G.camera.lookAt(this.camLook);
  }
  pickTarget() {
    let best = null, bestS = 1e9;
    const f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    for (const t of this.targets) {
      if (!t.alive) continue;
      _v.subVectors(t.pos, this.pos); const dist = Math.hypot(_v.x, _v.z);
      if (dist > (t.kind === 'fort' ? 520 : 420)) continue;
      const a = Math.acos(clamp((_v.x * f.x + _v.z * f.z) / dist, -1, 1));
      if (a > 0.45) continue;
      const score = a * 300 + dist;
      if (score < bestS) { bestS = score; best = t; }
    }
    return best;
  }
  destroyTrap(tr) {
    if(!tr.alive)return; tr.alive=false;
    const G=this.G,p=new THREE.Vector3(tr.x,heightAt(tr.x,tr.z)+.6,tr.z);
    this.trapMesh.setMatrixAt(tr.index,new THREE.Matrix4().makeScale(0,0,0));this.trapMesh.instanceMatrix.needsUpdate=true;
    G.fx.explosion(p,1.4);G.fx.scatterRubble(p,.55,4);G.audio.explosion(.42);G.addScore(40,p);
  }
  breakFortPart(name,x,z,s=3){
    const G=this.G,m=this.fort.getObjectByName(name);if(!m||!m.visible)return;
    m.visible=false;const p=new THREE.Vector3(x,heightAt(x,z)+3,z);
    G.fx.explosion(p,s);G.fx.scatterRubble(p,s,14);
  }
  damageTarget(t, at) {
    const G = this.G;
    t.hp--;
    if(t.kind==='fort'){const f=t.hp/t.max;if(f<=.76)this.breakFortPart('wall-left',-78,FZ+8);if(f<=.58)this.breakFortPart('wall-right',78,FZ+8);if(f<=.40)this.breakFortPart('tower-left',-40,FZ+2);if(f<=.22){this.breakFortPart('tower-right',40,FZ+2);this.fort.getObjectByName('flag').visible=false;this.fort.getObjectByName('flagpole').visible=false;}}
    G.fx.explosion(at, t.kind === 'fort' ? 2.6 : 1.6, { dark: 0.15 });
    G.audio.explosion(0.8);
    if (t.hp > 0) { G.addScore(t.kind === 'fort' ? 50 : 25, at); return; }
    t.alive = false; this.kills++;
    if (t.kind === 'pillbox') { G.addScore(300, at); G.fx.explosion(t.pos, 3); t.m.scale.set(1, 0.25, 1); t.m.rotation.z = 0.2; t.burn = 6; G.fx.scatterRubble(t.pos,1.9,14); }
    else if (t.kind === 'tank') { G.addScore(400, at); G.fx.explosion(t.pos, 2.5); t.m.userData.turret.rotation.z = 0.6; t.m.userData.turret.position.y += 0.6; t.burn = 8; }
    else if (t.kind === 'fort') this.destroyFortress();
  }
  destroyFortress() {
    const G = this.G;
    this.done = true;
    G.addScore(3000, this.fortT.pos);
    G.hud.showBanner('KUHN-LIN DESTROYED', 'VICTORY', 3);
    G.audio.engineStop('tank');
    let n = 0;
    const boom = () => {
      if(G.current!==this)return;
      n++;
      _v.set(rand(-60, 60), FY + rand(0, 25), FZ + rand(-20, 15));
      G.fx.explosion(_v, rand(3, 6)); G.fx.debrisBurst(_v, 12, 3); G.audio.explosion(1); G.shake(0.6);
      if(n===6){this.fort.getObjectByName('casemate').rotation.set(.4,.3,.5);this.fort.getObjectByName('casemate').position.y-=6;}
      if(n===10){this.breakFortPart('fort-core',0,FZ,5);this.fort.getObjectByName('fort-ports').visible=false;this.fort.getObjectByName('fort-sign').visible=false;this.fort.getObjectByName('casemate').visible=false;}
      if (n < 12) setTimeout(boom, rand(150, 420));
    };
    boom();
    this.fortBurn = 30;
    G.complete({ title: 'THE BEACH HEAD IS SECURE', bonus: 2000 + G.state.fleet * 300, lines: ['Targets destroyed <b>' + this.kills + '</b>', 'Tanks remaining <b>' + G.state.fleet + '</b>'], delay: 4500 });
  }
  enemyShoot(t) {
    const G = this.G;
    const from = t.kind === 'fort' ? new THREE.Vector3(0, FY + 30, FZ - 40) : t.pos.clone().setY(t.pos.y + (t.kind === 'tank' ? 2.2 : 1.5));
    const lead = this.pos.clone().addScaledVector(_d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.speed * 1.5);
    const errR = t.kind === 'fort' ? rand(5, 30) : rand(2, 14);
    const a = rand(0, 6.28);
    const target = lead.add(new THREE.Vector3(Math.cos(a) * errR, 0, Math.sin(a) * errR)); target.y = heightAt(target.x, target.z) + 1;
    const flight = t.kind === 'fort' ? 3.8 : clamp(from.distanceTo(target) / 140, 0.6, 3);
    const g = 9.8;
    const vel = new THREE.Vector3().subVectors(target, from).divideScalar(flight); vel.y += 0.5 * g * flight;
    this.eshells.push({ pos: from.clone(), vel, t: 0, big: t.kind === 'fort', whistled: false });
    _d.copy(vel).normalize();
    G.fx.muzzle(from, _d, t.kind === 'fort' ? 4 : 1.6);
    const dist = from.distanceTo(this.pos); G.audio.ok && G.audio._noise({ buf: 'brown', dur: 0.8, gain: 0.5 * Math.min(1, 120 / dist), f0: 600, f1: 80 });
  }
  hurtPlayer(at) {
    const G = this.G;
    if (this.dead || this.inv > 0 || !G.playing) return;
    this.hp--; G.shake(0.9); G.audio.clang();
    G.fx.explosion(at, 1.2);
    if (this.hp <= 0) {
      this.dead = 3; G.fx.explosion(this.pos.clone().setY(this.pos.y + 2), 3); G.fx.debrisBurst(this.pos, 16, 1.6); G.audio.explosion(1);
      this.tank.visible = false;
      G.loseShip('TANK DESTROYED');
    }
  }
  update(dt) {
    const G = this.G, inp = G.input, t = G.time;
    const playing = G.playing && !this.done;
    this.inv = Math.max(0, this.inv - dt);
    if (this.dead > 0) {
      this.dead -= dt;
      if (Math.random() < 0.6) G.fx.fire(this.pos.clone().setY(this.pos.y + 1.5), 1.5);
      if (this.dead <= 0 && G.state.fleet > 0) this.spawnTank(false);
    } else {
      // drive
      const thr = playing ? inp.stick.y : 0, steer = playing ? -inp.stick.x : 0;
      this.speed = damp(this.speed, thr * (thr > 0 ? 13 : 6), 1.6, dt);
      this.yaw += steer * (0.9 + Math.abs(this.speed) * 0.02) * dt * (this.speed < -0.5 ? -1 : 1);
      const f = _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const nx = this.pos.x + f.x * this.speed * dt, nz = this.pos.z + f.z * this.speed * dt;
      let blocked = nx < -175 || nx > 175 || nz < 0 || nz > FZ - 70;
      for (const tr of this.traps) if (tr.alive && (nx - tr.x) ** 2 + (nz - tr.z) ** 2 < tr.r * tr.r) { blocked = true; break; }
      for (const tg of this.targets) if (tg.kind !== 'fort' && (nx - tg.pos.x) ** 2 + (nz - tg.pos.z) ** 2 < (tg.r + 1.5) ** 2) { blocked = true; break; }
      if (blocked) this.speed *= -0.2; else { this.pos.x = nx; this.pos.z = nz; }
      this.pos.y = heightAt(this.pos.x, this.pos.z);
      // align to slope
      const hF = heightAt(this.pos.x + f.x * 3, this.pos.z + f.z * 3), hB = heightAt(this.pos.x - f.x * 3, this.pos.z - f.z * 3);
      const hR = heightAt(this.pos.x + f.z * 1.8, this.pos.z - f.x * 1.8), hL = heightAt(this.pos.x - f.z * 1.8, this.pos.z + f.x * 1.8);
      const tk = this.tank;
      tk.position.copy(this.pos); tk.rotation.set(0, 0, 0); tk.rotation.order = 'YXZ';
      tk.rotation.y = this.yaw; tk.rotation.x = -Math.atan2(hF - hB, 6); tk.rotation.z = Math.atan2(hR - hL, 3.6);
      tk.visible = this.inv <= 0 || Math.floor(t * 10) % 2 === 0;
      if (Math.abs(this.speed) > 1 && Math.random() < 0.5) {
        const v = 0.55;
        for (const sx of [-1.8, 1.8]) G.fx.smoke.emit({ x: this.pos.x + f.z * sx - f.x * 3, y: this.pos.y + 0.3, z: this.pos.z - f.x * sx - f.z * 3, vx: rand(-1, 1), vy: rand(0.5, 2), vz: rand(-1, 1), drag: 1, life: rand(1, 2), s0: 1, s1: 4, c0: [v, v * 0.92, v * 0.78, 0.35], c1: [v, v, v, 0] });
      }
      G.audio.engineSet('tank', 0.5, 0.8 + Math.abs(this.speed) / 14);
      // turret auto-lay
      const tgt = this.pickTarget();
      this.lock = tgt;
      let wantYaw = 0, wantElev = 0.03;
      if (tgt) {
        _v.subVectors(tgt.pos, this.pos);
        wantYaw = Math.atan2(_v.x, _v.z) - this.yaw;
        while (wantYaw > Math.PI) wantYaw -= Math.PI * 2; while (wantYaw < -Math.PI) wantYaw += Math.PI * 2;
        const x = Math.hypot(_v.x, _v.z), y = tgt.pos.y - (this.pos.y + 2.2), v = 150, g = 9.8;
        const disc = v ** 4 - g * (g * x * x + 2 * y * v * v);
        wantElev = disc > 0 ? Math.atan((v * v - Math.sqrt(disc)) / (g * x)) : 0.6;
        wantElev += tk.rotation.x;
      }
      this.turretYaw = damp(this.turretYaw, wantYaw, 5, dt); this.elev = damp(this.elev, wantElev, 6, dt);
      tk.userData.turret.rotation.y = this.turretYaw; tk.userData.barrel.rotation.x = -this.elev;
      // fire
      this.cool -= dt;
      if (playing && inp.fire && this.cool <= 0) {
        this.cool = 1.1;
        const mz = tk.userData.muzzle.getWorldPosition(new THREE.Vector3());
        const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(tk.userData.barrel.getWorldQuaternion(_q)).normalize();
        this.shells.push({ pos: mz.clone(), prev: mz.clone(), vel: dir.clone().multiplyScalar(150), t: 0 });
        G.fx.muzzle(mz, dir, 1.8); G.audio.bigGun(); G.shake(0.35);
        tk.userData.barrel.position.z = 1.2;
        G.fx.dirt(this.pos.clone().addScaledVector(dir, 4), 0.5);
      }
      tk.userData.barrel.position.z = damp(tk.userData.barrel.position.z, 1.6, 6, dt);
    }
    // player shells
    this.shells = this.shells.filter((s) => {
      s.prev.copy(s.pos); s.vel.y -= 9.8 * dt; s.pos.addScaledVector(s.vel, dt); s.t += dt;
      G.fx.glowDot(s.pos, 1.4, 0.05);
      for (const tg of this.targets) {
        if (!tg.alive) continue;
        if (tg.kind === 'fort') {
          const lx = s.pos.x, lz = s.pos.z - FZ, ly = s.pos.y - FY;
          if (Math.abs(lx) < 120 && lz > -18 && lz < 20 && ly < 34 && ly > -2) { this.damageTarget(tg, s.pos.clone()); return false; }
        } else if (s.pos.distanceTo(tg.pos) < tg.r) { this.damageTarget(tg, s.pos.clone()); return false; }
      }
      for(const tr of this.traps){if(!tr.alive)continue;const p=new THREE.Vector3(tr.x,heightAt(tr.x,tr.z)+1,tr.z);const delta=s.pos.clone().sub(s.prev);const u=clamp(p.clone().sub(s.prev).dot(delta)/Math.max(delta.lengthSq(),.001),0,1);if(s.prev.clone().addScaledVector(delta,u).distanceTo(p)<2.2){this.destroyTrap(tr);return false;}}
      const gh = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y < gh) {
        s.pos.y = gh;
        for(const tr of this.traps)if(tr.alive&&Math.hypot(s.pos.x-tr.x,s.pos.z-tr.z)<4)this.destroyTrap(tr);
        if (gh < 0.3) G.fx.splash(s.pos, 1); else { G.fx.dirt(s.pos, 1); G.fx.explosion(s.pos, 0.6, { debris: false, dark: 0.2 }); }
        G.audio.explosion(Math.min(0.5, 60 / s.pos.distanceTo(this.pos)));
        for (const tg of this.targets) if (tg.alive && tg.kind !== 'fort' && s.pos.distanceTo(tg.pos) < tg.r + 3) { this.damageTarget(tg, s.pos.clone()); break; }
        return false;
      }
      return s.t < 6;
    });
    // enemies
    for (const tg of this.targets) {
      if (!tg.alive) { if (tg.burn > 0) { tg.burn -= dt * 0.2; if (Math.random() < 0.5) G.fx.fire(tg.pos, 1.3); } continue; }
      const d = Math.hypot(tg.pos.x - this.pos.x, tg.pos.z - this.pos.z);
      if (tg.kind === 'tank') {
        const m = tg.m;
        if (d < 320 && d > 60 && G.playing) {
          const want = Math.atan2(this.pos.x - tg.pos.x, this.pos.z - tg.pos.z);
          let dy = want - tg.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          tg.yaw += clamp(dy, -0.5 * dt, 0.5 * dt);
          const sp = 3.5;
          const nx = tg.pos.x + Math.sin(tg.yaw) * sp * dt, nz = tg.pos.z + Math.cos(tg.yaw) * sp * dt;
          if (nz > 380) { tg.pos.x = nx; tg.pos.z = nz; }
        }
        tg.pos.y = heightAt(tg.pos.x, tg.pos.z) + 1.5;
        m.position.set(tg.pos.x, tg.pos.y - 1.5, tg.pos.z); m.rotation.y = tg.yaw;
        m.userData.turret.rotation.y = Math.atan2(this.pos.x - tg.pos.x, this.pos.z - tg.pos.z) - tg.yaw;
      }
      if (tg.kind === 'fort') {
        const tt = t * 2; const a = this.flag.geometry.attributes.position; const b = this.flagBase;
        for (let i = 0; i < a.count; i++) { const x = b[i * 3]; a.setZ(i, Math.sin(x * 0.9 + tt) * 0.4 * (x + 3.5) / 7); }
        a.needsUpdate = true;
      }
      if (G.playing && !this.done && this.dead <= 0 && d < tg.range) {
        tg.fireT -= dt;
        if (tg.fireT <= 0) { tg.fireT = tg.kind === 'fort' ? rand(5, 8) : rand(3.5, 6) - G.state.level * 0.4; this.enemyShoot(tg); }
      }
    }
    if (this.fortBurn > 0) { this.fortBurn -= dt; for (let i = 0; i < 2; i++) G.fx.fire(_v.set(rand(-50, 50), FY + rand(4, 22), FZ + rand(-15, 10)), 4); }
    // enemy shells
    this.eshells = this.eshells.filter((s) => {
      s.vel.y -= 9.8 * dt; s.pos.addScaledVector(s.vel, dt); s.t += dt;
      G.fx.glowDot(s.pos, s.big ? 3 : 1.4, 0.05);
      if (s.big && !s.whistled && s.vel.y < 0) { s.whistled = true; G.audio.whistle(1.6, 0.12); }
      const gh = heightAt(s.pos.x, s.pos.z);
      if (s.pos.y < gh || s.t > 8) {
        s.pos.y = Math.max(gh, s.pos.y);
        if (gh < 0.3) G.fx.splash(s.pos, s.big ? 2.5 : 1); else G.fx.dirt(s.pos, s.big ? 2 : 1);
        G.fx.explosion(s.pos, s.big ? 1.8 : 0.8, { debris: false, dark: 0.18 });
        const d = s.pos.distanceTo(this.pos);
        G.audio.explosion(Math.min(1, 80 / d));
        if (d < (s.big ? 10 : 5)) this.hurtPlayer(s.pos.clone());
        else if (d < 25) G.shake(0.3);
        return false;
      }
      return true;
    });
    // HUD
    const hud = G.hud; hud.markersBegin();
    if (this.lock && this.dead <= 0) {
      const sc = G.toScreen(this.lock.pos);
      if (!sc.behind) hud.marker('lock', sc.x, sc.y, 0, this.lock.label + (this.lock.kind === 'fort' ? '' : ' ' + '▮'.repeat(this.lock.hp)));
    }
    hud.markersEnd();
    const dist = Math.max(0, Math.round(FZ - this.pos.z));
    hud.setInfo('ARMOUR ' + '▮'.repeat(Math.max(0, this.hp)) + '▯'.repeat(3 - Math.max(0, this.hp)) + ' · KUHN-LIN ' + dist + ' m · ' + (this.cool > 0 ? 'LOADING' : 'READY'));
    if (dist < 560 || this.fortT.hp < this.fortT.max) hud.setBar(this.fortT.hp / this.fortT.max, 'KUHN-LIN ' + Math.round((this.fortT.hp / this.fortT.max) * 100) + '%');
    else hud.setBar(clamp(this.pos.z / (FZ - 70), 0, 1), 'ADVANCE');
    G.env.follow(this.pos, 80);
    this.placeCamera(1 - Math.exp(-5 * dt));
  }
  debug() { return { pos: [Math.round(this.pos.x), Math.round(this.pos.z)], hp: this.hp, targets: this.targets.filter((t) => t.alive).length }; }
}
