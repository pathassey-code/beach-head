// Beach Head 2026: bootstrap, render loop, adaptive quality, HUD and game flow
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Env } from './env.js?v=3';
import { Fx } from './fx.js?v=3';
import { Sfx } from './audio.js?v=3';
import { Input } from './input.js?v=3';
import { settings,setInvertY } from './settings.js?v=3';
import { initMaterials } from './models.js?v=3';
import { TitleScene } from './stages/title.js?v=3';
import { PassageStage } from './stages/passage.js?v=3';
import { AAStage } from './stages/aa.js?v=3';
import { NavalStage } from './stages/naval.js?v=3';
import { BeachStage } from './stages/beach.js?v=3';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const qp = ['low','high','medium'].includes(params.get('q')) ? params.get('q') : null;
const readHi = () => { try { return Math.max(0, Number(localStorage.getItem('bh_hi')) || 0); } catch (_) { return 0; } };
const dpr = window.devicePixelRatio || 1;
const quality = {
  fixed: !!qp,
  pr: qp === 'low' ? Math.min(dpr, 0.75) : qp === 'high' ? Math.min(dpr, 2) : Math.min(dpr, isMobile ? 1.4 : 1.6),
  maxPr: Math.min(dpr, isMobile ? 1.65 : 2), minPr: 0.7,
  bloom: qp === 'high' || (qp !== 'low' && !isMobile),
  shadows: qp !== 'low',
  shadowRes: isMobile ? 1024 : 2048,
  waterRes: qp === 'low' ? 256 : isMobile ? 384 : 512,
};

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: params.has('shots') });
renderer.setPixelRatio(quality.pr);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = quality.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 1.0, 25000);
scene.add(camera);

const G = {
  THREE, renderer, scene, camera, canvas, quality, isMobile, params,
  state: { score: 0, fleet: 10, level: 0, stageIdx: 0, practice: false },
  playing: false, mode: 'loading', wantsPointerLock: false, groundHeight: null, time: 0, shakeAmt: 0,
};
window.__bh = G;
G.audio = new Sfx();
G.input = new Input(G);
G.env = new Env(G);
G.fx = new Fx(G);

// ---------- post-processing (bloom) ----------
let composer = null, bloomPass = null;
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 2 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(quality.pr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.45, 0.9);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}
function setBloom(on) {
  quality.bloom = on;
  if (on && !composer) buildComposer();
}
if (quality.bloom) buildComposer();

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(quality.pr);
  renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(quality.pr); composer.setSize(w, h); }
  G.fx.resize(h * quality.pr, camera.fov);
}
G.setFov = (f) => { camera.fov = f; camera.updateProjectionMatrix(); G.fx.resize(innerHeight * quality.pr, f); };
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

// ---------- adaptive quality ----------
const perf = { acc: 0, frames: 0, slow: 0, fast: 0, cool: 3, ups: 0, fps: 0 };
function perfSample(dt) {
  perf.acc += dt; perf.frames++;
  if (perf.acc < 1) return;
  const avg = (perf.acc / perf.frames) * 1000; perf.fps = Math.round(1000 / avg);
  perf.acc = 0; perf.frames = 0; perf.cool--;
  if (quality.fixed || document.hidden || G.mode === 'loading') return;
  if (avg > 21) { perf.slow++; perf.fast = 0; } else if (avg < 17.6) { perf.fast++; perf.slow = 0; } else { perf.slow = perf.fast = 0; }
  if (perf.slow >= 2 && perf.cool <= 0) {
    if (quality.bloom) setBloom(false);
    else if (quality.pr > quality.minPr + 0.01) { quality.pr = Math.max(quality.minPr, quality.pr - 0.2); resize(); }
    else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; G.env.setShadows(false); }
    perf.slow = 0; perf.cool = 3;
  } else if (perf.fast >= 6 && perf.cool <= 0 && perf.ups < 3 && quality.pr < quality.maxPr - 0.01) {
    quality.pr = Math.min(quality.maxPr, quality.pr + 0.2); resize(); perf.ups++; perf.fast = 0; perf.cool = 8;
  }
}
G.perf = perf;

// ---------- HUD ----------
const hud = {
  el: $('hud'), score: $('score'), fleetN: $('fleetN'), fleetBox: $('fleetBox'), fleetLabel: $('fleetLabel'), stageName: $('stageName'), info: $('info'),
  barWrap: $('barWrap'), bar: $('bar').firstElementChild, barLabel: $('barLabel'), cross: $('crosshair'), banner: $('banner'), markers: $('markers'), popups: $('popups'),
  _info: '', _bar: -1, _barL: '', bannerT: 0, pool: [],
};
G.hud = hud;
hud.setInfo = (t) => { if (t !== hud._info) { hud._info = t; hud.info.innerHTML = t; } };
hud.setBar = (frac, label) => {
  if (frac == null) { hud.barWrap.classList.remove('show'); return; }
  hud.barWrap.classList.add('show');
  const f = Math.round(Math.max(0, Math.min(1, frac)) * 200) / 2;
  if (f !== hud._bar) { hud._bar = f; hud.bar.style.width = f + '%'; }
  if (label !== hud._barL) { hud._barL = label; hud.barLabel.textContent = label; }
};
hud.crosshair = (on) => hud.cross.classList.toggle('show', !!on);
hud.alt = (label) => { const a = $('alt'); if (label) { a.classList.add('show'); a.firstElementChild.textContent = label; } else a.classList.remove('show'); };
hud.showBanner = (t, sub = '', dur = 2) => { hud.banner.innerHTML = t + (sub ? '<small>' + sub + '</small>' : ''); hud.banner.classList.add('show'); hud.bannerT = dur; };
hud.update = () => {
  hud.score.textContent = G.state.score.toLocaleString('en-IE');
  hud.fleetN.textContent = G.state.fleet;
};
hud.markersBegin = () => { hud.mi = 0; };
hud.marker = (cls, x, y, rot = 0, label = '') => {
  let el = hud.pool[hud.mi];
  if (!el) { el = document.createElement('div'); hud.markers.appendChild(el); hud.pool.push(el); el.appendChild(document.createElement('span')); }
  if (el.className !== cls) el.className = cls;
  el.style.display = 'block';
  el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'rad)';
  if (el.firstChild.textContent !== label) el.firstChild.textContent = label;
  hud.mi++;
};
hud.markersEnd = () => { for (let i = hud.mi; i < hud.pool.length; i++) if (hud.pool[i].style.display !== 'none') hud.pool[i].style.display = 'none'; };
const _pv = new THREE.Vector3();
G.toScreen = (p) => { _pv.copy(p).project(camera); return { x: (_pv.x * 0.5 + 0.5) * innerWidth, y: (-_pv.y * 0.5 + 0.5) * innerHeight, behind: _pv.z > 1, ndc: _pv }; };
G.addScore = (n, p) => {
  G.state.score += n; hud.update();
  if (p) {
    const s = G.toScreen(p);
    if (!s.behind && s.x > 0 && s.x < innerWidth) {
      const el = document.createElement('div'); el.className = 'pop'; el.textContent = '+' + n; el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
      hud.popups.appendChild(el); setTimeout(() => el.remove(), 1150);
    }
  }
};
G.shake = (a) => { G.shakeAmt = Math.min(1.5, G.shakeAmt + a); };
G.loseShip = (msg = 'SHIP LOST') => {
  if (G.state.fleet <= 0) return;
  G.state.fleet--; hud.update();
  document.body.classList.remove('damage'); void document.body.offsetWidth; document.body.classList.add('damage');
  hud.fleetBox.classList.add('hit'); setTimeout(() => hud.fleetBox.classList.remove('hit'), 900);
  hud.showBanner(msg, G.state.fleet > 0 ? G.state.fleet + ' LEFT IN THE FLEET' : 'THE FLEET IS LOST', 2.2);
  if (navigator.vibrate) navigator.vibrate(120);
  if (G.state.fleet <= 0) { G.playing = false; G.mode = 'transition'; G.input.reset(); setTimeout(gameOver, 2600); }
};

// ---------- flow ----------
const STAGES = [PassageStage, AAStage, NavalStage, BeachStage];
let current = null;
function setScene(obj) {
  if (current) current.exit();
  G.fx.clear(); G.input.reset(); G.audio.stopAllEngines(); G.groundHeight = null; G.wantsPointerLock = false;
  if (document.pointerLockElement) document.exitPointerLock();
  hud.crosshair(false); hud.setBar(null); hud.setInfo(''); hud.alt(null); hud.markersBegin(); hud.markersEnd();
  camera.near = 1.0; G.setFov(60);
  current = obj; obj.enter();
  G.current = obj;
}
function fade(fn) {
  const f = $('fade'); f.classList.add('on');
  setTimeout(() => { fn(); requestAnimationFrame(() => setTimeout(() => f.classList.remove('on'), 60)); }, 460);
}
const show = (id, on) => $(id).classList.toggle('hidden', !on);
function card(o, onTap) {
  $('cardKicker').textContent = o.kicker || ''; $('cardTitle').textContent = o.title || '';
  $('cardBody').textContent = o.body || ''; $('cardStats').innerHTML = o.stats || '';
  $('cardTap').textContent = o.tap || 'TAP TO CONTINUE';
  show('card', true);
  const el = $('card'); const t0 = performance.now();
  const h = (e) => {
    if (performance.now() - t0 < 600 || (e.type === 'keydown' && (e.repeat || !['Enter','Space'].includes(e.code)))) return;
    e.preventDefault(); el.removeEventListener('pointerup', h); window.removeEventListener('keydown', h);
    G.input.reset(); G.audio.unlock(); G.audio.blip(660); show('card', false); onTap();
  };
  el.addEventListener('pointerup', h); window.addEventListener('keydown', h);
}
G.card = card;
function goTitle() {
  G.mode = 'title'; G.playing = false; G.shakeAmt = 0;
  show('hud', false); show('pause', false); show('card', false);
  setScene(new TitleScene(G));
  $('hiScore').textContent = readHi();
  show('title', true);
}
function startGame(stageIdx = 0, practice = false) {
  G.mode = 'transition'; G.input.reset();
  G.state.score = 0; G.state.fleet = 10; G.state.level = 0; G.state.practice = practice;
  show('title', false); show('hud', true); hud.update();
  G.audio.fanfare();
  fade(() => stageIntro(stageIdx));
}
function stageIntro(idx) {
  G.state.stageIdx = idx;
  const S = STAGES[idx];
  setScene(new S(G));
  G.mode = 'card'; G.playing = false;
  hud.stageName.textContent = 'STAGE ' + (idx + 1) + ' · ' + S.short;
  hud.fleetLabel.textContent = S.fleetLabel || 'FLEET';
  card({ kicker: 'STAGE ' + (idx + 1) + ' OF 4' + (G.state.level ? ' · WAVE ' + (G.state.level + 1) : ''), title: S.title, body: S.brief, stats: '<div class="ctl">' + (G.isMobile ? S.touch : S.keys) + '</div>', tap: 'TAP TO BEGIN' }, () => {
    G.mode = 'play'; G.playing = true; G.wantsPointerLock = !!S.pointerLock && !G.isMobile;
    if (current.start) current.start();
  });
}
G.complete = (res) => {
  if (!G.playing) return;
  G.playing = false;
  G.mode = 'transition'; G.input.reset();
  const bonus = res.bonus || 0;
  setTimeout(() => {
    if (bonus) G.addScore(bonus);
    saveHi();
    G.mode = 'card';
    if (document.pointerLockElement) document.exitPointerLock();
    const last = G.state.stageIdx === STAGES.length - 1;
    if (last && !G.state.practice) {
      card({ kicker: 'OPERATION COMPLETE', title: 'KUHN-LIN HAS FALLEN', body: 'The fortress is destroyed and the beach head is secure. The enemy will regroup — the next wave is tougher.',
        stats: (res.lines || []).join('<br>') + '<br>Bonus <b>' + bonus + '</b><br>Score <b>' + G.state.score + '</b>', tap: 'TAP FOR THE NEXT WAVE' }, () => {
        G.state.level++; G.state.fleet = Math.max(G.state.fleet, 6); fade(() => stageIntro(0));
      });
    } else if (G.state.practice) {
      card({ kicker: 'PRACTICE', title: res.title || 'STAGE CLEARED', stats: (res.lines || []).join('<br>') + '<br>Bonus <b>' + bonus + '</b><br>Score <b>' + G.state.score + '</b>', tap: 'TAP TO RETURN' }, () => fade(goTitle));
    } else {
      card({ kicker: 'STAGE ' + (G.state.stageIdx + 1) + ' COMPLETE', title: res.title || 'STAGE CLEARED', stats: (res.lines || []).join('<br>') + '<br>Bonus <b>' + bonus + '</b><br>Score <b>' + G.state.score + '</b> · Fleet <b>' + G.state.fleet + '</b>', tap: 'TAP TO CONTINUE' },
        () => fade(() => stageIntro(G.state.stageIdx + 1)));
    }
  }, res.delay == null ? 1800 : res.delay);
};
function saveHi() { if (G.state.practice) return; try { if (G.state.score > readHi()) localStorage.setItem('bh_hi', G.state.score); } catch (_) {} }
function gameOver() {
  saveHi(); G.mode = 'card';
  if (document.pointerLockElement) document.exitPointerLock();
  card({ kicker: 'GAME OVER', title: 'THE FLEET IS LOST', body: 'Kuhn-Lin still stands. Regroup and try again.', stats: 'Final score <b>' + G.state.score + '</b><br>High score <b>' + readHi() + '</b>', tap: 'TAP FOR TITLE' }, () => fade(goTitle));
}
function pause(on) {
  if (on && (G.mode !== 'play' || !G.playing)) return;
  if (on) { G.mode = 'paused'; G.playing = false; G.input.reset(); show('pause', true); if (document.pointerLockElement) document.exitPointerLock(); G.audio.stopAllEngines(); }
  else { G.mode = 'play'; G.playing = true; show('pause', false); G.input.reset(); G.audio.unlock();
    const engines = [['ship',38,'sawtooth',240],['planes',58,'sawtooth',380],null,['tank',34,'sawtooth',200]];
    const engine = engines[G.state.stageIdx]; if (engine) G.audio.engine(...engine); }
}
$('pauseBtn').addEventListener('pointerup', (e) => { e.stopPropagation(); pause(true); });
$('pauseBtn').addEventListener('pointerdown', (e) => e.stopPropagation());
$('resumeBtn').addEventListener('pointerup', () => pause(false));
$('quitBtn').addEventListener('pointerup', () => { if (G.mode !== 'paused') return; G.mode = 'title-pending'; show('pause', false); fade(goTitle); });
const soundLabel = () => { $('soundBtn').textContent = G.audio.muted ? 'SOUND OFF' : 'SOUND ON'; $('soundBtn2').textContent = G.audio.muted ? 'SOUND: OFF' : 'SOUND: ON'; };
for (const id of ['soundBtn', 'soundBtn2']) $(id).addEventListener('pointerup', (e) => { e.stopPropagation(); G.audio.unlock(); G.audio.setMuted(!G.audio.muted); soundLabel(); });
$('soundBtn').addEventListener('pointerdown', (e) => e.stopPropagation());
soundLabel();
const musicLabel = () => { for(const id of ['musicBtn','musicBtn2']) $(id).textContent = G.audio.musicMuted ? 'MUSIC OFF' : 'MUSIC ON'; };
for(const id of ['musicBtn','musicBtn2']) { $(id).addEventListener('pointerdown', e=>e.stopPropagation()); $(id).addEventListener('pointerup', e=>{e.stopPropagation(); G.audio.unlock(); G.audio.setMusicMuted(!G.audio.musicMuted); musicLabel();}); }
musicLabel();
const invertLabel=()=>{for(const id of ['invertBtn','invertBtn2']) $(id).textContent='INVERT Y: '+(settings.invertY?'ON':'OFF');};
for(const id of ['invertBtn','invertBtn2']){$(id).addEventListener('pointerdown',e=>e.stopPropagation());$(id).addEventListener('pointerup',e=>{e.stopPropagation();setInvertY(!settings.invertY);invertLabel();G.audio.unlock();G.audio.blip(settings.invertY?520:660);});}
invertLabel();G.settings=settings;
document.querySelectorAll('#stageSelect button').forEach((b) => {
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('pointerup', (e) => { e.stopPropagation(); if (G.mode !== 'title') return; G.audio.unlock(); startGame(+b.dataset.s, true); });
});
$('title').addEventListener('pointerup', () => { if (G.mode !== 'title') return; G.audio.unlock(); startGame(0, false); });
addEventListener('keydown', (e) => {
  if (G.mode === 'title' && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) startGame(0, false);
  else if (e.code === 'Escape' || e.code === 'KeyP') { if (G.mode === 'play') pause(true); else if (G.mode === 'paused') pause(false); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
window.addEventListener('blur', () => { if (!document.pointerLockElement) pause(true); });
const portrait = matchMedia('(orientation: portrait) and (max-width: 900px)');
portrait.addEventListener?.('change', e => { if (e.matches) pause(true); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(true); $('loadMsg').textContent = 'GRAPHICS INTERRUPTED — RELOAD TO RESTART'; show('loading', true); });
canvas.addEventListener('webglcontextrestored', () => location.reload());

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  const raw = clock.getDelta();
  const dt = Math.min(raw, params.has('fast') ? 0.25 : 1 / 20);
  if (document.body.dataset.mode !== G.mode) document.body.dataset.mode = G.mode;
  const stage = String(G.state.stageIdx + 1); if(document.body.dataset.stage !== stage) document.body.dataset.stage = stage;
  perfSample(raw);
  G.input.poll();
  G.audio.updateScore(G.mode,G.state.stageIdx);
  if (G.mode !== 'paused') {
    G.time += dt;
    if (current) current.update(dt);
    G.fx.update(dt);
  }
  // camera shake applied after the scene positioned the camera
  if (G.mode !== 'paused' && G.shakeAmt > 0.001) {
    const s = G.shakeAmt * G.shakeAmt;
    camera.rotation.x += (Math.random() - 0.5) * 0.03 * s; camera.rotation.y += (Math.random() - 0.5) * 0.03 * s; camera.rotation.z += (Math.random() - 0.5) * 0.02 * s;
    G.shakeAmt = Math.max(0, G.shakeAmt - dt * 1.8);
  }
  G.env.update(dt, camera);
  if (hud.bannerT > 0) { hud.bannerT -= dt; if (hud.bannerT <= 0) hud.banner.classList.remove('show'); }
  if (quality.bloom && composer) composer.render(); else renderer.render(scene, camera);
}

async function boot() {
  initMaterials();
  // wait for textures so the first frame is not grey
  await new Promise((r) => { THREE.DefaultLoadingManager.onLoad = r; setTimeout(r, 6000); });
  const s = params.get('stage');
  if (s != null) {
    show('loading', false);
    G.state.score = 0; G.state.fleet = 10; G.state.practice = true; show('hud', true); hud.update();
    stageIntro(Math.max(0, Math.min(3, +s - 1)));
    if (params.has('go')) { show('card', false); G.mode = 'play'; G.playing = true; if (current.start) current.start(); }
  } else {
    goTitle();
  }
  renderer.compile(scene, camera);
  renderer.setAnimationLoop(frame);
  setTimeout(() => $('loading').classList.add('hidden'), 150);
}
boot().catch((e) => { $('loadMsg').textContent = 'Error: ' + e.message; console.error(e); });
