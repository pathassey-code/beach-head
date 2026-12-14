// GPU point-sprite particles (fire, smoke, spray), tracers, debris and flash lights
import * as THREE from 'three';
import { rand } from './util.js?v=3';

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 30;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 18 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    const v = 200 + Math.floor(Math.random() * 55);
    gr.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',0.32)');
    gr.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
}

const VS = [
  'attribute float size; attribute vec4 rgba; attribute float rot;',
  'uniform float scale; uniform float fogDensity;',
  'varying vec4 vC; varying float vR; varying float vFog;',
  'void main(){ vC = rgba; vR = rot; vec4 mv = modelViewMatrix * vec4(position,1.0);',
  '  float d = -mv.z; vFog = 1.0 - exp(-fogDensity*fogDensity*d*d);',
  '  gl_PointSize = min(size * scale / max(d, 0.5), 900.0); gl_Position = projectionMatrix * mv; }',
].join('\n');
const FS = (additive) => [
  'uniform sampler2D map; uniform vec3 fogColor; uniform float light;',
  'varying vec4 vC; varying float vR; varying float vFog;',
  'void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = mat2(c,-s,s,c)*p;',
  '  vec4 t = texture2D(map, p + 0.5); if (t.a < 0.004) discard;',
  additive
    ? '  gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a * (1.0 - vFog));'
    : '  vec3 col = mix(vC.rgb * t.rgb * light, fogColor, vFog); gl_FragColor = vec4(col, vC.a * t.a);',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}',
].join('\n');

class Particles {
  constructor(max, additive, map) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.rot = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4); this.c1 = new Float32Array(max * 4);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.spin = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos); geo.setAttribute('rgba', this.aCol); geo.setAttribute('size', this.aSize); geo.setAttribute('rot', this.aRot);
    geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 500 }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, light: { value: 1 } },
      vertexShader: VS, fragmentShader: FS(additive), transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 4 : 3;
    this.geo = geo;
  }
  emit(o) {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx || 0; this.vel[i3 + 1] = o.vy || 0; this.vel[i3 + 2] = o.vz || 0;
    this.life[i] = 0; this.maxLife[i] = o.life || 1;
    this.s0[i] = o.s0 || 1; this.s1[i] = o.s1 == null ? this.s0[i] : o.s1;
    const c0 = o.c0 || [1, 1, 1, 1], c1 = o.c1 || [c0[0], c0[1], c0[2], 0];
    for (let k = 0; k < 4; k++) { this.c0[i4 + k] = c0[k]; this.c1[i4 + k] = c1[k]; }
    this.drag[i] = o.drag || 0; this.grav[i] = o.grav || 0; this.spin[i] = o.spin == null ? rand(-1, 1) : o.spin;
    this.rot[i] = Math.random() * 6.28;
    this.size[i] = this.s0[i];
  }
  update(dt) {
    let n = this.n;
    for (let i = 0; i < n; i++) {
      this.life[i] += dt;
      if (this.life[i] >= this.maxLife[i]) { n--; this.copy(n, i); i--; continue; }
      const i3 = i * 3, i4 = i * 4, t = this.life[i] / this.maxLife[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const e = 1 - (1 - t) * (1 - t);
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * e;
      for (let k = 0; k < 4; k++) this.col[i4 + k] = this.c0[i4 + k] + (this.c1[i4 + k] - this.c0[i4 + k]) * t;
      this.col[i4 + 3] *= Math.min(1, t * 12);
      this.rot[i] += this.spin[i] * dt;
    }
    this.n = n;
    this.geo.setDrawRange(0, n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aRot.needsUpdate = true;
  }
  copy(from, to) {
    if (from === to) return;
    const f3 = from * 3, t3 = to * 3, f4 = from * 4, t4 = to * 4;
    for (let k = 0; k < 3; k++) { this.pos[t3 + k] = this.pos[f3 + k]; this.vel[t3 + k] = this.vel[f3 + k]; }
    for (let k = 0; k < 4; k++) { this.col[t4 + k] = this.col[f4 + k]; this.c0[t4 + k] = this.c0[f4 + k]; this.c1[t4 + k] = this.c1[f4 + k]; }
    this.life[to] = this.life[from]; this.maxLife[to] = this.maxLife[from]; this.size[to] = this.size[from]; this.rot[to] = this.rot[from];
    this.s0[to] = this.s0[from]; this.s1[to] = this.s1[from]; this.drag[to] = this.drag[from]; this.grav[to] = this.grav[from]; this.spin[to] = this.spin[from];
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _z = new THREE.Vector3(0, 0, 1);

export class Fx {
  constructor(G) {
    this.G = G;
    const puff = puffTexture();
    this.glow = new Particles(1800, true, puff);
    this.smoke = new Particles(2600, false, puff);
    G.scene.add(this.glow.points, this.smoke.points);
    // tracers: instanced glowing streaks
    const tg = new THREE.BoxGeometry(0.22, 0.22, 1);
    this.tracerMeshes = {
      yellow: new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.35), toneMapped: false, fog: false }), 400),
      red: new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.25, 0.12), toneMapped: false, fog: false }), 200),
    };
    for (const k in this.tracerMeshes) { const m = this.tracerMeshes[k]; m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.scene.add(m); m.userData.n = 0; }
    // debris
    this.debrisMax = 160;
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2c2a26, roughness: 0.7, metalness: 0.5 }), this.debrisMax);
    this.debris.count = 0; this.debris.frustumCulled = false; this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debris.castShadow = false;
    this.deb = [];
    G.scene.add(this.debris);
    // flash lights (fixed count so shaders never recompile)
    this.lights = [];
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffa050, 0, 160, 1.6); G.scene.add(l); this.lights.push({ l, t: 0, d: 1, i: 0 }); }
    this.li = 0;
    this.shake = 0;
    this.blasts = [];
    const ringGeo = new THREE.RingGeometry(.70,1,48);
    for(let i=0;i<8;i++){
      const mat=new THREE.MeshBasicMaterial({color:0xffe6bc,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(ringGeo,mat);mesh.rotation.x=-Math.PI/2;mesh.visible=false;mesh.renderOrder=2;
      G.scene.add(mesh);this.blasts.push({mesh,t:1,d:1,s:1});
    }
    this.blastIndex=0;
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');const grad=ctx.createRadialGradient(64,64,5,64,64,62);
    grad.addColorStop(0,'rgba(19,15,12,.9)');grad.addColorStop(.28,'rgba(32,23,17,.8)');grad.addColorStop(.68,'rgba(47,32,22,.45)');grad.addColorStop(1,'rgba(52,37,25,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
    const marksMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const marksGeo=new THREE.PlaneGeometry(1,1);marksGeo.rotateX(-Math.PI/2);
    this.marks=new THREE.InstancedMesh(marksGeo,marksMat,96);this.marks.count=0;this.marks.frustumCulled=false;this.marks.renderOrder=1;G.scene.add(this.marks);this.markIndex=0;
    this.rubble=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0x777267,roughness:.98}),160);
    this.rubble.count=0;this.rubble.frustumCulled=false;G.scene.add(this.rubble);this.rubbleIndex=0;
  }
  resize(h, fov) {
    const s = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    this.glow.mat.uniforms.scale.value = s; this.smoke.mat.uniforms.scale.value = s;
  }
  clear() {
    this.glow.clear(); this.smoke.clear(); this.deb.length = 0; this.debris.count = 0;
    for (const L of this.lights) { L.t = L.d; L.l.intensity = 0; }
    for(const b of this.blasts){b.mesh.visible=false;b.t=b.d;} this.marks.count=0;this.markIndex=0;this.rubble.count=0;this.rubbleIndex=0;
  }
  flash(p, intensity = 60, dur = 0.25, color = 0xffa050, dist = 160) {
    const L = this.lights[this.li++ % this.lights.length];
    L.l.position.copy(p); L.l.color.setHex(color); L.l.distance = dist; L.i = intensity; L.t = 0; L.d = dur;
  }
  tracer(p, dir, len = 8, color = 'yellow', width = 1) {
    const m = this.tracerMeshes[color]; const i = m.userData.n; if (i >= m.instanceMatrix.count) return;
    _q.setFromUnitVectors(_z, dir); _s.set(width, width, len); _v.copy(p).addScaledVector(dir, -len * 0.5);
    _m.compose(_v, _q, _s); m.setMatrixAt(i, _m); m.userData.n = i + 1;
  }
  shockwave(p,s,water=false) {
    const b=this.blasts[this.blastIndex++%this.blasts.length];
    b.mesh.position.copy(p); b.mesh.position.y+=.22;b.mesh.scale.setScalar(Math.max(.5,s));b.mesh.visible=true;
    b.mesh.material.color.setHex(water?0xc2e7ec:0xffd5a3);b.t=0;b.d=water?1.2:.62;b.s=s;
  }
  scorch(p,s=1) {
    if(!this.G.groundHeight)return;
    const h=this.G.groundHeight(p.x,p.z);if(h<.5||Math.abs(h-p.y)>3)return;
    const m=this.marks,i=this.markIndex++%96;
    const pos=new THREE.Vector3(p.x,h+.10,p.z);
    const eps=.7, dx=(this.G.groundHeight(p.x+eps,p.z)-this.G.groundHeight(p.x-eps,p.z))/(2*eps),dz=(this.G.groundHeight(p.x,p.z+eps)-this.G.groundHeight(p.x,p.z-eps))/(2*eps);
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(-dx,1,-dz).normalize());
    m.setMatrixAt(i,new THREE.Matrix4().compose(pos,q,new THREE.Vector3(4*s,1,3.8*s)));m.count=Math.min(96,this.markIndex);m.instanceMatrix.needsUpdate=true;
  }
  scatterRubble(p,s=1,n=10) {
    if(!this.G.groundHeight)return;
    for(let j=0;j<n;j++){
      const x=p.x+rand(-3,3)*s,z=p.z+rand(-3,3)*s;
      const pos=new THREE.Vector3(x,this.G.groundHeight(x,z)+.23*s,z);
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-.4,.4),rand(0,6.28),rand(-.4,.4)));
      this.rubble.setMatrixAt(this.rubbleIndex++%160,new THREE.Matrix4().compose(pos,q,new THREE.Vector3(rand(.3,.95)*s,rand(.16,.4)*s,rand(.3,.9)*s)));
    }
    this.rubble.count=Math.min(160,this.rubbleIndex);this.rubble.instanceMatrix.needsUpdate=true;
  }
  explosion(p, s = 1, opt = {}) {
    if(s>=1.5){
      const ground=this.G.groundHeight?this.G.groundHeight(p.x,p.z):0;
      if(Math.abs(p.y-ground)<Math.max(3,s*2))this.shockwave(new THREE.Vector3(p.x,Math.max(0,ground),p.z),s,ground<=.5);
      const intensity=Math.min(s,4);
      for(let j=0;j<5;j++)this.glow.emit({x:p.x+rand(-1,1)*s,y:p.y+rand(0,1)*s,z:p.z+rand(-1,1)*s,vy:rand(2,8)*s,drag:4,life:rand(.16,.40),s0:4*intensity,s1:12*intensity,c0:[3.5,2.1,.85,1],c1:[1.4,.28,.05,0]});
    }
    if(this.G.groundHeight)this.scorch(p,s);
    const n = Math.round((this.G.isMobile?14:20) * Math.min(2, s));
    for (let i = 0; i < n; i++) {
      this.glow.emit({ x: p.x + rand(-1, 1) * s, y: p.y + rand(-0.5, 1) * s, z: p.z + rand(-1, 1) * s,
        vx: rand(-9, 9) * s, vy: rand(-2, 12) * s, vz: rand(-9, 9) * s, drag: 3, life: rand(0.5, 1.1),
        s0: 3 * s, s1: rand(9, 16) * s, c0: [1.6, 0.85, 0.35, 0.9], c1: [0.9, 0.2, 0.05, 0] });
    }
    for (let i = 0; i < n * 1.4; i++) {
      this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-40, 40) * s, vy: rand(5, 45) * s, vz: rand(-40, 40) * s, grav: 30, drag: 0.6,
        life: rand(0.4, 1.2), s0: 0.6 * s, s1: 0.2 * s, c0: [2, 1.3, 0.6, 1], c1: [1, 0.3, 0.05, 0] });
    }
    const dark = opt.dark == null ? 0.12 : opt.dark;
    for (let i = 0; i < n; i++) {
      const v = dark + rand(0, 0.08);
      this.smoke.emit({ x: p.x + rand(-1.5, 1.5) * s, y: p.y + rand(0, 2) * s, z: p.z + rand(-1.5, 1.5) * s,
        vx: rand(-4, 4) * s, vy: rand(2, 9) * s, vz: rand(-4, 4) * s, drag: 0.8, grav: -0.6, life: rand(2.5, 5),
        s0: 4 * s, s1: rand(16, 28) * s, c0: [v, v * 0.97, v * 0.95, 0.75], c1: [v + 0.15, v + 0.15, v + 0.15, 0] });
    }
    if (opt.debris !== false) this.debrisBurst(p, Math.round(8 * Math.min(2, s)), s);
    this.flash(_v.copy(p).add(new THREE.Vector3(0, 2 * s, 0)), 100 * s, 0.52, 0xffb468, 150 * s);
  }
  flak(p) {
    for (let i = 0; i < 6; i++) this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-14, 14), vy: rand(-14, 14), vz: rand(-14, 14), drag: 5, life: rand(0.15, 0.35), s0: 3, s1: 8, c0: [2, 1.2, 0.5, 1], c1: [1, 0.4, 0.1, 0] });
    for (let i = 0; i < 9; i++) {
      const v = rand(0.05, 0.12);
      this.smoke.emit({ x: p.x + rand(-1.5, 1.5), y: p.y + rand(-1.5, 1.5), z: p.z + rand(-1.5, 1.5), vx: rand(-5, 5), vy: rand(-5, 5), vz: rand(-5, 5), drag: 1.6,
        life: rand(3.5, 6), s0: 5, s1: rand(16, 24), c0: [v, v, v, 0.92], c1: [v + 0.2, v + 0.2, v + 0.2, 0] });
    }
  }
  splash(p, s = 1) {
    if(s>=1.2)this.shockwave(new THREE.Vector3(p.x,.08,p.z),s,true);
    const n = Math.round(22 * Math.min(2.5, s));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = rand(0, 1.2) * s;
      this.smoke.emit({ x: p.x + Math.cos(a) * r, y: 0.3, z: p.z + Math.sin(a) * r, vx: Math.cos(a) * rand(1, 5) * s, vy: rand(10, 22) * Math.sqrt(s) * (1 - r / (1.4 * s)) + 4, vz: Math.sin(a) * rand(1, 5) * s,
        grav: 14, drag: 0.4, life: rand(1.6, 2.8), s0: 2 * s, s1: rand(5, 9) * s, c0: [0.95, 0.97, 1, 0.8], c1: [1, 1, 1, 0] });
    }
    for (let i = 0; i < n * 0.6; i++) {
      this.smoke.emit({ x: p.x + rand(-2, 2) * s, y: 0.5, z: p.z + rand(-2, 2) * s, vx: rand(-4, 4) * s, vy: rand(0.5, 3), vz: rand(-4, 4) * s, drag: 0.6,
        life: rand(2.5, 4), s0: 3 * s, s1: rand(9, 14) * s, c0: [0.9, 0.93, 0.95, 0.5], c1: [1, 1, 1, 0] });
    }
  }
  dirt(p, s = 1) {
    for (let i = 0; i < 16 * s; i++) {
      const v = rand(0.25, 0.4);
      this.smoke.emit({ x: p.x + rand(-1, 1), y: p.y, z: p.z + rand(-1, 1), vx: rand(-6, 6) * s, vy: rand(6, 20) * s, vz: rand(-6, 6) * s, grav: 12, drag: 0.7,
        life: rand(1.5, 3.2), s0: 2 * s, s1: rand(6, 10) * s, c0: [v * 1.1, v, v * 0.8, 0.85], c1: [v * 1.3, v * 1.2, v, 0] });
    }
  }
  muzzle(p, dir, s = 1) {
    for (let i = 0; i < 6; i++) {
      const k = rand(0.5, 3) * s;
      this.glow.emit({ x: p.x + dir.x * k, y: p.y + dir.y * k, z: p.z + dir.z * k, vx: dir.x * rand(5, 25) * s, vy: dir.y * rand(5, 25) * s, vz: dir.z * rand(5, 25) * s,
        drag: 8, life: rand(0.05, 0.12), s0: 1.2 * s, s1: 2.6 * s, c0: [2.4, 1.6, 0.7, 1], c1: [1.5, 0.5, 0.1, 0] });
    }
    for (let i = 0; i < 3; i++) {
      this.smoke.emit({ x: p.x + dir.x * 2 * s, y: p.y + dir.y * 2 * s, z: p.z + dir.z * 2 * s, vx: dir.x * 6 * s + rand(-1, 1), vy: dir.y * 6 * s + rand(0.5, 2), vz: dir.z * 6 * s + rand(-1, 1),
        drag: 2.2, life: rand(0.8, 1.6), s0: 0.8 * s, s1: 4 * s, c0: [0.55, 0.53, 0.5, 0.35], c1: [0.7, 0.7, 0.7, 0] });
    }
    this.flash(_v.copy(p).addScaledVector(dir, 2 * s), 25 * s, 0.07, 0xffb060, 40 * s);
  }
  fire(p, s = 1) {
    this.glow.emit({ x: p.x + rand(-1, 1) * s, y: p.y, z: p.z + rand(-1, 1) * s, vx: rand(-1, 1), vy: rand(3, 7) * s, vz: rand(-1, 1), drag: 1, life: rand(0.4, 0.8),
      s0: 2.5 * s, s1: 0.8 * s, c0: [1.8, 0.75, 0.25, 0.85], c1: [1, 0.25, 0.05, 0] });
    if (Math.random() < 0.6) {
      const v = rand(0.06, 0.14);
      this.smoke.emit({ x: p.x, y: p.y + 2 * s, z: p.z, vx: rand(-1, 1), vy: rand(4, 8) * s, vz: rand(-1, 1), drag: 0.3, grav: -0.5, life: rand(3, 6),
        s0: 3 * s, s1: rand(14, 24) * s, c0: [v, v, v, 0.7], c1: [v + 0.12, v + 0.12, v + 0.12, 0] });
    }
  }
  trail(p, s = 1) {
    const v = rand(0.08, 0.16);
    this.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-0.5, 0.5), vy: rand(0, 1), vz: rand(-0.5, 0.5), drag: 0.5, life: rand(2, 3.5), s0: 1.5 * s, s1: rand(5, 8) * s, c0: [v, v, v, 0.8], c1: [v + 0.2, v + 0.2, v + 0.2, 0] });
    this.glow.emit({ x: p.x, y: p.y, z: p.z, life: 0.15, s0: 2 * s, s1: 1 * s, c0: [1.8, 0.8, 0.3, 0.9], c1: [1, 0.3, 0.05, 0] });
  }
  wake(p, s = 1, spread = 1) {
    this.smoke.emit({ x: p.x + rand(-0.6, 0.6) * s, y: 0.25, z: p.z + rand(-0.6, 0.6) * s, vx: rand(-1.5, 1.5) * spread, vy: rand(0, 0.4), vz: rand(-1.5, 1.5) * spread, drag: 0.5,
      life: rand(2.5, 4.5), s0: 1.2 * s, s1: rand(3.5, 6) * s, c0: [0.92, 0.95, 0.97, 0.55], c1: [1, 1, 1, 0] });
  }
  glowDot(p, s = 2, life = 0.08) {
    this.glow.emit({ x: p.x, y: p.y, z: p.z, life, s0: s, s1: s * 0.5, c0: [2, 1.4, 0.7, 1], c1: [1, 0.4, 0.1, 0] });
  }
  debrisBurst(p, n, s = 1) {
    for (let i = 0; i < n && this.deb.length < this.debrisMax; i++) {
      this.deb.push({ p: p.clone(), v: new THREE.Vector3(rand(-18, 18), rand(8, 30), rand(-18, 18)).multiplyScalar(Math.sqrt(s)),
        r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)), w: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)),
        sc: new THREE.Vector3(rand(0.3, 1.4), rand(0.15, 0.5), rand(0.3, 1.0)).multiplyScalar(s), t: 0, smoke: Math.random() < 0.4 });
    }
  }
  update(dt) {
    const fog = this.G.scene.fog;
    for (const ps of [this.glow, this.smoke]) {
      if (fog) { ps.mat.uniforms.fogColor.value.copy(fog.color); ps.mat.uniforms.fogDensity.value = fog.density; }
      ps.mat.uniforms.light.value = this.G.env.preset ? Math.min(1.1, 0.55 + this.G.env.preset.hemi * 0.8) : 1;
      ps.update(dt);
    }
    for(const b of this.blasts){if(!b.mesh.visible)continue;b.t+=dt;const f=b.t/b.d;if(f>=1){b.mesh.visible=false;continue;}b.mesh.scale.setScalar(b.s*(1+12*f));b.mesh.material.opacity=.52*(1-f)**2;}
    // debris physics
    let k = 0;
    for (let i = 0; i < this.deb.length; i++) {
      const d = this.deb[i]; d.t += dt; d.v.y -= 25 * dt; d.p.addScaledVector(d.v, dt);
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      const ground = this.G.groundHeight ? this.G.groundHeight(d.p.x, d.p.z) : 0;
      if (d.p.y < ground || d.t > 6) { if (d.p.y < 0.5 && ground <= 0) this.smoke.emit({ x: d.p.x, y: 0.3, z: d.p.z, vy: 3, life: 1, s0: 1, s1: 3, c0: [0.9, 0.95, 1, 0.6] }); continue; }
      if (d.smoke && Math.random() < 0.5) this.smoke.emit({ x: d.p.x, y: d.p.y, z: d.p.z, life: 1.2, s0: 0.8, s1: 2.5, c0: [0.1, 0.1, 0.1, 0.6], c1: [0.3, 0.3, 0.3, 0] });
      _q.setFromEuler(d.r); _m.compose(d.p, _q, d.sc); this.debris.setMatrixAt(k, _m);
      this.deb[k++] = d;
    }
    this.deb.length = k; this.debris.count = k; this.debris.instanceMatrix.needsUpdate = true;
    for (const L of this.lights) { L.t += dt; L.l.intensity = L.t < L.d ? L.i * (1 - L.t / L.d) : 0; }
    for (const key in this.tracerMeshes) { const m = this.tracerMeshes[key]; m.count = m.userData.n; m.instanceMatrix.needsUpdate = true; m.userData.n = 0; }
  }
}
