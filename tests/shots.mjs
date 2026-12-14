import { serve, launch, sleep } from './lib.mjs';
import { chromium, devices } from 'playwright';
// Captures the README screenshots at iPhone 15 Pro landscape size (2x) with WebGL via SwiftShader
const port = +(process.env.PORT || 8860);
const which = process.argv[2] || 'all';
const srv = await serve(port);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist'] });
const errors = [];
async function page(url) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro landscape'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(url + ' pageerror: ' + e));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(url + ' ' + m.text()); });
  await p.goto('http://localhost:' + port + url);
  return p;
}
const ev = (p, f) => p.evaluate(f);
if (which === 'all' || which === 'title') {
  const p = await page('/?q=high&shots');
  await sleep(14000);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/01-title.png' });
  await p.context().close();
}
if (which === 'all' || which === 'aa') {
  const p = await page('/?q=high&shots&stage=2&go&fast&auto');
  await sleep(38000);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/02-aa-gun.png' });
  await p.context().close();
}
if (which === 'all' || which === 'passage') {
  const p = await page('/?q=high&shots&stage=1&go&fast');
  await sleep(9000);
  await p.keyboard.down('Space'); await sleep(2500);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/03-passage.png' });
  await p.keyboard.up('Space');
  await p.context().close();
}
if (which === 'all' || which === 'naval') {
  const p = await page('/?q=high&shots&stage=3&go&fast');
  await sleep(8000);
  await ev(p, () => { const c = window.__bh.current; const e = c.enemies[0]; const d = e.s.position.length(); c.yaw = Math.atan2(e.s.position.x, e.s.position.z); c.elev = 0.5 * Math.asin(Math.min(1, d * 22 / (330 * 330))); });
  await p.keyboard.press('Space');
  await sleep(9000);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/04-naval.png' });
  await p.context().close();
}
if (which === 'all' || which === 'beach') {
  const p = await page('/?q=high&shots&stage=4&go&fast');
  await sleep(6000);
  await ev(p, () => { const c = window.__bh.current; c.pos.set(-30, 0, 300); c.yaw = 0.15; c.inv = 99; });
  await p.keyboard.down('Space'); await sleep(7000);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/05-beach.png' });
  await p.keyboard.up('Space');
  await p.context().close();
}
if (which === 'aa2') {
  // staged in-engine close encounter for the README: planes placed close, flak bursts and a hit
  const p = await page('/?q=high&shots&stage=2&go');
  await sleep(7000);
  await p.evaluate(() => {
    const G = window.__bh, c = G.current, T = G.THREE;
    c.toSpawn = 30; let n = 0; while (c.planes.length < 5 && n++ < 20) c.spawnGroup();
    c.yaw = 0.12; c.pitch = 0.2;
    const spots = [[30, 105, 330], [-55, 140, 470], [120, 165, 620], [-140, 120, 560], [10, 210, 820]];
    c.planes.forEach((pl, i) => { const s = spots[i % spots.length]; pl.pos.set(s[0], s[1], s[2]); pl.dir.set(-0.15 + i * 0.05, -0.12, -1).normalize(); pl.state = 'inbound'; });
    c.planes[0].roll = 0.5;
    for (const q of [[20, 112, 320], [50, 98, 350], [-45, 150, 480], [-70, 128, 450], [110, 175, 600], [70, 140, 420]]) G.fx.flak(new T.Vector3(q[0], q[1], q[2]));
    G.fx.explosion(new T.Vector3(-140, 120, 560), 1.6);
    if (c.planes[3]) { c.planes[3].falling = true; c.planes[3].spin = 2; }
  });
  await p.keyboard.down('Space');
  await sleep(6000);
  await p.evaluate(() => document.getElementById('banner').classList.remove('show'));
  await p.screenshot({ path: 'screens/02-aa-gun.png' });
  await p.keyboard.up('Space');
  await p.context().close();
}
console.log(errors.slice(0, 20).join('\n') || 'no errors');
await browser.close(); srv.close();
