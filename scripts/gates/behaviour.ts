// Gate 3 — behaviour. Drives the real build and asserts that things actually
// happen: no dead inputs, a visible mute state, touch wording on touch, the
// game-over card does not accept the press that created it, and the PWA still
// runs with the network switched off.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = 4176;
const BASE = `http://127.0.0.1:${PORT}`;

const server = spawn(process.execPath, [path.join(root, 'scripts/serve.ts'), path.join(root, 'dist'), String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve) => {
  server.stdout!.on('data', (d: Buffer) => { if (String(d).includes('serving')) resolve(null); });
  setTimeout(() => resolve(null), 3000);
});

let failures = 0;
const fail = (m: string) => { failures++; console.log('  ✗ ' + m); };
const pass = (m: string) => console.log('  ✓ ' + m);

const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function newPage(opts: { viewport?: { width: number; height: number }; touch?: boolean } = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport ?? { width: 1280, height: 720 },
    hasTouch: opts.touch ?? false,
    isMobile: opts.touch ?? false,
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${BASE}/index.html`);
  await page.waitForFunction(() => Boolean((window as any).__app));
  return { ctx, page, errors };
}

const st = (page: any) => page.evaluate(() => (window as any).__app.state());
const press = (page: any, a: string) => page.evaluate((x: string) => (window as any).__app.press(x), a);
const chipShot = async (page: any) => {
  // the mute chip sits top-right of the side panel
  const buf = await page.screenshot({ clip: { x: 1090, y: 50, width: 130, height: 44 } });
  return buf.toString('base64');
};

// ── 1. boot + no dead inputs ────────────────────────────────────────────────
console.log('[behaviour] boot and inputs');
{
  const { ctx, page, errors } = await newPage();
  let s = await st(page);
  if (s.screen !== 'title') fail(`boot screen ${s.screen}`); else pass('boots to the title screen');

  await press(page, 'confirm'); // NORMAL is focused by default
  s = await st(page);
  if (s.screen !== 'game') fail('confirm on title did not start a game');
  else pass('confirm starts the focused difficulty');

  const before = JSON.stringify((await st(page)).game?.pieces);
  await press(page, 'confirm');
  s = await st(page);
  if (s.game?.state !== 'dragging') fail('confirm did not pick a piece'); else pass('confirm picks the piece');

  const blocks0 = JSON.stringify(s.game.pieces[s.game.selected]?.blocks ?? s.game.pieces[0].blocks);
  await press(page, 'rotate');
  s = await st(page);
  if (s.game?.state !== 'dragging') fail('rotate dropped the drag state');
  else pass('rotate keeps the piece in hand');

  await press(page, 'back');
  s = await st(page);
  if (s.game?.state !== 'idle') fail('back did not cancel the drag'); else pass('back cancels the drag');

  await press(page, 'pause');
  s = await st(page);
  if (s.modal !== 'pause') fail('pause did not open the pause card'); else pass('pause opens the pause card');
  await press(page, 'back');
  s = await st(page);
  if (s.modal !== null) fail('back did not close the pause card'); else pass('back closes the pause card');

  // mute must be visible, not only audible
  await page.evaluate(() => (window as any).__app.setMuted(false));
  await page.evaluate(() => (window as any).__app.tick(16));
  const a = await chipShot(page);
  await press(page, 'mute');
  const b = await chipShot(page);
  s = await st(page);
  if (!s.muted) fail('mute key did not toggle the flag');
  if (a === b) fail('mute state is invisible (chip pixels identical)');
  else pass('mute state changes the panel chip pixels');

  if (errors.length) fail('page errors: ' + errors.join(' | '));
  else pass('no console/page errors during the input sweep');
  await ctx.close();
}

// ── 2. placement actually mutates the board ─────────────────────────────────
console.log('[behaviour] placement');
{
  const { ctx, page, errors } = await newPage();
  await page.evaluate(() => (window as any).__app.startGame('normal'));
  await press(page, 'confirm');
  await page.evaluate(() => (window as any).__app.press('confirm'));
  const st1 = await st(page);
  const turns = st1.game.turns;
  const filled = st1.game.grid.flat().filter((v: number) => v !== 0).length;
  if (turns !== 1) fail(`placing a piece did not advance the turn counter (${turns})`);
  if (filled === 0) fail('placing a piece left the board empty');
  else pass(`placement fills ${filled} cells and advances turns`);
  if (errors.length) fail('page errors: ' + errors.join(' | '));
  await ctx.close();
}

// ── 3. game-over card arming window ─────────────────────────────────────────
console.log('[behaviour] game-over arming');
{
  const { ctx, page } = await newPage();
  await page.evaluate(() => (window as any).__app.startGame('normal'));
  await page.evaluate(() => (window as any).__app.showGameOver());
  await press(page, 'confirm'); // the same press that dismissed the last piece
  let s = await st(page);
  if (s.modal !== 'gameover') fail('game-over card accepted a press inside the arming window');
  else pass('game-over card ignores presses for 400 ms');

  await page.evaluate(() => (window as any).__app.tick(500));
  await press(page, 'confirm');
  s = await st(page);
  if (s.modal !== null || s.game?.turns !== 0) fail('armed game-over card did not restart the run');
  else pass('armed game-over card restarts the run');
  await ctx.close();
}

// ── 4. touch wording on touch devices ───────────────────────────────────────
console.log('[behaviour] touch wording');
{
  const { ctx, page } = await newPage({ viewport: { width: 844, height: 390 }, touch: true });
  await page.evaluate(() => (window as any).__app.startGame('normal'));
  await page.evaluate(() => (window as any).__app.tick(16));
  const labels: string[] = (await page.evaluate(() => (window as any).__app.fit())).map((m: any) => m.label);
  const keyboard = labels.filter((l) => /ENTER|ESC|ARROWS|\bA PICK\b|Y MUTE|M MUTE/.test(l));
  if (keyboard.length) fail('touch device shows keyboard/pad names: ' + keyboard.join(' | '));
  else pass('touch device shows touch wording only');

  const pad = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const padPage = await pad.newPage();
  await padPage.goto(`${BASE}/index.html`);
  await padPage.waitForFunction(() => Boolean((window as any).__app));
  await padPage.evaluate(() => { (window as any).__app.setUiMode('pad'); (window as any).__app.startGame('normal'); });
  const padLabels: string[] = (await padPage.evaluate(() => (window as any).__app.fit())).map((m: any) => m.label);
  const hasPadHint = padLabels.some((l) => l.includes('A PICK') || l.includes('A PLACE'));
  if (!hasPadHint) fail('pad mode lost its A/B/X hints: ' + padLabels.filter((l) => l.includes('CYCLE') || l.includes('PLACE')).join(' | '));
  else pass('pad mode shows A/B/X hints');
  await pad.close();
  await ctx.close();
}

// ── 5. PWA offline reload ───────────────────────────────────────────────────
console.log('[behaviour] offline reload');
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/index.html`);
  await page.waitForFunction(() => Boolean((window as any).__app));
  const active = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration()
      ?? await navigator.serviceWorker.register('./sw.js');
    for (let i = 0; i < 100; i++) {
      if (reg.active) return true;
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  });
  if (!active) fail('service worker never activated');
  else {
    // take control of the page, then prove the cache serves the shell
    await page.reload();
    await page.waitForFunction(() => Boolean((window as any).__app));
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 10000 }).catch(() => null);
  }
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => Boolean((window as any).__app), { timeout: 15000 }).catch(() => null);
  const ok = await page.evaluate(() => Boolean((window as any).__app));
  if (!ok) fail('offline reload did not boot the game');
  else {
    await page.evaluate(() => (window as any).__app.startGame('easy'));
    const s = await page.evaluate(() => (window as any).__app.state());
    if (s.screen !== 'game') fail('offline reload booted but cannot start a game');
    else pass('offline reload boots and plays');
  }
  if (errors.length) fail('offline page errors: ' + errors.join(' | '));
  await ctx.setOffline(false);
  await ctx.close();
}

// ── 6. single file from a lone directory ────────────────────────────────────
console.log('[behaviour] single-file artefact');
{
  const dir = mkdtempSync(path.join(tmpdir(), 'bombliss-lone-'));
  const file = path.join(dir, 'index.html');
  copyFileSync(path.join(root, 'dist-single/index.html'), file);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + file);
  await page.waitForFunction(() => Boolean((window as any).__app), { timeout: 15000 }).catch(() => null);
  const booted = await page.evaluate(() => Boolean((window as any).__app));
  if (!booted) fail('single file did not boot from a lone directory');
  else pass(`single file boots from a lone directory (${(readFileSync(file).length / 1024).toFixed(0)} KB)`);
  if (requests.length) fail('single file made network requests: ' + requests.slice(0, 3).join(', '));
  else pass('single file makes zero network requests');
  if (errors.length) fail('single-file page errors: ' + errors.join(' | '));
  await ctx.close();
}

await browser.close();
server.kill('SIGTERM');

if (failures > 0) {
  console.error(`\nBEHAVIOUR FAILED — ${failures} finding(s)`);
  process.exit(1);
}
console.log('\nBEHAVIOUR OK');
