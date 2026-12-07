// Blast patterns + BFS chain resolver — ported 1:1 from reference/pygame/blast.py
import { BOARD_COLS, BOARD_ROWS, Cell } from './constants.ts';
import type { Grid } from './grid.ts';

export type CellPair = [number, number];

export interface ChainStep {
  wave: number;
  bombCells: CellPair[];
  blastCells: CellPair[];
  isLargeWave: boolean;
}

export interface ExplosionResult {
  totalFilled: number;
  blastType: string;
  chainSteps: ChainStep[];
  largeBombs: CellPair[];
}

export function range2d(rStart: number, rEnd: number, cStart: number, cEnd: number): CellPair[] {
  const out: CellPair[] = [];
  for (let r = rStart; r < rEnd; r++) for (let c = cStart; c < cEnd; c++) out.push([r, c]);
  return out;
}

export function blastOffsets(total: number): CellPair[] {
  if (total === 1) return [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
  if (total === 2) {
    const offs: CellPair[] = [[0, 0]];
    for (const d of [-2, -1, 1, 2]) {
      offs.push([d, 0]);
      offs.push([0, d]);
    }
    return offs;
  }
  if (total === 3) return range2d(-2, 3, -2, 3);
  if (total === 4) return range2d(-3, 4, -3, 4);
  return range2d(-4, 5, -4, 5);
}

export function largeBombOffsets(): CellPair[] {
  return range2d(-3, 4, -3, 4);
}

export function blastTypeName(total: number): string {
  if (total === 1) return 'Cross';
  if (total === 2) return 'Cross+';
  if (total === 3) return '5x5';
  if (total === 4) return '7x7';
  return '9x9';
}

export function resolve(grid: Grid): ExplosionResult | null {
  const largeBombs = grid.mergeLargeBombs() as CellPair[];
  const fRows = grid.filledRows();
  const fCols = grid.filledCols();
  const total = fRows.length + fCols.length;
  if (total === 0) {
    grid.undoLargeBombs(largeBombs);
    return null;
  }

  const initialBombs = grid.bombsInRc(fRows, fCols) as CellPair[];
  if (initialBombs.length === 0) {
    grid.undoLargeBombs(largeBombs);
    return null;
  }

  const chainSteps: ChainStep[] = [];
  const allExploded = new Set<string>();
  let currentLayer: CellPair[] = initialBombs;

  while (currentLayer.length > 0) {
    const waveBombs: CellPair[] = [];
    const waveCells = new Map<string, CellPair>();
    let isLarge = false;

    for (const [br, bc] of currentLayer) {
      const key = br + ',' + bc;
      if (allExploded.has(key)) continue;
      allExploded.add(key);
      waveBombs.push([br, bc]);

      const isLargeBombCell = grid.get(br, bc) === Cell.LARGE_BOMB;
      const offsets = isLargeBombCell ? largeBombOffsets() : blastOffsets(total);
      if (isLargeBombCell) isLarge = true;

      for (const [dr, dc] of offsets) {
        const gr = br + dr;
        const gc = bc + dc;
        if (gr >= 0 && gr < BOARD_ROWS && gc >= 0 && gc < BOARD_COLS) {
          waveCells.set(gr + ',' + gc, [gr, gc]);
        }
      }
    }

    if (waveBombs.length === 0) break;

    chainSteps.push({
      wave: chainSteps.length,
      bombCells: waveBombs,
      blastCells: [...waveCells.values()],
      isLargeWave: isLarge,
    });

    const nextLayer: CellPair[] = [];
    for (const [r, c] of waveCells.values()) {
      const key = r + ',' + c;
      if (allExploded.has(key)) continue;
      const v = grid.get(r, c);
      if (v === Cell.BOMB || v === Cell.LARGE_BOMB) nextLayer.push([r, c]);
    }
    currentLayer = nextLayer.filter((p) => !allExploded.has(p[0] + ',' + p[1]));
  }

  return {
    totalFilled: total,
    blastType: blastTypeName(total),
    chainSteps,
    largeBombs,
  };
}
