// Procedural PBR models: aircraft, warships, tanks, mines, torpedoes, guns, rocks, bunkers, the fortress Kuhn-Lin
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/BufferGeometryUtils.js';
import { fbm3 } from './util.js?v=3';

const tl = new THREE.TextureLoader();
const cache = {};
function tex(name, repeat = 1, srgb = false) {
  const key = name + '|' + repeat;
  if (cache[key]) return cache[key];
  let base = cache[name];
  if (!base) {
    base = tl.load('assets/tex/' + name);
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 4;
    if (srgb) base.colorSpace = THREE.SRGBColorSpace;
    cache[name] = base;
  }
  let t = base;
  if (repeat !== 1) { t = base.clone(); t.repeat.set(repeat, repeat); t.needsUpdate = true; }
  cache[key] = t;
  return t;
}

function camoTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6b6f55'; g.fillRect(0, 0, 256, 256);
  const cols = ['#4f5640', '#7d7a5c', '#5c5a45', '#3f4535'];
  for (let i = 0; i < 70; i++) {
    g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.8;
    g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 6 + Math.random() * 16, Math.random() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 0.25; g.strokeStyle = '#222'; g.lineWidth = 1;
  for (let y = 0; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x < 256; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8f887a'; g.fillRect(0, 0, 512, 128);
  g.font = 'bold 84px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(30,20,15,0.85)'; g.fillText(text, 256, 68);
  for (let i = 0; i < 1600; i++) { g.fillStyle = 'rgba(143,136,122,' + Math.random() * 0.6 + ')'; g.fillRect(Math.random() * 512, Math.random() * 128, 2 + Math.random() * 4, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const M = {};
export function initMaterials() {
  const mpN = tex('metal_plate_nor_gl.jpg', 2), mpA = tex('metal_plate_arm.jpg', 2);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  M.shipGrey = std({ color: 0x8a949a, roughness: 0.8, metalness: 0.3, normalMap: mpN, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: mpA });
  M.shipGrey2 = std({ color: 0x6f797f, roughness: 0.75, metalness: 0.35, normalMap: mpN, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: mpA });
  M.enemyGrey = std({ color: 0x5a5c58, roughness: 0.8, metalness: 0.3, normalMap: mpN, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: mpA });
  M.deck = std({ color: 0x5d564c, roughness: 0.9, metalness: 0.1, normalMap: mpN, normalScale: new THREE.Vector2(0.3, 0.3) });
  M.redHull = std({ color: 0x6b2620, roughness: 0.7, metalness: 0.2 });
  M.gunMetal = std({ color: 0x2b3034, roughness: 0.4, metalness: 0.85, normalMap: mpN, normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: mpA });
  M.darkMetal = std({ color: 0x1c1f21, roughness: 0.5, metalness: 0.7 });
  M.olive = std({ color: 0x4e5530, roughness: 0.75, metalness: 0.3, normalMap: mpN, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: mpA });
  M.enemyTank = std({ color: 0x5d5a4e, roughness: 0.75, metalness: 0.3, normalMap: mpN, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: mpA });
  M.rubber = std({ color: 0x1d1c1a, roughness: 0.95, metalness: 0.0 });
  M.camo = std({ map: camoTexture(), roughness: 0.5, metalness: 0.4, normalMap: mpN, normalScale: new THREE.Vector2(0.25, 0.25) });
  M.glass = std({ color: 0x172b32, roughness: 0.18, metalness: 0.55, envMapIntensity: 1.4 });
  M.rail = std({ color: 0x929e9d, roughness: 0.5, metalness: 0.65 });
  M.canvas = std({ color: 0xb9ad8a, roughness: 0.96 });
  M.prop = std({ color: 0x141414, roughness: 0.4, metalness: 0.6 });
  M.propDisc = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  M.concrete = std({ map: tex('chipped_concrete_diff.jpg', 3, true), normalMap: tex('chipped_concrete_nor_gl.jpg', 3), aoMap: tex('chipped_concrete_arm.jpg', 3), color: 0xc9c2b4, roughness: 0.95, metalness: 0 });
  M.rock = std({ map: tex('cliff_side_diff.jpg', 2, true), normalMap: tex('cliff_side_nor_gl.jpg', 2), aoMap: tex('cliff_side_arm.jpg', 2), color: 0x9a948c, roughness: 0.92, metalness: 0 });
  M.sand = std({ map: tex('coast_sand_01_diff.jpg', 1, true), normalMap: tex('coast_sand_01_nor_gl.jpg', 1), vertexColors: true, color: 0xf2dfbd, roughness: 0.97, envMapIntensity: 0.6, metalness: 0 });
  M.rust = std({ color: 0x5b3b2a, roughness: 0.85, metalness: 0.55, normalMap: mpN, roughnessMap: mpA });
  M.mine = std({ color: 0x262421, roughness: 0.55, metalness: 0.7, normalMap: mpN, normalScale: new THREE.Vector2(0.5, 0.5) });
  M.sign = std({ map: signTexture('KUHN-LIN'), roughness: 0.95, metalness: 0 });
  M.slit = std({ color: 0x080808, roughness: 1, metalness: 0 });
  M.flag = std({ color: 0x8a1c1c, roughness: 0.9, side: THREE.DoubleSide });
  M.bomb = std({ color: 0x3a3a30, roughness: 0.5, metalness: 0.6 });
}

function merge(list) {
  return mergeGeometries(list.map((g) => {
    let x = g.index ? g.toNonIndexed() : g;
    if (!x.attributes.uv) { x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2)); }
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
    return x;
  }));
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (rt, rb, h, seg, x = 0, y = 0, z = 0, axis = 'y') => {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
};
function mesh(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; }

// ---------- aircraft ----------
let planeProto = null;
export function makePlane() {
  if (!planeProto) {
    const g = new THREE.Group();
    const prof = [[0, -5.2], [0.22, -5.0], [0.42, -4.0], [0.62, -2.0], [0.8, 0.0], [0.86, 1.6], [0.84, 2.9], [0.78, 3.7], [0.6, 4.3], [0.2, 4.6], [0, 4.62]].map((p) => new THREE.Vector2(p[0], p[1]));
    const fus = new THREE.LatheGeometry(prof, 16); fus.rotateX(Math.PI / 2);
    const ws = new THREE.Shape();
    ws.moveTo(-5.7, 0.35); ws.lineTo(-0.2, 1.35); ws.lineTo(0.2, 1.35); ws.lineTo(5.7, 0.35); ws.lineTo(5.5, -0.55); ws.lineTo(0, -1.15); ws.lineTo(-5.5, -0.55); ws.closePath();
    const wing = new THREE.ExtrudeGeometry(ws, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    wing.rotateX(Math.PI / 2); wing.translate(0, -0.25, 0.6);
    const ts = new THREE.Shape();
    ts.moveTo(-2.1, -0.1); ts.lineTo(0, 0.65); ts.lineTo(2.1, -0.1); ts.lineTo(2.0, -0.6); ts.lineTo(-2.0, -0.6); ts.closePath();
    const tail = new THREE.ExtrudeGeometry(ts, { depth: 0.12, bevelEnabled: false }); tail.rotateX(Math.PI / 2); tail.translate(0, 0.15, -4.4);
    const fs = new THREE.Shape();
    fs.moveTo(-0.2, 0); fs.lineTo(-1.6, 0); fs.lineTo(-1.2, 1.7); fs.lineTo(-0.5, 1.8); fs.closePath();
    const fin = new THREE.ExtrudeGeometry(fs, { depth: 0.12, bevelEnabled: false }); fin.rotateY(-Math.PI / 2); fin.translate(0.06, 0.3, -3.2);
    g.add(mesh(merge([fus, wing, tail, fin]), M.camo));
    const canopy = new THREE.SphereGeometry(0.5, 14, 10); canopy.scale(0.95, 0.85, 2.3); canopy.translate(0, 0.62, 0.7);
    g.add(mesh(canopy, M.glass));
    const canopyFrame=[]; for(const z of [-.04,.72,1.44]){const frame=new THREE.TorusGeometry(.44,.028,5,20,Math.PI);frame.translate(0,.63,z);canopyFrame.push(frame);}
    for(const side of [-1,1]){for(let j=0;j<5;j++)canopyFrame.push(box(.22,.035,.15,side*(2.5+j*.48),-.125,.92-j*.085));}
    g.add(mesh(merge(canopyFrame),M.darkMetal,false));
    const cowl = cyl(0.9, 0.86, 1.0, 18, 0, 0, 3.9, 'z');
    const gear = merge([box(0.15, 0.9, 0.2, 1.6, -0.75, 1.2), box(0.15, 0.9, 0.2, -1.6, -0.75, 1.2)]);
    g.add(mesh(merge([cowl, gear]), M.darkMetal));
    const prop = new THREE.Group(); prop.name = 'prop'; prop.position.set(0, 0, 4.65);
    const blades = [cyl(0.0, 0.22, 0.5, 10, 0, 0, 0.1, 'z')];
    for (let i = 0; i < 3; i++) { const b = box(0.16, 1.7, 0.05, 0, 0.9, 0); b.rotateZ((i / 3) * Math.PI * 2); blades.push(b); }
    prop.add(mesh(merge(blades), M.prop, false));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 28), M.propDisc); disc.name = 'disc'; prop.add(disc);
    g.add(prop);
    const bombs = new THREE.Group(); bombs.name = 'bomb';
    const bg = merge([cyl(0.2, 0.2, 1.4, 10, 0, 0, 0, 'z'), new THREE.SphereGeometry(0.2, 10, 8).translate(0, 0, 0.7), cyl(0.0, 0.2, 0.5, 8, 0, 0, -0.95, 'z')]);
    bombs.add(mesh(bg, M.bomb, false)); bombs.position.set(0, -0.95, 0.6);
    g.add(bombs);
    planeProto = g;
  }
  return planeProto.clone();
}
let bombGeo = null;
export function makeBomb() {
  if (!bombGeo) bombGeo = merge([cyl(0.22, 0.22, 1.4, 10, 0, 0, 0, 'z'), new THREE.SphereGeometry(0.22, 10, 8).translate(0, 0, 0.7), cyl(0.0, 0.22, 0.5, 8, 0, 0, -0.95, 'z'), box(0.8, 0.05, 0.4, 0, 0, -1.1), box(0.05, 0.8, 0.4, 0, 0, -1.1)]);
  return mesh(bombGeo, M.bomb, false);
}

// ---------- warships ----------
const shipProto = {};
export function makeShip(type = 'destroyer', enemy = false) {
  const key = type + (enemy ? 'E' : '');
  if (!shipProto[key]) shipProto[key] = buildShip(type, enemy);
  const s = shipProto[key].clone();
  s.userData = { ...shipProto[key].userData };
  return s;
}
function hullShape(L, B, s = 1) {
  const sh = new THREE.Shape(); const b = (B / 2) * s, l = (L / 2) * s;
  sh.moveTo(0, l);
  sh.quadraticCurveTo(b * 0.95, l * 0.5, b, l * 0.05);
  sh.lineTo(b, -l * 0.78);
  sh.quadraticCurveTo(b, -l, b * 0.55, -l);
  sh.lineTo(-b * 0.55, -l);
  sh.quadraticCurveTo(-b, -l, -b, -l * 0.78);
  sh.lineTo(-b, l * 0.05);
  sh.quadraticCurveTo(-b * 0.95, l * 0.5, 0, l);
  return sh;
}
function extrudeUp(shape, h, y0) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);
  // after rotations: shape y -> +z (bow forward), depth -> +y
  g.translate(0, y0, 0);
  return g;
}
function taperedHull(L,B,layers){
  const outline=hullShape(L,B).getPoints(18);
  if(outline[0].distanceTo(outline[outline.length-1])<.001)outline.pop();
  const pos=[],uv=[],idx=[],n=outline.length;
  for(let j=0;j<layers.length;j++){
    const [y,beam,length]=layers[j];
    for(let i=0;i<=n;i++){const p=outline[i%n];pos.push(p.x*beam,y,p.y*length);uv.push(i/n*8,j/(layers.length-1));}
  }
  for(let j=0;j<layers.length-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;idx.push(a,b,d,a,d,c);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
function turretGeo(z, y, scale = 1, twin = true, dir = 1) {
  const s = scale, parts = [cyl(2.4 * s, 2.6 * s, 1.0 * s, 16, 0, y + 0.5 * s, z), box(4.2 * s, 2.2 * s, 5.2 * s, 0, y + 1.9 * s, z)];
  const off = twin ? [-0.7 * s, 0.7 * s] : [0];
  for (const o of off) parts.push(cyl(0.22 * s, 0.3 * s, 7 * s, 10, o, y + 1.9 * s, z + dir * 5.6 * s, 'z'));
  return parts;
}
function buildShip(type, enemy) {
  const g = new THREE.Group();
  const T = { destroyer: { L: 100, B: 11, F: 5.5, D: 4 }, cruiser: { L: 150, B: 16, F: 7, D: 5.5 }, transport: { L: 85, B: 15, F: 6, D: 4 }, cruiserNoFwd: { L: 150, B: 16, F: 7, D: 5.5 } }[type];
  const { L, B, F, D: draft } = T;
  const greyMat = enemy ? M.enemyGrey : M.shipGrey;
  const hull = taperedHull(L,B,[[-draft,.60,.90],[-draft*.35,.87,.96],[.72,.99,1],[F,1,1]]);
  const boot = taperedHull(L,B,[[-draft,.605,.902],[-draft*.35,.875,.962],[.70,1.005,1.002]]);
  g.add(mesh(hull, greyMat));
  g.add(mesh(boot, M.redHull, false));
  const deck = new THREE.ShapeGeometry(hullShape(L, B, 1.0), 18); deck.rotateX(-Math.PI / 2); deck.rotateY(Math.PI); deck.translate(0, F + 0.05, 0);
  g.add(mesh(deck, M.deck, false));
  const grey = [], dark = [];
  const f = F;
  if (type === 'transport') {
    grey.push(box(B * 0.85, 9, 20, 0, f + 4.5, -L * 0.33), box(B * 0.6, 4, 12, 0, f + 11, -L * 0.33), box(B * 0.9, 1.5, L * 0.5, 0, f + 0.75, L * 0.08));
    dark.push(cyl(1.6, 1.8, 8, 12, 0, f + 15, -L * 0.36), cyl(0.25, 0.25, 22, 6, 0, f + 12, -L * 0.2));
    for (let i = 0; i < 4; i++) dark.push(box(B * 0.8, 1.4, 6, 0, f + 2.2, L * 0.25 - i * 9));
  } else {
    const cr = type !== 'destroyer';
    grey.push(box(B * 0.55, 5, L * 0.12, 0, f + 2.5, L * 0.12), box(B * 0.45, 4, L * 0.07, 0, f + 7, L * 0.13), box(B * 0.3, 2, L * 0.05, 0, f + 10, L * 0.14));
    grey.push(box(B * 0.5, 3, L * 0.2, 0, f + 1.5, -L * 0.08));
    dark.push(cyl(B * 0.13, B * 0.15, 9, 14, 0, f + 6, -L * 0.03));
    if (cr) dark.push(cyl(B * 0.12, B * 0.14, 9, 14, 0, f + 6, -L * 0.13));
    dark.push(cyl(0.3, 0.4, 24, 6, 0, f + 14, L * 0.07), box(9, 0.3, 0.3, 0, f + 20, L * 0.07));
    dark.push(cyl(0.25, 0.3, 14, 6, 0, f + 8, -L * 0.22));
    if (type !== 'cruiserNoFwd') dark.push(...turretGeo(L * 0.3, f, cr ? 1.3 : 1, cr));
    if (cr) dark.push(...turretGeo(L * 0.21, f + 2, 1.3, true));
    dark.push(...turretGeo(-L * 0.32, f, cr ? 1.3 : 1, cr, -1));
    for (let i = 0; i < 4; i++) dark.push(cyl(0.9, 0.9, 1.2, 10, (i % 2 ? 1 : -1) * B * 0.33, f + 0.6, -L * 0.05 - i * 6));
  }
  // Baked detail meshes keep the fleet to a handful of draw calls per hull.
  const rail = [], glass = [], equipment = [], canvas = [];
  for (const side of [-1,1]) {
    const x = side*B*0.43;
    for (let z = -L*.39; z <= L*.23; z+=3.8) {
      rail.push(cyl(.065,.065,1.05,5,x,f+.58,z));
      rail.push(box(.10,.10,3.8,x,f+1.05,z+1.8));
      rail.push(box(.07,.07,3.8,x,f+.55,z+1.8));
    }
    for (let z=-L*.38; z<L*.32; z+=4.5) {
      equipment.push(cyl(.27,.27,.12,8,side*B*.496,f*.62,z,'x'));
    }
    for(let i=0;i<2;i++){
      const z=-L*.20+i*L*.12;
      canvas.push(box(1.05,.48,4.0,side*B*.34,f+1.4,z));
      equipment.push(box(.18,1.0,4.4,side*B*.40,f+.65,z));
    }
    for (let j=0;j<4;j++) equipment.push(box(.3,.26,.7,side*B*.28,f+.21,-L*.4+j*2));
  }
  if(type === 'transport') {
    for(let j=0;j<5;j++) glass.push(box(.7,.7,.12,(j-2)*1.0,f+9.4,-L*.33+10.05));
    for(let j=0;j<4;j++) equipment.push(box(B*.62,.18,4,0,f+1.65,L*.25-j*9));
  } else {
    for(let j=0;j<5;j++) glass.push(box(B*.072,.72,.11,(j-2)*B*.09,f+7.6,L*.165+.1));
    for(const side of [-1,1]) for(let j=0;j<3;j++) glass.push(box(.11,.68,1.1,side*B*.225,f+7.6,L*.13+(j-1)*1.35));
    const radarY=f+26;
    equipment.push(box(4,.25,.25,0,radarY,L*.07),box(.12,1.4,.15,0,radarY-.7,L*.07));
    for(let j=0;j<5;j++) rail.push(box(.09,.8,.09,(j-2)*.7,radarY+.32,L*.07));
    rail.push(box(3.2,.09,.09,0,radarY+.71,L*.07));
    for(const side of [-1,1]) equipment.push(box(1.3,1.0,2.4,side*B*.31,f+.6,L*.38));
  }
  g.add(mesh(merge(grey), greyMat));
  g.add(mesh(merge(dark.concat(equipment)), M.gunMetal));
  g.add(mesh(merge(rail), M.rail, false));
  g.add(mesh(merge(glass), M.glass, false));
  g.add(mesh(merge(canvas), M.canvas, false));
  g.userData = { L, B, F, draft };
  return g;
}

// big naval turret for the player view (stage 3)
export function makeBigTurret() {
  const g = new THREE.Group();
  const base = mesh(merge([cyl(4.2, 4.6, 1.6, 24, 0, 0.8, 0), box(7.8, 3.6, 9, 0, 3.2, -0.8), box(7.0, 0.6, 7.8, 0, 5.2, -1.2), cyl(0.7, 0.7, 1.4, 10, 2.2, 5.6, -2.5)]), M.shipGrey2);
  g.add(base);
  const pivot = new THREE.Group(); pivot.position.set(0, 3.0, 3.6); pivot.name = 'pivot';
  const barrels = [];
  for (const x of [-1.5, 1.5]) {
    barrels.push(cyl(0.38, 0.55, 15, 14, x, 0, 7.5, 'z'), cyl(0.5, 0.5, 0.8, 14, x, 0, 14.8, 'z'));
  }
  barrels.push(box(5, 2.2, 1.4, 0, 0, 0.3));
  pivot.add(mesh(merge(barrels), M.gunMetal));
  const m1 = new THREE.Object3D(); m1.position.set(-1.5, 0, 15.5); m1.name = 'm1'; pivot.add(m1);
  const m2 = new THREE.Object3D(); m2.position.set(1.5, 0, 15.5); m2.name = 'm2'; pivot.add(m2);
  g.add(pivot);
  return g;
}

// first-person twin AA gun (stage 2), attached to the camera
export function makeAAGun() {
  const g = new THREE.Group();
  const shield = new THREE.Shape();
  shield.moveTo(-1.4, -1.0); shield.lineTo(1.4, -1.0); shield.lineTo(1.4, -0.66); shield.lineTo(0.42, -0.57); shield.lineTo(0.3, -0.64); shield.lineTo(-0.3, -0.64); shield.lineTo(-0.42, -0.57); shield.lineTo(-1.4, -0.66); shield.closePath();
  const sg = new THREE.ExtrudeGeometry(shield, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
  sg.translate(0, 0, -1.25);
  g.add(mesh(sg, M.shipGrey2, false));
    const barrels = [];
  for (const x of [-0.42, 0.42]) {
    const b = new THREE.Group(); b.position.set(x, -0.44, -1.2);
    b.add(mesh(merge([cyl(0.036, 0.042, 2.8, 12, 0, 0, -1.4, 'z'), cyl(0.05, 0.05, 0.9, 12, 0, -0.07, -0.45, 'z'), cyl(0.058, 0.045, 0.32, 12, 0, 0, -2.95, 'z')]), M.gunMetal, false));
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -3.2); muzzle.name = 'muzzle'; b.add(muzzle);
    b.userData.rest = b.position.z;
    g.add(b); barrels.push(b);
  }
  // ring sight
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.0035, 6, 40), M.darkMetal);
  ring.position.set(0, 0, -1.6);
  const cross = mesh(merge([box(0.15, 0.003, 0.003, 0, 0, -1.6), box(0.003, 0.15, 0.003, 0, 0, -1.6), cyl(0.004, 0.004, 0.3, 4, 0, -0.17, -1.6)]), M.darkMetal, false);
  const post = mesh(cyl(0.003, 0.003, 0.012, 6, 0, 0, -2.4, 'z'), M.darkMetal, false);
  g.add(ring, cross, post);
  g.userData.barrels = barrels;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return g;
}

// ---------- tanks ----------
const tankProto = {};
export function makeTank(enemy = false) {
  const k = enemy ? 'e' : 'p';
  if (!tankProto[k]) {
    const g = new THREE.Group();
    const paint = enemy ? M.enemyTank : M.olive;
    const hull = merge([box(3.0, 1.0, 6.0, 0, 1.15, 0), box(3.0, 0.7, 1.2, 0, 1.0, 3.2).rotateX(0), box(3.5, 0.12, 6.6, 0, 1.4, 0), box(2.6, 0.5, 1.4, 0, 1.45, -2.4)]);
    const glacis = box(3.0, 0.15, 1.6, 0, 0, 0); glacis.rotateX(-0.6); glacis.translate(0, 1.4, 3.3);
    g.add(mesh(merge([hull, glacis]), paint));
    const tracks = [];
    for (const s of [-1, 1]) {
      tracks.push(box(0.75, 1.0, 6.6, s * 1.75, 0.62, 0));
      for(let j=0;j<21;j++) { const z=-3.13+j*.31; tracks.push(box(.84,.095,.13,s*1.75,1.15,z),box(.84,.095,.13,s*1.75,.10,z),box(.07,.65,.13,s*2.15,.62,z)); }
    }
    g.add(mesh(merge(tracks), M.rubber));
    const wheels = [];
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) wheels.push(cyl(0.42, 0.42, 0.18, 14, s * 2.15, 0.5, -2.4 + i * 1.2, 'x'));
    for (const s of [-1, 1]) for (const z of [-3.0, 3.0]) wheels.push(cyl(0.36, 0.36, 0.2, 12, s * 2.15, 0.85, z, 'x'));
    g.add(mesh(merge(wheels), M.darkMetal));
    const turret = new THREE.Group(); turret.name = 'turret'; turret.position.set(0, 1.65, -0.2);
    turret.add(mesh(merge([cyl(1.25, 1.5, 0.95, 18, 0, 0.47, 0), box(1.6, 0.8, 0.8, 0, 0.45, 1.3), cyl(0.35, 0.38, 0.35, 12, -0.5, 1.1, -0.3), box(1.2, 0.5, 0.8, 0, 0.35, -1.3)]), paint));
    const barrel = new THREE.Group(); barrel.name = 'barrel'; barrel.position.set(0, 0.45, 1.6);
    barrel.add(mesh(merge([cyl(0.1, 0.13, 4.2, 12, 0, 0, 2.1, 'z'), cyl(0.17, 0.17, 0.45, 12, 0, 0, 4.25, 'z')]), M.gunMetal));
    const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.set(0, 0, 4.6); barrel.add(muzzle);
    turret.add(barrel);
    g.add(turret);
    tankProto[k] = g;
  }
  const t = tankProto[k].clone();
  t.userData.turret = t.getObjectByName('turret');
  t.userData.barrel = t.getObjectByName('barrel');
  t.userData.muzzle = t.getObjectByName('muzzle');
  return t;
}

// ---------- mines, torpedoes, obstacles ----------
let mineGeo = null;
export function makeMine() {
  if (!mineGeo) {
    const parts = [new THREE.SphereGeometry(1.3, 18, 12)];
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7]];
    for (const d of dirs) {
      const h = cyl(0.12, 0.16, 0.6, 8, 0, 1.5, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d[0], d[1], d[2]).normalize());
      h.applyQuaternion(q); parts.push(h);
    }
    parts.push(cyl(0.6, 0.6, 0.3, 12, 0, -1.3, 0));
    mineGeo = merge(parts);
  }
  return mesh(mineGeo, M.mine);
}
let torpGeo = null;
export function makeTorpedo() {
  if (!torpGeo) torpGeo = merge([cyl(0.28, 0.28, 6, 12, 0, 0, 0, 'z'), new THREE.SphereGeometry(0.28, 12, 8).translate(0, 0, 3), cyl(0.1, 0.28, 0.6, 10, 0, 0, -3.3, 'z'), box(0.9, 0.05, 0.3, 0, 0, -3.4), box(0.05, 0.9, 0.3, 0, 0, -3.4)]);
  return mesh(torpGeo, M.gunMetal, false);
}
let hhGeo = null;
export function hedgehogGeo() {
  if (!hhGeo) {
    const a = box(0.25, 0.25, 3.0); a.rotateX(Math.PI / 4);
    const b = box(0.25, 0.25, 3.0); b.rotateY(Math.PI / 2); b.rotateZ(Math.PI / 4);
    const c = box(0.25, 3.0, 0.25); c.rotateX(Math.PI / 4); c.rotateY(Math.PI / 4);
    hhGeo = merge([a, b, c]); hhGeo.translate(0, 0.9, 0);
  }
  return hhGeo;
}

// ---------- rocks ----------
export function makeRockGeo(seed = 1, detail = 3) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 1.6 + seed * 7.1, v.y * 1.6 + seed * 3.3, v.z * 1.6 - seed * 5.7, 5);
    const ridge = Math.abs(fbm3(v.x * 3.5 + seed, v.y * 3.5, v.z * 3.5, 3) - 0.5);
    let k = 0.72 + n * 0.6 - ridge * 0.25;
    if (v.y < -0.2) k *= 1 + (-v.y - 0.2) * 0.3;
    v.multiplyScalar(k);
    if (v.y > 0.55) v.y = 0.55 + (v.y - 0.55) * 0.5;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv[i * 2] = (Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5) * 3; uv[i * 2 + 1] = v.y * 1.2 + 0.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------- bunkers and the fortress ----------
let pillProto = null;
export function makePillbox() {
  if (!pillProto) {
    const g = new THREE.Group();
    g.add(mesh(merge([cyl(4.2, 5.0, 3.2, 8, 0, 1.6, 0), cyl(3.4, 4.2, 0.8, 8, 0, 3.6, 0)]), M.concrete));
    g.add(mesh(box(4.6, 0.55, 0.8, 0, 2.3, -4.2), M.slit, false));
    const gun = mesh(cyl(0.16, 0.2, 3.2, 10, 0, 2.3, -5.6, 'z'), M.gunMetal); g.add(gun);
    pillProto = g;
  }
  return pillProto.clone();
}
export function makeFortress() {
  const g = new THREE.Group();
  const main = [box(64, 20, 30, 0, 10, 0), box(54, 6, 24, 0, 23, 2), box(70, 3, 34, 0, 1.5, 0)];
  const towers = [cyl(9, 10.5, 30, 10, -40, 15, 2), cyl(9, 10.5, 30, 10, 40, 15, 2), cyl(10, 9, 3, 10, -40, 31.5, 2), cyl(10, 9, 3, 10, 40, 31.5, 2)];
  const walls = [box(60, 11, 5, -78, 5.5, 8), box(60, 11, 5, 78, 5.5, 8), box(14, 14, 14, -110, 7, 8), box(14, 14, 14, 110, 7, 8)];
  const core=mesh(merge(main),M.concrete);core.name='fort-core';g.add(core);
  for(const [name,parts] of [['tower-left',[towers[0],towers[2]]],['tower-right',[towers[1],towers[3]]],['wall-left',[walls[0],walls[2]]],['wall-right',[walls[1],walls[3]]]]){
    const part=mesh(merge(parts),M.concrete);part.name=name;g.add(part);
  }
  const slits = [];
  for (let i = -3; i <= 3; i++) slits.push(box(5, 1.4, 0.6, i * 8.5, 13, -15.1));
  for (const x of [-40, 40]) for (let a = 0; a < 3; a++) slits.push(box(3.5, 1.2, 0.6, x + (a - 1) * 4.5, 22, -8.2));
  slits.push(box(18, 8, 0.6, 0, 4.5, -15.1));
  const ports=mesh(merge(slits),M.slit,false);ports.name='fort-ports';g.add(ports);
  const casemate = new THREE.Group(); casemate.position.set(0, 26, -4); casemate.name = 'casemate';
  casemate.add(mesh(merge([box(16, 6, 14, 0, 3, 0), cyl(7.5, 8, 2, 16, 0, 0.5, 0)]), M.concrete));
  const bigGun = mesh(merge([cyl(0.9, 1.25, 20, 14, 0, 3, -16, 'z'), cyl(1.4, 1.4, 1.2, 14, 0, 3, -26, 'z')]), M.gunMetal);
  bigGun.name = 'bigGun'; casemate.add(bigGun);
  g.add(casemate);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), M.sign); sign.name='fort-sign'; sign.position.set(0, 18.2, -15.15); sign.rotation.y = Math.PI; g.add(sign);
  const pole = mesh(cyl(0.2, 0.25, 16, 6, 40, 41, 2), M.darkMetal); pole.name='flagpole'; g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.5, 10, 4), M.flag); flag.position.set(43.6, 46.5, 2); flag.name = 'flag'; g.add(flag);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
