// Gate 2 — fit. Drives the REAL build in Chromium, asks the page to re-run its
// draw pass with recording on (__app.fit()), and fails on any label that
// overflows its box or gets too small in angular terms for its device class.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { CAP_RATIO, PROFILES, mmPerLogicalPx } from '../../src/app/layout.ts';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = 4175;
const BASE = `http://127.0.0.1:${PORT}`;

const server = spawn(process.execPath, [path.join(root, 'scripts/serve.ts'), path.join(root, 'dist'), String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve) => {
  server.stdout!.on('data', (d: Buffer) => { if (String(d).includes('serving')) resolve(null); });
  setTimeout(() => resolve(null), 3000);
});

interface Measure { screen: string; label: string; size: number; width: number; maxWidth: number | null; height: number; maxHeight: number | null }

const MODES = ['touch', 'pad', 'key'] as const;
const SCREENS: Array<[string, string]> = [
  ['title', ''],
  ['custom', '__app.startCustom()'],
  ['game', "__app.startGame('normal')"],
  ['dragging', "__app.startGame('normal'); __app.press('confirm')"],
  ['pause', "__app.startGame('normal'); __app.press('pause')"],
  ['gameover', "__app.startGame('normal'); __app.showGameOver()"],
];

let failures = 0;
const fail = (m: string) => { failures++; if (failures <= 25) console.log('  ✗ ' + m); };

const browser = await chromium.launch({ args: ['--no-sandbox'] });
let checked = 0;
const worst = new Map<string, number>();

for (const profile of PROFILES) {
  const mm = mmPerLogicalPx(profile);
  for (const mode of MODES) {
    const ctx = await browser.newContext({ viewport: { width: profile.viewport.w, height: profile.viewport.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/index.html`);
    await page.waitForFunction(() => Boolean((window as any).__app));
    await page.evaluate((m) => (window as any).__app.setUiMode(m), mode);

    for (const [name, setup] of SCREENS) {
      if (setup) await page.evaluate((s) => { eval(s); }, setup);
      await page.waitForTimeout(30);
      const measures: Measure[] = await page.evaluate(() => (window as any).__app.fit());
      for (const m of measures) {
        checked++;
        if (m.maxWidth !== null && m.width > m.maxWidth + 0.5) {
          fail(`${profile.name}/${mode}/${name}: "${m.label}" ${m.width.toFixed(1)}px > box ${m.maxWidth}px`);
        }
        if (/undefined|NaN|\[object|\$\{/.test(m.label)) {
          fail(`${profile.name}/${mode}/${name}: rendered placeholder text "${m.label}"`);
        }
        if (m.maxHeight !== null && m.height > m.maxHeight + 0.5) {
          fail(`${profile.name}/${mode}/${name}: "${m.label}" height ${m.height} > box ${m.maxHeight}`);
        }
        const capMm = m.size * CAP_RATIO * mm;
        const angle = (Math.atan(capMm / (profile.viewingCm * 10)) * 180) / Math.PI;
        const floor = m.size >= 15 ? 0.20 : 0.14;
        const key = `${profile.name}/${mode}`;
        const prev = worst.get(key);
        if (prev === undefined || angle < prev) worst.set(key, angle);
        if (angle < floor) {
          fail(`${profile.name}/${mode}/${name}: "${m.label}" ${m.size}px = ${angle.toFixed(3)}° < ${floor}°`);
        }
      }
    }
    if (errors.length) fail(`${profile.name}/${mode}: page errors ${errors.join(' | ')}`);
    await ctx.close();
  }
}
await browser.close();
server.kill('SIGTERM');

console.log(`[fit] labels measured: ${checked}`);
console.log('[fit] smallest angular size per profile/mode:');
for (const [k, v] of [...worst.entries()].sort()) console.log(`  ${k.padEnd(28)} ${v.toFixed(3)}°`);

if (failures > 0) {
  console.error(`\nFIT FAILED — ${failures} finding(s)`);
  process.exit(1);
}
console.log('\nFIT OK');
