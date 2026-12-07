// Piece pools + generation — ported 1:1 from reference/pygame/pieces.py
import { Difficulty, type DifficultyName } from './constants.ts';
import type { Rng } from './rng.ts';
import { DetRng } from './rng.ts';

export type Blocks = number[][];

export interface PieceDef {
  name: string;
  blocks: Blocks;
}

export const P1: PieceDef[] = [{ name: 'dot', blocks: [[0, 0]] }];

export const P2: PieceDef[] = [
  { name: 'h2', blocks: [[0, 0], [0, 1]] },
  { name: 'v2', blocks: [[0, 0], [1, 0]] },
];

export const P3: PieceDef[] = [
  { name: 'h3', blocks: [[0, 0], [0, 1], [0, 2]] },
  { name: 'v3', blocks: [[0, 0], [1, 0], [2, 0]] },
  { name: 'L3', blocks: [[0, 0], [1, 0], [1, 1]] },
];

export const P4: PieceDef[] = [
  { name: 'sq', blocks: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { name: 'h4', blocks: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { name: 'v4', blocks: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { name: 'L4', blocks: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { name: 'L4r', blocks: [[0, 0], [0, 1], [1, 0], [2, 0]] },
  { name: 'T4', blocks: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { name: 'S4', blocks: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  { name: 'Z4', blocks: [[0, 0], [0, 1], [1, 1], [1, 2]] },
];

export const P5_LINE: PieceDef[] = [
  { name: 'h5', blocks: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  { name: 'v5', blocks: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]] },
];

export const P5_OTHER: PieceDef[] = [
  { name: 'L5', blocks: [[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]] },
  { name: 'L5r', blocks: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]] },
  { name: 'X5', blocks: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
  { name: 'U5', blocks: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { name: 'W5', blocks: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]] },
];

export const P6: PieceDef[] = [
  { name: 'r23', blocks: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { name: 'r32', blocks: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]] },
];

export const P9: PieceDef[] = [
  {
    name: 'sq9',
    blocks: [
      [0, 0], [0, 1], [0, 2],
      [1, 0], [1, 1], [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
  },
];

const ALL_GROUPS = [P1, P2, P3, P4, P5_LINE, P5_OTHER, P6, P9];

export const ALL_PIECES: Record<string, PieceDef> = {};
for (const group of ALL_GROUPS) for (const def of group) ALL_PIECES[def.name] = def;

export interface PieceGroup {
  label: string;
  pieces: PieceDef[];
}

export const PIECE_GROUPS: PieceGroup[] = [
  { label: '1-block', pieces: P1 },
  { label: '2-block', pieces: P2 },
  { label: '3-block', pieces: P3 },
  { label: '4-block', pieces: P4 },
  { label: '5-straight', pieces: P5_LINE },
  { label: '5-shape', pieces: P5_OTHER },
  { label: '6-block', pieces: P6 },
  { label: '9-block 3x3', pieces: P9 },
];

function dedup(defs: PieceDef[]): PieceDef[] {
  // NORMAL_POOL re-lists sq/L4/L4r/T4 that already live in P4 — python keeps the
  // duplicates (they are separate tuples, equal weight matters). Keep as-is.
  return defs;
}

export const EASY_POOL: PieceDef[] = dedup([...P1, ...P2, ...P3, ...P4, ...P5_LINE]);

export const NORMAL_POOL: PieceDef[] = dedup([
  ...P1, ...P2, ...P3, ...P4, ...P5_LINE, ...P5_OTHER, ...P6,
]);

const SQ = { name: 'sq', blocks: [[0, 0], [0, 1], [1, 0], [1, 1]] };
const L4 = { name: 'L4', blocks: [[0, 0], [1, 0], [2, 0], [2, 1]] };
const L4R = { name: 'L4r', blocks: [[0, 0], [0, 1], [1, 0], [2, 0]] };
const T4 = { name: 'T4', blocks: [[0, 0], [0, 1], [0, 2], [1, 1]] };

export const NORMAL_BOMBS: PieceDef[] = [
  ...P1,
  ...P2,
  ...P3,
  SQ,
  L4,
  L4R,
  T4,
  ...P5_LINE,
  ...P5_OTHER,
];

let hardPool: PieceDef[] | null = null;

function buildHardPool(): PieceDef[] {
  const pool: PieceDef[] = [];
  const weighted: Array<[PieceDef[], number]> = [
    [P2, 1], [P3, 2], [P4, 3], [P5_LINE, 4],
    [P5_OTHER, 6], [P6, 8], [P9, 6],
  ];
  for (const [group, weight] of weighted) {
    for (const entry of group) for (let i = 0; i < weight; i++) pool.push(entry);
  }
  return pool;
}

export function getPool(difficulty: DifficultyName): PieceDef[] {
  if (difficulty === Difficulty.EASY) return EASY_POOL;
  if (difficulty === Difficulty.HARD) {
    if (hardPool === null) hardPool = buildHardPool();
    return hardPool;
  }
  return NORMAL_POOL;
}

export class Piece {
  name: string;
  blocks: Blocks;
  bombs: number[];
  isBombPiece: boolean;

  constructor(name: string, blocks: Blocks, bombs?: number[], isBombPiece = false) {
    this.name = name;
    this.blocks = blocks.map((b) => [b[0], b[1]]);
    this.bombs = bombs ? bombs.slice() : new Array(this.blocks.length).fill(0);
    this.isBombPiece = isBombPiece;
  }

  bbox(): [number, number] {
    let maxR = 0;
    let maxC = 0;
    for (const b of this.blocks) {
      if (b[0] > maxR) maxR = b[0];
      if (b[1] > maxC) maxC = b[1];
    }
    return [maxC + 1, maxR + 1];
  }

  rotateCw(): this {
    this.blocks = rotateBlocks(this.blocks);
    return this;
  }
}

export function rotateBlocks(blocks: Blocks): Blocks {
  if (blocks.length === 0) return blocks.map((b) => [b[0], b[1]]);
  let w = 0;
  for (const b of blocks) if (b[1] > w) w = b[1];
  w += 1;
  const rotated = blocks.map((b) => [b[1], w - 1 - b[0]]);
  let minR = Infinity;
  let minC = Infinity;
  for (const b of rotated) {
    if (b[0] < minR) minR = b[0];
    if (b[1] < minC) minC = b[1];
  }
  return rotated.map((b) => [b[0] - minR, b[1] - minC]);
}

function addBombs(n: number, minBombs: number, maxBombs: number, rng: Rng): number[] {
  const bombs = new Array(n).fill(0);
  const nBombs = rng.randint(minBombs, maxBombs);
  if (nBombs > 0) {
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(i);
    rng.shuffle(idx);
    for (let k = 0; k < Math.min(nBombs, n); k++) bombs[idx[k]] = 1;
  }
  return bombs;
}

export function generatePiece(
  difficulty: DifficultyName,
  pool: PieceDef[] | null = null,
  rng: Rng | null = null,
): Piece {
  const r = rng ?? new DetRng(Date.now() >>> 0);
  const p = pool ?? getPool(difficulty);
  const def = p[r.randrange(p.length)];
  const n = def.blocks.length;
  const [minBombs, maxBombs] =
    difficulty === Difficulty.EASY ? [1, Math.min(2, n)] : [0, 1];
  return new Piece(def.name, def.blocks, addBombs(n, minBombs, maxBombs, r));
}

export function generate3Pieces(difficulty: DifficultyName, rng: Rng | null = null): Piece[] {
  const r = rng ?? new DetRng(Date.now() >>> 0);
  const pieces: Piece[] = [];
  for (let i = 0; i < 3; i++) {
    if (difficulty === Difficulty.EASY) {
      pieces.push(generatePiece(Difficulty.EASY, null, r));
    } else if (difficulty === Difficulty.NORMAL) {
      const pool = r.random() < 0.4 ? NORMAL_BOMBS : NORMAL_POOL;
      pieces.push(generatePiece(Difficulty.NORMAL, pool, r));
    } else {
      pieces.push(generatePiece(Difficulty.HARD, null, r));
    }
  }
  return pieces;
}

export interface CustomConfig {
  selectedPieces: string[];
  bombsPerPiece: number;
  bombPieceInterval: number;
}

export function defaultCustomConfig(): CustomConfig {
  return {
    selectedPieces: NORMAL_POOL.map((d) => d.name),
    bombsPerPiece: 1,
    bombPieceInterval: 5,
  };
}

function buildCustomPool(config: CustomConfig): PieceDef[] {
  const pool: PieceDef[] = [];
  for (const name of config.selectedPieces) {
    if (ALL_PIECES[name]) pool.push(ALL_PIECES[name]);
  }
  return pool;
}

export function generateCustomPiece(config: CustomConfig, rng: Rng | null = null): Piece {
  const r = rng ?? new DetRng(Date.now() >>> 0);
  const pool = buildCustomPool(config);
  if (pool.length === 0) return new Piece('dot', [[0, 0]], [1]);
  const def = pool[r.randrange(pool.length)];
  const n = def.blocks.length;
  const bp = config.bombsPerPiece;
  let minBombs = 0;
  let maxBombs = 0;
  if (bp === 1) maxBombs = 1;
  else if (bp >= 2) { minBombs = 1; maxBombs = 2; }
  return new Piece(def.name, def.blocks, addBombs(n, minBombs, maxBombs, r));
}

export function generate3CustomPieces(config: CustomConfig, rng: Rng | null = null): Piece[] {
  const r = rng ?? new DetRng(Date.now() >>> 0);
  return [generateCustomPiece(config, r), generateCustomPiece(config, r), generateCustomPiece(config, r)];
}

export function makeAllBombs(piece: Piece): Piece {
  piece.bombs = new Array(piece.blocks.length).fill(1);
  piece.isBombPiece = true;
  return piece;
}
