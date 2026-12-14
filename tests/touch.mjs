import { serve, launch, sleep } from './lib.mjs';
// Verifies iPhone touch input: tap-to-start on the title, card tap, virtual stick aiming and the fire zone (multi-touch)
const port = +(process.env.PORT || 8870);
const srv = await serve(port);
const { browser, page, errors } = await launch(true);
const cdp = await page.context().newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i })) });
const results = {};
await page.goto('http://localhost:' + port + '/?q=low&fast');
await sleep(7000);
results.title = await page.evaluate(() => window.__bh.mode);
await touch('touchStart', [[360, 120]]); await touch('touchEnd', []);
await sleep(2500);
results.afterTitleTap = await page.evaluate(() => ({ mode: window.__bh.mode, audio: window.__bh.audio.ctx ? window.__bh.audio.ctx.state : 'none' }));
// jump straight to the AA stage card for a deterministic test
await page.goto('http://localhost:' + port + '/?q=low&fast&stage=2');
await sleep(6000);
await sleep(700);
await touch('touchStart', [[360, 200]]); await touch('touchEnd', []);
await sleep(1500);
results.afterCardTap = await page.evaluate(() => window.__bh.mode);
const before = await page.evaluate(() => ({ yaw: window.__bh.current.yaw, pitch: window.__bh.current.pitch }));
// left thumb down and drag right+up, right thumb on fire zone at the same time
await touch('touchStart', [[150, 230, 1]]);
await touch('touchMove', [[205, 190, 1]]);
await touch('touchStart', [[205, 190, 1], [640, 280, 2]]);
await sleep(2500);
const during = await page.evaluate(() => ({ yaw: window.__bh.current.yaw, pitch: window.__bh.current.pitch, stickX: window.__bh.input.stick.x, stickY: window.__bh.input.stick.y, fire: window.__bh.input.fire, shells: window.__bh.current.shells.length, knob: getComputedStyle(document.getElementById('stickBase')).display }));
await touch('touchEnd', []);
await sleep(500);
const after = await page.evaluate(() => ({ fire: window.__bh.input.fire, stickX: window.__bh.input.stick.x }));
results.stick = { before, during, after };
results.scrollY = await page.evaluate(() => window.scrollY);
results.ok = results.afterTitleTap.mode === 'card' && results.afterCardTap === 'play' && during.yaw < before.yaw && during.pitch > before.pitch && during.fire && during.shells > 0 && !after.fire;
console.log(JSON.stringify(results, null, 1));
console.log(errors.filter((e) => !e.includes('404') && !e.includes('vibrate')).join('\n') || 'no errors');
await browser.close(); srv.close();
