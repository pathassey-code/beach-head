import { serve, launch, sleep } from './lib.mjs';
// usage: node tests/stage.mjs <stage> <out.png> [waitMs] [fireMs] [extraQuery]
const [,, stage = '2', out = 'screens/stage.png', wait = '9000', fireMs = '3000', extra = ''] = process.argv;
const srv = await serve(+(process.env.PORT||8814));
const { browser, page, errors } = await launch(true);
await page.goto('http://localhost:' + (process.env.PORT||8814) + '/?q=high&shots&stage=' + stage + '&go' + extra);
await sleep(+wait);
await page.keyboard.down('Space');
await sleep(+fireMs);
await page.screenshot({ path: out });
await page.keyboard.up('Space');
const info = await page.evaluate(() => { const G = window.__bh; const c = G.current; return { mode: G.mode, fps: G.perf.fps, calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, score: G.state.score, fleet: G.state.fleet, dbg: c && c.debug ? c.debug() : null }; });
console.log(JSON.stringify(info));
console.log(errors.filter((e) => !e.includes('icon-')).slice(0, 20).join('\n'));
await browser.close(); srv.close();
