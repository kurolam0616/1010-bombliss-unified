// Core unit tests — invariants that the parity oracle does not need to prove
// (pure functions and a handful of hand-computed rule cases).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Cell, Difficulty, GameState, fmtScore } from '../src/core/constants.ts';
import { Game } from '../src/core/game.ts';
import { Grid } from '../src/core/grid.ts';
import { blastOffsets, blastTypeName, resolve } from '../src/core/blast.ts';
import { Piece, defaultCustomConfig, rotateBlocks } from '../src/core/pieces.ts';
import { DetRng } from '../src/core/rng.ts';

test('fmtScore uses thousands separators like the reference', () => {
  assert.equal(fmtScore(0), '0');
  assert.equal(fmtScore(999), '999');
  assert.equal(fmtScore(1000), '1,000');
  assert.equal(fmtScore(1234567), '1,234,567');
});

test('rotateBlocks is a 4-cycle and keeps the origin normalised', () => {
  const h2 = [[0, 0], [0, 1]];
  const r1 = rotateBlocks(h2);
  assert.deepEqual(r1, [[0, 0], [1, 0]]);
  let cur = h2;
  for (let i = 0; i < 4; i++) cur = rotateBlocks(cur);
  assert.deepEqual(cur, h2);

  const t4 = [[0, 0], [0, 1], [0, 2], [1, 1]];
  let c = t4;
  for (let i = 0; i < 4; i++) c = rotateBlocks(c);
  assert.deepEqual(c, t4);
});

test('blast offsets match the documented shapes', () => {
  assert.equal(blastOffsets(1).length, 5);   // cross
  assert.equal(blastOffsets(2).length, 9);   // cross+
  assert.equal(blastOffsets(3).length, 25);  // 5x5
  assert.equal(blastOffsets(4).length, 49);  // 7x7
  assert.equal(blastOffsets(9).length, 81);  // 9x9 for 5+ lines
  assert.equal(blastTypeName(2), 'Cross+');
});

test('canPlace respects bounds and occupancy', () => {
  const g = new Grid();
  assert.equal(g.canPlace([[0, 0], [0, 1]], 0, 9), false);
  assert.equal(g.canPlace([[0, 0], [0, 1]], 9, 9), false);
  assert.equal(g.canPlace([[0, 0], [0, 1]], 0, 8), true);
  g.set(0, 0, Cell.BLOCK);
  assert.equal(g.canPlace([[0, 0]], 0, 0), false);
  assert.equal(g.canPlace([[1, 0]], 0, 0), true);
});

test('filled rows and columns', () => {
  const g = new Grid();
  for (let c = 0; c < 10; c++) g.set(3, c, Cell.BLOCK);
  for (let r = 0; r < 10; r++) g.set(r, 7, Cell.BOMB);
  assert.deepEqual(g.filledRows(), [3]);
  assert.deepEqual(g.filledCols(), [7]);
});

test('one full row with a bomb clears the cross and scores cell*(1+wave)+filled', () => {
  const g = new Grid();
  for (let c = 0; c < 10; c++) g.set(0, c, Cell.BLOCK);
  g.set(0, 9, Cell.BOMB);
  const res = resolve(g);
  assert.ok(res);
  assert.equal(res!.blastType, 'Cross');
  assert.equal(res!.totalFilled, 1);
  assert.equal(res!.chainSteps.length, 1);
  // (0,8),(0,9),(1,9) are inside the board for a cross at the corner
  assert.equal(res!.chainSteps[0].blastCells.length, 3);
});

test('a wave scores each cleared cell with the wave multiplier plus total filled', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(1));
  for (let c = 0; c < 10; c++) gc.grid.set(0, c, Cell.BLOCK);
  gc.grid.set(0, 9, Cell.BOMB);
  gc.grid.set(0, 0, Cell.EMPTY); // leave (0,0) for the dot
  gc.pieces = [new Piece('dot', [[0, 0]])];
  gc.selectedPieceIdx = 0;
  gc.selectPiece(0);
  gc.setCursor(0, 0);
  assert.equal(gc.placePiece(), true);
  assert.equal(gc.state, GameState.EXPLODING);
  const filled = gc.totalFilled;
  assert.equal(filled, 1);
  const occupied = (r: number, c: number) => r >= 0 && r < 10 && c >= 0 && c < 10 && gc.grid.get(r, c) !== 0;
  const cleared = gc.chain[0].blastCells.filter(([r, c]) => occupied(r, c)).length;
  assert.equal(cleared, 2);
  while (gc.state === GameState.EXPLODING) gc.advanceWave();
  assert.equal(gc.totalCleared, cleared);
  // per cleared cell: (1 + wave) + totalFilled
  assert.equal(gc.score, cleared * ((1 + 0) + filled));
});

test('2x2 bombs auto-merge into a large bomb with a 7x7 blast', () => {
  const g = new Grid();
  for (let c = 0; c < 10; c++) g.set(5, c, Cell.BLOCK);
  for (let r = 5; r < 7; r++) for (let c = 5; c < 7; c++) g.set(r, c, Cell.BOMB);
  const merged = resolve(g);
  assert.ok(merged);
  assert.equal(merged!.largeBombs.length, 1);
  const largeWave = merged!.chainSteps.find((s) => s.isLargeWave);
  assert.ok(largeWave, 'a large-bomb wave must exist');
});

test('merge is rolled back when nothing explodes', () => {
  const g = new Grid();
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) g.set(r, c, Cell.BOMB);
  assert.equal(resolve(g), null);
  assert.equal(g.count(Cell.BOMB), 4);
  assert.equal(g.count(Cell.LARGE_BOMB), 0);
});

test('no gravity: a placed piece stays where it landed', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(2));
  gc.pieces = [new Piece('dot', [[0, 0]])];
  gc.selectPiece(0);
  gc.setCursor(5, 5);
  gc.placePiece();
  assert.equal(gc.grid.get(5, 5), Cell.BLOCK);
  assert.equal(gc.grid.get(9, 5), Cell.EMPTY);
});

test('the fit check uses the generated orientation only (no rotation, v3.2.0)', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(3));
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) gc.grid.set(r, c, Cell.BLOCK);
  // one horizontal slot, one vertical slot
  for (let c = 0; c < 4; c++) gc.grid.set(0, c, Cell.EMPTY);
  for (let r = 0; r < 4; r++) gc.grid.set(r, 8, Cell.EMPTY);
  const h4 = new Piece('h4', [[0, 0], [0, 1], [0, 2], [0, 3]]);
  const v4 = new Piece('v4', [[0, 0], [1, 0], [2, 0], [3, 0]]);
  const hOnly = new Piece('h2', [[0, 0], [0, 1]]);
  gc.pieces = [hOnly];
  assert.equal(gc.canFitAny(), true);
  // a vertical 4 can only use the vertical slot if it were rotatable — it is not
  gc.pieces = [h4];
  assert.equal(gc.canFitAny(), true);
  gc.pieces = [v4];
  assert.equal(gc.canFitAny(), true);
  for (let r = 0; r < 4; r++) gc.grid.set(r, 8, Cell.BLOCK); // close the vertical slot
  assert.equal(gc.canFitAny(), false, 'a horizontal slot must not rescue a vertical piece');
});

test('there is no rotation API on the game any more', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(3));
  assert.equal('rotatePiece' in gc, false);
});

test('a completed 2x2 bomb square merges immediately and stays merged', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(9));
  for (let r = 4; r < 6; r++) for (let c = 4; c < 6; c++) gc.grid.set(r, c, Cell.BOMB);
  gc.grid.set(5, 5, Cell.EMPTY);           // the 4th bomb lands here
  gc.pieces = [new Piece('dot', [[0, 0]], [1])];
  gc.selectPiece(0);
  gc.setCursor(5, 5);
  assert.equal(gc.placePiece(), true);
  assert.equal(gc.state, GameState.IDLE, 'no line cleared, so no blast');
  assert.equal(gc.grid.count(Cell.LARGE_BOMB), 4);
  assert.equal(gc.grid.count(Cell.BOMB), 0);
});

test('game over when no offered piece fits in its generated orientation', () => {
  const gc = new Game(Difficulty.NORMAL, null, new DetRng(3));
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) gc.grid.set(r, c, Cell.BLOCK);
  gc.grid.set(9, 9, Cell.EMPTY);
  gc.pieces = [new Piece('h2', [[0, 0], [0, 1]])];
  assert.equal(gc.canFitAny(), false);
  gc.pieces = [new Piece('dot', [[0, 0]])];
  assert.equal(gc.canFitAny(), true);
});

test('bomb-piece counter resets on the all-bomb piece and decrements otherwise', () => {
  const cfg = { selectedPieces: ['dot'], bombsPerPiece: 0, bombPieceInterval: 1 };
  const gc = new Game(Difficulty.CUSTOM, cfg, new DetRng(4));
  gc.pieces = [new Piece('dot', [[0, 0]])];
  gc.selectPiece(0);
  gc.setCursor(4, 4);
  gc.placePiece();
  // interval 1 -> counter hits 0 -> the refill contains an all-bomb piece
  assert.ok(gc.pieces.some((p) => p.isBombPiece), 'expected an all-bomb refill');
  assert.equal(gc.pieces.length, 3);
  const bombIdx = gc.pieces.findIndex((p) => p.isBombPiece);
  gc.selectPiece(bombIdx);
  gc.setCursor(5, 5);
  gc.placePiece();
  assert.equal(gc.bombPieceCounter, 1);
});

test('custom config with no pieces falls back to a bomb dot', () => {
  const cfg = { ...defaultCustomConfig(), selectedPieces: [] };
  const gc = new Game(Difficulty.CUSTOM, cfg, new DetRng(5));
  assert.equal(gc.pieces[0].name, 'dot');
  assert.deepEqual(gc.pieces[0].bombs, [1]);
});

test('DetRng is deterministic and shuffle is a stable permutation', () => {
  const a = new DetRng(42);
  const b = new DetRng(42);
  for (let i = 0; i < 10; i++) assert.equal(a.next(), b.next());
  const l1 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const l2 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  new DetRng(7).shuffle(l1);
  new DetRng(7).shuffle(l2);
  assert.deepEqual(l1, l2);
  assert.deepEqual([...l1].sort((x, y) => x - y), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
