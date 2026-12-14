import { serve, launch, sleep } from './lib.mjs';
const srv = await serve(8812);
const { browser, page, errors } = await launch(true);
page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 300)));
await page.goto('http://localhost:8812/?q=high');
for (let i = 0; i < 6; i++) {
  await sleep(3000);
  const info = await page.evaluate(() => ({ bh: typeof window.__bh, mode: window.__bh && window.__bh.mode, load: document.getElementById('loadMsg').textContent, loadingHidden: document.getElementById('loading').className, vw: innerWidth, vh: innerHeight }));
  console.log(JSON.stringify(info));
}
await page.screenshot({ path: 'screens/debug.png' });
console.log(errors.join('\n'));
await browser.close(); srv.close();
