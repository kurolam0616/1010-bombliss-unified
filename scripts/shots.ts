// Capture the shipped build's real screens at 1280×720 for the hand-over.
// The placement loop is a first-fit bot living only in this script: it reads the
// public __app.state() snapshot and drives the real input path.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = 4177;
const OUT = process.argv[2] ?? '/workspace/05-shots/bombliss';
const server = spawn(process.execPath, [path.join(root, 'scripts/serve.ts'), path.join(root, 'dist'), String(PORT)], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((r) => { server.stdout!.on('data', (d: Buffer) => String(d).includes('serving') && r(null)); setTimeout(() => r(null), 2500); });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:${PORT}/index.html`);
await page.waitForFunction(() => Boolean((window as any).__app));
await page.evaluate(() => (window as any).__app.setUiMode('pad'));

const shot = (name: string) => page.screenshot({ path: path.join(OUT, name) });
await page.waitForTimeout(300);
await shot('01-title.png');

await page.evaluate(() => (window as any).__app.startCustom());
await page.waitForTimeout(200);
await shot('02-custom.png');
await page.evaluate(() => (window as any).__app.startGame('normal'));
await page.waitForTimeout(200);
await shot('03-game-start.png');

type Cells = number[][];
const rotate = (blocks: Cells): Cells => {
  const w = Math.max(...blocks.map((b) => b[1])) + 1;
  const rot = blocks.map((b) => [b[1], w - 1 - b[0]]);
  const minR = Math.min(...rot.map((b) => b[0]));
  const minC = Math.min(...rot.map((b) => b[1]));
  return rot.map((b) => [b[0] - minR, b[1] - minC]);
};
const fits = (grid: number[][], blocks: Cells, r: number, c: number) =>
  blocks.every(([br, bc]) => {
    const gr = r + br;
    const gc = c + bc;
    return gr >= 0 && gr < 10 && gc >= 0 && gc < 10 && grid[gr][gc] === 0;
  });

await page.evaluate(() => (window as any).__app.setUiMode('touch'));
let explosionShot = false;
for (let turn = 0; turn < 40; turn++) {
  const s = await page.evaluate(() => (window as any).__app.state());
  const g = s.game;
  if (!g || g.state === 'game_over') break;
  let choice: { idx: number; rot: number; r: number; c: number } | null = null;
  for (let idx = 0; idx < g.pieces.length && !choice; idx++) {
    let blocks: Cells = g.pieces[idx].blocks;
    for (let rot = 0; rot < 4 && !choice; rot++) {
      for (let r = 0; r < 10 && !choice; r++) {
        for (let c = 0; c < 10 && !choice; c++) {
          if (fits(g.grid, blocks, r, c)) choice = { idx, rot, r, c };
        }
      }
      blocks = rotate(blocks);
    }
  }
  if (!choice) break;
  await page.evaluate((i: number) => (window as any).__app.app.pointerDown(800 + i * 149, 36 + 300 + 76), choice.idx);
  for (let k = 0; k < choice.rot; k++) {
    await page.evaluate(() => (window as any).__app.app.pointerDown(840 + 149, 630));
  }
  await page.evaluate(([r, c]: number[]) => (window as any).__app.app.pointerDown(40 + c * 66 + 33, 30 + r * 66 + 33), [choice.r, choice.c]);
  await page.evaluate(() => (window as any).__app.app.pointerDown(840, 630));
  const after = await page.evaluate(() => (window as any).__app.state());
  if (after.game?.state === 'exploding' && !explosionShot) {
    await page.waitForTimeout(140);
    await shot('04-explosion.png');
    explosionShot = true;
  }
  await page.waitForTimeout(60);
  if (after.game.turns >= 18) break;
}
// wait for the chain to finish so the board shot is the idle state
for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => (window as any).__app.state());
  if (s.game?.state === 'idle' || s.game?.state === 'game_over') break;
  await page.waitForTimeout(100);
}
await page.waitForTimeout(450);
await shot('05-game-board.png');

// invalid ghost: pick a piece, then park the cursor on a filled cell
{
  const st2 = await page.evaluate(() => (window as any).__app.state());
  if (st2.game && st2.game.state === 'idle') {
    await page.evaluate(() => (window as any).__app.app.pointerDown(800, 36 + 300 + 76));
    const occupied: number[][] = [];
    st2.game.grid.forEach((row: number[], r: number) => row.forEach((v, c) => { if (v) occupied.push([r, c]); }));
    if (occupied.length) {
      const [r, c] = occupied[Math.floor(occupied.length / 2)];
      await page.evaluate(([rr, cc]: number[]) => (window as any).__app.app.pointerDown(40 + cc * 66 + 33, 30 + rr * 66 + 33), [r, c]);
      await page.waitForTimeout(120);
      await shot('09-invalid-ghost.png');
      await page.evaluate(() => (window as any).__app.press('back'));
    }
  }
}
await page.evaluate(() => (window as any).__app.setUiMode('pad'));
await page.evaluate(() => (window as any).__app.press('pause'));
await page.waitForTimeout(200);
await shot('06-pause.png');
await page.evaluate(() => (window as any).__app.press('back'));
await page.evaluate(() => (window as any).__app.showGameOver());
await page.waitForTimeout(200);
await shot('07-gameover.png');
await page.evaluate(() => (window as any).__app.setUiMode('touch'));
await page.evaluate(() => (window as any).__app.startGame('normal'));
await page.waitForTimeout(150);
await page.evaluate(() => (window as any).__app.press('confirm'));
await page.waitForTimeout(200);
await shot('08-touch-dragging.png');

await browser.close();
server.kill('SIGTERM');
console.log('shots written to', OUT, 'explosion captured:', explosionShot);
