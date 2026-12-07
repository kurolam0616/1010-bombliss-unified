// Game state machine — ported 1:1 from reference/pygame/game.py (pure logic, no DOM)
import {
  BOARD_COLS,
  BOARD_ROWS,
  Difficulty,
  GameState,
  type DifficultyName,
  type GameStateName,
} from './constants.ts';
import { resolve, type ChainStep } from './blast.ts';
import { Grid } from './grid.ts';
import {
  defaultCustomConfig,
  generate3CustomPieces,
  generate3Pieces,
  generateCustomPiece,
  generatePiece,
  makeAllBombs,
  type CustomConfig,
  type Piece,
} from './pieces.ts';
import type { Rng } from './rng.ts';
import { DetRng } from './rng.ts';

export interface GameSummary {
  score: number;
  difficulty: DifficultyName;
  piecesPlaced: number;
  bombsUsed: number;
  maxChain: number;
  cellsCleared: number;
}

export class Game {
  difficulty: DifficultyName;
  customConfig: CustomConfig | null;
  rng: Rng;
  grid: Grid;

  pieces: Piece[] = [];
  score = 0;
  state: GameStateName = GameState.IDLE;

  dragged: Piece | null = null;
  dragIdx = -1;
  cursorR = Math.floor(BOARD_ROWS / 2);
  cursorC = Math.floor(BOARD_COLS / 2);
  cursorActive = false;
  selectedPieceIdx = 0;
  validPos = false;
  dragR = Math.floor(BOARD_ROWS / 2);
  dragC = Math.floor(BOARD_COLS / 2);

  chain: ChainStep[] = [];
  currentWave = 0;
  totalFilled = 0;
  blastType = '';

  totalCleared = 0;
  turnCount = 0;
  bombCount = 0;
  maxChain = 0;

  bombInterval: number;
  bombPieceCounter: number;

  constructor(
    difficulty: DifficultyName = Difficulty.NORMAL,
    customConfig: CustomConfig | null = null,
    rng: Rng | null = null,
  ) {
    this.difficulty = difficulty;
    this.customConfig = difficulty === Difficulty.CUSTOM
      ? (customConfig ?? defaultCustomConfig())
      : null;
    this.rng = rng ?? new DetRng(Date.now() >>> 0);
    this.grid = new Grid();
    this.bombInterval = this.customConfig ? this.customConfig.bombPieceInterval : 5;
    this.bombPieceCounter = this.bombInterval;
    this.pieces = this.genPieces();
  }

  private genPieces(): Piece[] {
    if (this.difficulty === Difficulty.CUSTOM) {
      return generate3CustomPieces(this.effectiveConfig, this.rng);
    }
    return generate3Pieces(this.difficulty, this.rng);
  }

  get effectiveConfig(): CustomConfig {
    return this.customConfig ?? defaultCustomConfig();
  }

  selectPiece(idx: number): void {
    if (idx < 0 || idx >= this.pieces.length) return;
    this.dragged = this.pieces[idx];
    this.dragIdx = idx;
    this.state = GameState.DRAGGING;
    this.cursorActive = true;
    this.syncDrag();
  }

  cycleSelection(direction: number): void {
    if (this.pieces.length === 0) {
      this.selectedPieceIdx = -1;
      return;
    }
    const n = this.pieces.length;
    this.selectedPieceIdx = (((this.selectedPieceIdx + direction) % n) + n) % n;
    this.cursorActive = true;
  }

  selectCurrent(): void {
    if (this.selectedPieceIdx >= 0 && this.selectedPieceIdx < this.pieces.length) {
      this.selectPiece(this.selectedPieceIdx);
    }
  }

  moveCursor(dr: number, dc: number): void {
    this.cursorR = Math.max(0, Math.min(BOARD_ROWS - 1, this.cursorR + dr));
    this.cursorC = Math.max(0, Math.min(BOARD_COLS - 1, this.cursorC + dc));
    this.cursorActive = true;
    if (this.state === GameState.DRAGGING) this.syncDrag();
  }

  setCursor(r: number, c: number): void {
    this.cursorR = Math.max(0, Math.min(BOARD_ROWS - 1, r));
    this.cursorC = Math.max(0, Math.min(BOARD_COLS - 1, c));
    this.cursorActive = true;
    this.syncDrag();
  }

  // Rotation was removed in v3.2.0 (RULES.md §1): pieces are placed as generated.
  // No rotate action exists in the control model either, so nothing can reach it.

  cancelDrag(): void {
    this.state = GameState.IDLE;
    this.dragged = null;
    this.dragIdx = -1;
  }

  placePiece(): boolean {
    if (this.dragged === null || !this.validPos) {
      this.state = GameState.IDLE;
      this.dragged = null;
      this.dragIdx = -1;
      return false;
    }
    this.grid.place(this.dragged, this.dragR, this.dragC);
    let bombs = 0;
    for (const b of this.dragged.bombs) if (b === 1) bombs++;
    this.bombCount += bombs;

    if (this.dragged.isBombPiece) {
      this.bombPieceCounter = this.bombInterval;
    } else if (this.bombPieceCounter > 0) {
      this.bombPieceCounter -= 1;
    }

    this.pieces.splice(this.dragIdx, 1);
    this.dragged = null;
    this.dragIdx = -1;
    this.turnCount += 1;

    // v3.2.0: a completed 2x2 bomb square becomes a large bomb the moment it is
    // placed, and stays that way (the reference merged only inside the resolver and
    // undid it when nothing exploded, so the square was invisible until a line went).
    this.grid.mergeLargeBombs();

    const result = resolve(this.grid);
    if (result !== null) {
      this.state = GameState.EXPLODING;
      this.chain = result.chainSteps;
      this.currentWave = 0;
      this.totalFilled = result.totalFilled;
      this.blastType = result.blastType;
      this.maxChain = Math.max(this.maxChain, result.chainSteps.length);
    } else {
      this.endTurn();
    }
    return true;
  }

  advanceWave(): void {
    if (this.currentWave < this.chain.length) {
      for (const [r, c] of this.chain[this.currentWave].blastCells) {
        if (this.grid.get(r, c) !== 0) {
          this.grid.set(r, c, 0);
          this.totalCleared += 1;
          this.score += 1 * (1 + this.currentWave) + this.totalFilled;
        }
      }
      this.currentWave += 1;
    }
    if (this.currentWave >= this.chain.length) this.endTurn();
  }

  endTurn(): void {
    while (this.pieces.length < 3) {
      if (this.bombInterval > 0 && this.bombPieceCounter === 0) {
        const p = this.difficulty === Difficulty.CUSTOM
          ? generateCustomPiece(this.effectiveConfig, this.rng)
          : generatePiece(this.difficulty, null, this.rng);
        makeAllBombs(p);
        this.pieces.push(p);
      } else {
        this.pieces.push(
          this.difficulty === Difficulty.CUSTOM
            ? generateCustomPiece(this.effectiveConfig, this.rng)
            : generatePiece(this.difficulty, null, this.rng),
        );
      }
    }
    this.state = this.canFitAny() ? GameState.IDLE : GameState.GAME_OVER;
  }

  canFitAny(): boolean {
    // v3.2.0: no rotation, so the fit check is the generated orientation only
    for (const piece of this.pieces) {
      for (let r = 0; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) {
          if (this.grid.canPlace(piece.blocks, r, c)) return true;
        }
      }
    }
    return false;
  }

  syncDrag(): void {
    this.dragR = this.cursorR;
    this.dragC = this.cursorC;
    if (this.dragged !== null) {
      this.validPos = this.grid.canPlace(this.dragged.blocks, this.dragR, this.dragC);
    }
  }

  getStateSummary(): GameSummary {
    return {
      score: this.score,
      difficulty: this.difficulty,
      piecesPlaced: this.turnCount,
      bombsUsed: this.bombCount,
      maxChain: this.maxChain,
      cellsCleared: this.totalCleared,
    };
  }
}

// Snapshot used by the parity harness and by the __app.state() gate hook.
export interface GameSnapshot {
  state: string;
  score: number;
  grid: number[][];
  cursor: [number, number];
  selected: number;
  dragIdx: number;
  dragPos: [number, number];
  validPos: boolean;
  pieces: Array<{ name: string; blocks: number[][]; bombs: number[]; all: boolean }>;
  chain: Array<{ wave: number; bombs: number[][]; cells: number[][]; large: boolean }>;
  wave: number;
  totalFilled: number;
  blastType: string;
  counter: number;
  interval: number;
  turns: number;
  bombs: number;
  cleared: number;
  maxChain: number;
  rngState: number;
}

export function snapshot(g: Game): GameSnapshot {
  return {
    state: g.state,
    score: g.score,
    grid: g.grid.data.map((row) => row.slice()),
    cursor: [g.cursorR, g.cursorC],
    selected: g.selectedPieceIdx,
    dragIdx: g.dragIdx,
    dragPos: [g.dragR, g.dragC],
    validPos: g.validPos,
    pieces: g.pieces.map((p) => ({
      name: p.name,
      blocks: p.blocks.map((b) => [b[0], b[1]]),
      bombs: p.bombs.slice(),
      all: p.isBombPiece,
    })),
    chain: g.chain.map((s) => ({
      wave: s.wave,
      bombs: s.bombCells.map((p) => [p[0], p[1]]),
      cells: s.blastCells.map((p) => [p[0], p[1]]),
      large: s.isLargeWave,
    })),
    wave: g.currentWave,
    totalFilled: g.totalFilled,
    blastType: g.blastType,
    counter: g.bombPieceCounter,
    interval: g.bombInterval,
    turns: g.turnCount,
    bombs: g.bombCount,
    cleared: g.totalCleared,
    maxChain: g.maxChain,
    rngState: (g.rng as unknown as { s: number }).s ?? 0,
  };
}
