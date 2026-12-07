// Canon constants — TSP edition (1280×720 landscape), ported 1:1 from reference/pygame/constants.py
export const BOARD_ROWS = 10;
export const BOARD_COLS = 10;

export const WINDOW_W = 1280;
export const WINDOW_H = 720;
export const FPS = 60;

export const Cell = {
  EMPTY: 0,
  BLOCK: 1,
  BOMB: 2,
  LARGE_BOMB: 3,
} as const;

export type CellValue = 0 | 1 | 2 | 3;

export const Difficulty = {
  EASY: 'easy',
  NORMAL: 'normal',
  HARD: 'hard',
  CUSTOM: 'custom',
} as const;

export type DifficultyName = (typeof Difficulty)[keyof typeof Difficulty];
export const ALL_DIFFICULTIES: DifficultyName[] = [
  Difficulty.EASY,
  Difficulty.NORMAL,
  Difficulty.HARD,
  Difficulty.CUSTOM,
];

export const GameState = {
  IDLE: 'idle',
  DRAGGING: 'dragging',
  EXPLODING: 'exploding',
  GAME_OVER: 'game_over',
} as const;

export type GameStateName = (typeof GameState)[keyof typeof GameState];

// web/Flutter palette carried through the TSP edition
export const C = {
  BG: 0x0b0b1a,
  BG2: 0x141430,
  FG: 0xd8d8e8,
  DIM: 0x8a8aa2,
  ACC: 0xff6b35,
  BLUE: 0x5b8def,
  RED: 0xe04040,
  PURPLE: 0xb040e0,
  GOLD: 0xffd700,
  BOARD_BG: 0x1a1a3a,
  GRID_LINE: 0x2a2a4a,
  BLOCK: 0x5b8def,
  BLOCK_BORDER: 0x7aafff,
  BOMB: 0xe04040,
  BOMB_BORDER: 0xf06868,
  LARGE_BOMB: 0xb040e0,
  LARGE_BOMB_BORDER: 0xd068f0,
  GHOST_OK: 0x00dc64,
  GHOST_NO: 0xdc0000,
  CURSOR: 0xffd700,
} as const;

export function fmtScore(n: number): string {
  const s = String(n);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return out;
}

export function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

export function rgba(n: number, a: number): string {
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return `rgba(${r},${g},${b},${a})`;
}
