import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = '/workspace/02-projects/1010-bombliss-unified';
const server = spawn(process.execPath, [path.join(root, 'scripts/serve.ts'), path.join(root, 'dist'), '4180'], { stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 1200));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on('console', (m) => console.log('console:', m.type(), m.text()));
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('requestfailed', (r) => console.log('requestfailed:', r.url()));
await page.goto('http://127.0.0.1:4180/index.html');
const info = await page.evaluate(async () => {
  const out: any = { controller: Boolean(navigator.serviceWorker.controller) };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    out.reg = reg ? { scope: reg.scope, installing: Boolean(reg.installing), waiting: Boolean(reg.waiting), active: Boolean(reg.active) } : null;
  } catch (e) { out.err = String(e); }
  return out;
});
console.log(info);
await page.evaluate(() => navigator.serviceWorker.register('./sw.js').then(() => 'ok').catch((e) => String(e))).then((r) => console.log('register:', r));
await page.waitForTimeout(1500);
const info2 = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? { active: Boolean(reg.active), installing: Boolean(reg.installing), state: reg.active?.state } : null;
});
console.log(info2);
await browser.close();
server.kill();
