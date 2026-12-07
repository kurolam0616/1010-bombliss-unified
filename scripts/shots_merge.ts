// Prove the immediate 2x2 merge in the real build: seed three bombs, hand the player a
// bomb dot, place it, then screenshot the board without any line having cleared.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = '/workspace/02-projects/1010-bombliss-unified';
const PORT = 4182;
const OUT = '/workspace/05-shots/bombliss-feel/rules';
const server = spawn(process.execPath, [path.join(root, 'scripts/serve.ts'), path.join(root, 'dist'), String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((r) => { server.stdout.on('data', (d) => String(d).includes('serving') && r(null)); setTimeout(() => r(null), 2500); });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => Boolean((window as any).__app));
await page.evaluate(() => (window as any).__app.setUiMode('pad'));
await page.evaluate(() => (window as any).__app.startGame('normal'));

const before = await page.evaluate(() => {
  const g = (window as any).__app.app.game.game;
  // three bombs in a 2x2 minus one corner, nothing completed on the board
  g.grid.data[6][6] = 2;
  g.grid.data[6][7] = 2;
  g.grid.data[7][6] = 2;
  // give the player a single-block bomb piece
  g.pieces[0].name = 'dot';
  g.pieces[0].blocks = [[0, 0]];
  g.pieces[0].bombs = [1];
  g.pieces[0].isBombPiece = false;
  g.selectedPieceIdx = 0;
  return { large: g.grid.count(3), bombs: g.grid.count(2) };
});
await page.screenshot({ path: path.join(OUT, '11-merge-before.png') });

await page.evaluate(() => (window as any).__app.press('confirm'));           // pick
await page.evaluate(() => {
  const g = (window as any).__app.app.game.game;
  g.setCursor(7, 7);                                                 // the missing corner
});
await page.evaluate(() => (window as any).__app.press('confirm'));           // place
await page.waitForTimeout(200);

const after = await page.evaluate(() => {
  const g = (window as any).__app.app.game.game;
  return {
    large: g.grid.count(3),
    bombs: g.grid.count(2),
    state: g.state,
    filled: g.totalFilled,
    turns: g.turnCount,
  };
});
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, '11-merge-after.png') });
console.log('before', JSON.stringify(before));
console.log('after ', JSON.stringify(after));
await browser.close();
server.kill('SIGTERM');
