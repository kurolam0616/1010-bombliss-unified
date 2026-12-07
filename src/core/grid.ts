// 10x10 board — ported 1:1 from reference/pygame/grid.py
import { BOARD_COLS, BOARD_ROWS, Cell, type CellValue } from './constants.ts';
import type { Blocks, Piece } from './pieces.ts';

export class Grid {
  data: CellValue[][];

  constructor() {
    this.data = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
      this.data.push(new Array(BOARD_COLS).fill(Cell.EMPTY));
    }
  }

  get(r: number, c: number): CellValue {
    return this.data[r][c];
  }

  set(r: number, c: number, val: CellValue): void {
    this.data[r][c] = val;
  }

  canPlace(blocks: Blocks, r: number, c: number): boolean {
    for (const [br, bc] of blocks) {
      const gr = r + br;
      const gc = c + bc;
      if (gr < 0 || gr >= BOARD_ROWS || gc < 0 || gc >= BOARD_COLS) return false;
      if (this.data[gr][gc] !== Cell.EMPTY) return false;
    }
    return true;
  }

  place(piece: Piece, r: number, c: number): void {
    for (let i = 0; i < piece.blocks.length; i++) {
      const [br, bc] = piece.blocks[i];
      this.data[r + br][c + bc] = piece.bombs[i] === 1 ? Cell.BOMB : Cell.BLOCK;
    }
  }

  filledRows(): number[] {
    const rows: number[] = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
      const row = this.data[r];
      let full = true;
      for (let c = 0; c < BOARD_COLS; c++) if (row[c] === Cell.EMPTY) { full = false; break; }
      if (full) rows.push(r);
    }
    return rows;
  }

  filledCols(): number[] {
    const cols: number[] = [];
    for (let c = 0; c < BOARD_COLS; c++) {
      let full = true;
      for (let r = 0; r < BOARD_ROWS; r++) if (this.data[r][c] === Cell.EMPTY) { full = false; break; }
      if (full) cols.push(c);
    }
    return cols;
  }

  bombsInRc(rowList: number[], colList: number[]): number[][] {
    const seen = new Set<string>();
    const out: number[][] = [];
    for (const r of rowList) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const v = this.data[r][c];
        if (v === Cell.BOMB || v === Cell.LARGE_BOMB) {
          const key = r + ',' + c;
          if (!seen.has(key)) { seen.add(key); out.push([r, c]); }
        }
      }
    }
    for (const c of colList) {
      for (let r = 0; r < BOARD_ROWS; r++) {
        const v = this.data[r][c];
        if (v === Cell.BOMB || v === Cell.LARGE_BOMB) {
          const key = r + ',' + c;
          if (!seen.has(key)) { seen.add(key); out.push([r, c]); }
        }
      }
    }
    out.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    return out;
  }

  mergeLargeBombs(): number[][] {
    const formed: number[][] = [];
    for (let r = 0; r < BOARD_ROWS - 1; r++) {
      for (let c = 0; c < BOARD_COLS - 1; c++) {
        if (
          this.data[r][c] === Cell.BOMB &&
          this.data[r][c + 1] === Cell.BOMB &&
          this.data[r + 1][c] === Cell.BOMB &&
          this.data[r + 1][c + 1] === Cell.BOMB
        ) {
          this.data[r][c] = Cell.LARGE_BOMB;
          this.data[r][c + 1] = Cell.LARGE_BOMB;
          this.data[r + 1][c] = Cell.LARGE_BOMB;
          this.data[r + 1][c + 1] = Cell.LARGE_BOMB;
          formed.push([r, c]);
        }
      }
    }
    return formed;
  }

  undoLargeBombs(positions: number[][]): void {
    for (const [r, c] of positions) {
      for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
        const cr = r + dr;
        const cc = c + dc;
        if (cr < BOARD_ROWS && cc < BOARD_COLS && this.data[cr][cc] === Cell.LARGE_BOMB) {
          this.data[cr][cc] = Cell.BOMB;
        }
      }
    }
  }

  count(val: CellValue): number {
    let n = 0;
    for (const row of this.data) for (const v of row) if (v === val) n++;
    return n;
  }

  clone(): Grid {
    const g = new Grid();
    g.data = this.data.map((row) => row.slice());
    return g;
  }
}
