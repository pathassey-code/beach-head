import { serve, sleep } from './lib.mjs';
import { chromium } from 'playwright';
const port = 8890;
const srv = await serve(port);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
await p.goto('http://localhost:' + port + '/?q=high&shots&stage=2&go&fast');
await sleep(9000);
await p.evaluate(() => {
  for (const id of ['hud', 'touch', 'card', 'vignette', 'rotate']) document.getElementById(id).style.display = 'none';
  const G = window.__bh; G.current.pitch = 0.32; G.current.yaw = 0.0;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;right:0;bottom:44px;text-align:center;z-index:99;font-family:Impact,Arial Black,sans-serif;font-weight:900;font-size:120px;letter-spacing:4px;line-height:0.9;background:linear-gradient(180deg,#fff6dc 0%,#ffcf6a 48%,#b8612a 52%,#ffb35a 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 6px 14px rgba(0,0,0,.7))';
  d.textContent = 'BH'; document.body.appendChild(d);
});
await sleep(4000);
await p.screenshot({ path: 'site/icons/icon-512.png' });
await browser.close(); srv.close();
