import { serve, launch, sleep } from './lib.mjs';
// Asserts control direction on every stage: stick/keyboard/mouse RIGHT moves the aim (or the vehicle) to the RIGHT on screen,
// and UP aims up (inverted in stages 2/3 only when the classic invert toggle is on).
const port = +(process.env.PORT || 8910);
const srv = await serve(port);
const results = [];
let fails = 0;
const check = (name, ok, detail) => { results.push((ok ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(detail)); if (!ok) fails++; };

async function newPage(browser, url, invert) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 420 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((inv) => { if (sessionStorage.getItem('bh_init')) return; sessionStorage.setItem('bh_init', '1'); if (inv === null) localStorage.removeItem('bh_invert_y'); else localStorage.setItem('bh_invert_y', inv ? '1' : '0'); }, invert === undefined ? null : invert);
  await page.goto('http://localhost:' + port + url);
  await sleep(6000);
  return { ctx, page, errors };
}

const helpers = [
  'const G = window.__bh, T = G.THREE, c = G.current;',
  'const aimPoint = (stage) => {',
  '  if (stage === 2) { const d = c.forward(new T.Vector3()); return G.camera.position.clone().addScaledVector(d, 600); }',
  '  if (stage === 3) { const d = new T.Vector3(Math.sin(c.yaw) * Math.cos(c.elev), Math.sin(c.elev), Math.cos(c.yaw) * Math.cos(c.elev)); return G.camera.position.clone().addScaledVector(d, 800); }',
  '  if (stage === 4) { const f = new T.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)); return c.pos.clone().addScaledVector(f, 40); }',
  '};',
].join('\n');

async function run(browser, stage, method, dir, invert) {
  const { ctx, page, errors } = await newPage(browser, '/?q=low&fast&stage=' + stage + '&go', invert);
  const out = await page.evaluate(async ({ stage, method, dir, helpers }) => {
    new Function(helpers + ';window.__aimPoint = aimPoint; window.__G = G;')();
    const aimPoint = window.__aimPoint, G = window.__G, c = G.current;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const sample = () => {
      if (stage === 1) { c.mines.forEach((m) => { m.alive = false; }); c.torpPoints.forEach((t) => { t.fired = true; }); const v = c.pos.clone().project(cam0); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: 0 }; }
      const v = aimPoint(stage).project(cam0);
      const s = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
      return { x: s.x, y: s.y };
    };
    await wait(800);
    const cam0 = G.camera.clone(); cam0.updateMatrixWorld(true);
    const before = sample();
    if (method === 'key') {
      const code = { right: 'ArrowRight', left: 'ArrowLeft', up: 'ArrowUp', down: 'ArrowDown' }[dir];
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
      await wait(700);
      window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    } else if (method === 'mouse') {
      const canvas = G.canvas;
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
      const dx = dir === 'right' ? 12 : dir === 'left' ? -12 : 0, dy = dir === 'down' ? 12 : dir === 'up' ? -12 : 0;
      for (let i = 0; i < 10; i++) { window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: dx, movementY: dy })); await wait(60); }
      delete document.pointerLockElement;
    }
    await wait(300);
    const after = sample();
    return { dx: after.x - before.x, dy: after.y - before.y };
  }, { stage, method, dir, helpers });
  await ctx.close();
  return { ...out, errors };
}

const { browser } = await launch(false);
for (const stage of [1, 2, 3, 4]) {
  for (const method of stage === 2 || stage === 3 ? ['key', 'mouse'] : ['key']) {
    const r = await run(browser, stage, method, 'right');
    const l = await run(browser, stage, method, 'left');
    const what = stage === 1 ? 'ship moves' : 'aim moves';
    check('stage' + stage + ' ' + method + ' right -> ' + what + ' right', r.dx > 5, { dx: +r.dx.toFixed(1) });
    check('stage' + stage + ' ' + method + ' left -> ' + what + ' left', l.dx < -5, { dx: +l.dx.toFixed(1) });
    if (r.errors.length) check('stage' + stage + ' errors', false, r.errors);
  }
}
for (const stage of [2, 3]) {
  for (const method of ['key', 'mouse']) {
    const up = await run(browser, stage, method, 'up', false);
    const dn = await run(browser, stage, method, 'down', false);
    check('stage' + stage + ' ' + method + ' up (default) -> aim moves up', up.dy < -3, { dy: +up.dy.toFixed(1) });
    check('stage' + stage + ' ' + method + ' down (default) -> aim moves down', dn.dy > 3, { dy: +dn.dy.toFixed(1) });
    const upI = await run(browser, stage, method, 'up', true);
    check('stage' + stage + ' ' + method + ' up (classic invert) -> aim moves down', upI.dy > 3, { dy: +upI.dy.toFixed(1) });
  }
}
{
  const r = await run(browser, 2, 'key', 'right', true);
  check('stage2 right with invert on still -> right', r.dx > 5, { dx: +r.dx.toFixed(1) });
}
{
  const { ctx, page } = await newPage(browser, '/?q=low', null);
  const t0 = await page.evaluate(() => document.getElementById('invertBtn').textContent);
  await page.click('#invertBtn');
  await sleep(300);
  const t1 = await page.evaluate(() => ({ label: document.getElementById('invertBtn').textContent, stored: localStorage.getItem('bh_invert_y'), mode: window.__bh.mode }));
  await page.reload(); await sleep(5000);
  const t2 = await page.evaluate(() => ({ label: document.getElementById('invertBtn').textContent, invert: window.__bh.settings.invertY }));
  check('toggle default off', /OFF/.test(t0), { t0 });
  check('toggle click turns on, saved, stays on title', /ON$/.test(t1.label) && t1.stored === '1' && t1.mode === 'title', t1);
  check('toggle persists after reload', t2.invert === true && /ON$/.test(t2.label), t2);
  await page.screenshot({ path: 'screens/06-title-toggle.png' });
  await ctx.close();
}
console.log(results.join('\n'));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
await browser.close(); srv.close();
process.exit(fails ? 1 : 0);
