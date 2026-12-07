// Screens — mirror reference/pygame/screens.py structure and copy.
import { C, Difficulty, GameState, fmtScore, hex, rgba, type DifficultyName } from '../core/constants.ts';
import { Game, type GameSummary } from '../core/game.ts';
import {
  PIECE_GROUPS, defaultCustomConfig, type CustomConfig, type Piece,
} from '../core/pieces.ts';
import type { InputHub } from './input.ts';
import {
  BOARD_H, BOARD_W, BOARD_X, BOARD_Y, CELL, CUSTOM, MOVE_REPEAT_MS, MAX_PARTICLES, LOGICAL_H,
  LOGICAL_W, PANEL_H, PANEL_W, PANEL_X, PANEL_Y, TOUCH_BTN_GAP, TOUCH_BTN_H,
  TRAY_GAP, TRAY_SLOT, TRAY_SLOT_W, INPUT_BUFFER_MS, POP_MS, CLEAR_MS, SCORE_ROLL_MS,
  WAVE_MIN_DWELL_MS, waveMs,
} from './layout.ts';
import { Renderer } from './renderer.ts';
import { sound } from './audio.ts';
import { bestScore, recordBest, saveSettings, type Settings } from './storage.ts';

const DIFF_LABELS: Record<string, string> = {
  easy: 'EASY', normal: 'NORMAL', hard: 'HARD', custom: 'CUSTOM',
};

interface Rect { x: number; y: number; w: number; h: number }

export type UiMode = 'touch' | 'pad' | 'key';

function inRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

// ─────────────────────────────────────────────────────────────
// Menu (reference/pygame/ui.py)
// ─────────────────────────────────────────────────────────────
export class Menu {
  labels: string[];
  focus = 0;
  horizontal = false;

  constructor(labels: string[]) {
    this.labels = labels.slice();
  }

  move(d: number) {
    const n = this.labels.length;
    if (!n) return;
    this.focus = (((this.focus + d) % n) + n) % n;
  }

  handle(im: InputHub): ['confirm' | 'back' | 'move' | 'hnav' | 'vnav', number] | null {
    const nav = im.navDir();
    if (nav) {
      if (this.horizontal) {
        if (nav.dc) { this.move(nav.dc); return ['move', this.focus]; }
        if (nav.dr) return ['vnav', nav.dr];
      } else {
        if (nav.dr) { this.move(nav.dr); return ['move', this.focus]; }
        if (nav.dc) return ['hnav', nav.dc];
      }
    }
    if (im.consume('confirm')) return ['confirm', this.focus];
    if (im.consume('back')) return ['back', this.focus];
    return null;
  }
}

// ─────────────────────────────────────────────────────────────
// TitleScreen
// ─────────────────────────────────────────────────────────────
export class TitleScreen {
  ITEMS: DifficultyName[] = [Difficulty.EASY, Difficulty.NORMAL, Difficulty.HARD, Difficulty.CUSTOM];
  labels = ['EASY', 'NORMAL', 'HARD', 'CUSTOM', 'QUIT'];
  menu = new Menu(this.labels);
  settings: Settings;

  constructor(settings: Settings) {
    this.settings = settings;
    this.menu.focus = 1;
  }

  handle(im: InputHub): { kind: 'start' | 'custom' | 'quit' } | null {
    const a = this.menu.handle(im);
    if (!a) return null;
    const [kind, idx] = a;
    if (kind === 'move') { sound.play('menu_move'); return null; }
    if (kind === 'confirm') {
      sound.play('confirm');
      if (idx === 4) return { kind: 'quit' };
      if (idx === 3) return { kind: 'custom' };
      return { kind: 'start' };
    }
    if (kind === 'back') return { kind: 'quit' };
    return null;
  }

  tap(x: number, y: number): { kind: 'start' | 'custom' | 'quit' } | null {
    let yy = 285;
    for (let i = 0; i < this.labels.length; i++) {
      if (x >= LOGICAL_W / 2 - 210 && x <= LOGICAL_W / 2 + 210 && y >= yy && y <= yy + 58) {
        this.menu.focus = i;
        sound.play('confirm');
        if (i === 4) return { kind: 'quit' };
        if (i === 3) return { kind: 'custom' };
        return { kind: 'start' };
      }
      yy += 72;
    }
    return null;
  }

  draw(r: Renderer, t: number, mode: UiMode) {
    r.setScreen('title');
    const g = r.ctx;
    g.fillStyle = hex(C.BG);
    g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    const grd = g.createRadialGradient(LOGICAL_W / 2, 160, 20, LOGICAL_W / 2, 160, 420);
    grd.addColorStop(0, 'rgba(52,58,120,0.42)');
    grd.addColorStop(1, 'rgba(26,26,64,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, LOGICAL_W, 560);

    r.text('1010!', 110, C.FG, LOGICAL_W / 2, 150, { bold: true, align: 'center', maxWidth: 900, maxHeight: 150 });
    r.text('BOMBLISS', 34, C.RED, LOGICAL_W / 2, 218, { bold: true, align: 'center', maxWidth: 900 });

    let y = 285;
    for (let i = 0; i < this.labels.length; i++) {
      const sel = i === this.menu.focus;
      const x = LOGICAL_W / 2 - 210;
      r.roundRect(x, y, 420, 58, 12, sel ? 'rgb(26,26,64)' : 'rgb(18,18,44)',
        sel ? null : 'rgb(58,58,92)', 1);
      if (sel) r.flashBorder(x, y, 420, 58, t, 12, 3);
      if (sel) {
        r.text('▶', 30, r.flashColor(t).css, x + 26, y + 29, { bold: true, align: 'center', maxWidth: 40 });
      }
      r.text(this.labels[i], 26, sel ? C.FG : C.DIM, x + 210, y + 29,
        { bold: sel, align: 'center', maxWidth: 360 });
      if (i < 4) {
        const b = bestScore(this.settings, this.ITEMS[i]);
        if (b > 0) {
          r.text('BEST ' + fmtScore(b), 16, C.GOLD, x + 420 - 24, y + 29, { align: 'right', maxWidth: 180 });
        }
      }
      y += 72;
    }

    const hint = mode === 'touch'
      ? 'TAP AN OPTION'
      : mode === 'pad'
        ? 'D-PAD SELECT   A CONFIRM   B BACK'
        : '↑↓ SELECT   ENTER CONFIRM   ESC BACK';
    r.text(hint, 18, C.DIM, LOGICAL_W / 2, LOGICAL_H - 40, { align: 'center', maxWidth: 900 });
  }
}

// ─────────────────────────────────────────────────────────────
// CustomConfigScreen
// ─────────────────────────────────────────────────────────────
export class CustomScreen {
  static ROW_H = 44;
  static BOMB_OPTIONS = ['OFF', '1', '2'];
  static INTERVAL_OPTIONS = ['OFF', '3', '5', '7', '10'];
  static W = CUSTOM.W;
  static H = CUSTOM.H;
  static LABEL_TOP = CUSTOM.LABEL_TOP;
  static GROUP_TOP = CUSTOM.GROUP_TOP;
  static GROUP_STEP = CUSTOM.GROUP_STEP;
  static GROUP_H = CUSTOM.GROUP_H;
  static BOMB_LABEL_Y = CUSTOM.BOMB_LABEL_Y;
  static BOMB_ROW_Y = CUSTOM.BOMB_ROW_Y;
  static INT_LABEL_Y = CUSTOM.INT_LABEL_Y;
  static INT_ROW_Y = CUSTOM.INT_ROW_Y;
  static BTN_Y = CUSTOM.BTN_Y;
  static BTN_H = CUSTOM.BTN_H;

  cfg: CustomConfig;
  mode: 'groups' | 'pieces' = 'groups';
  groupFocus = 0;
  pieceFocus = 0;
  bombOpt: number;
  intervalOpt: number;

  constructor(config: CustomConfig | null) {
    this.cfg = config ? { ...config, selectedPieces: config.selectedPieces.slice() } : defaultCustomConfig();
    this.bombOpt = this.cfg.bombsPerPiece;
    const idx = [0, 3, 5, 7, 10].indexOf(this.cfg.bombPieceInterval);
    this.intervalOpt = idx >= 0 ? idx : 1;
  }

  rowCount(): number {
    return PIECE_GROUPS.length + 4;
  }

  isSelected(name: string): boolean {
    return this.cfg.selectedPieces.includes(name);
  }

  groupState(group: number): 'all' | 'partial' | 'none' {
    const names = PIECE_GROUPS[group].pieces.map((p) => p.name);
    const sel = names.filter((n) => this.isSelected(n)).length;
    if (sel === 0) return 'none';
    if (sel === names.length) return 'all';
    return 'partial';
  }

  toggleGroup(group: number) {
    const names = PIECE_GROUPS[group].pieces.map((p) => p.name);
    const all = names.every((n) => this.isSelected(n));
    if (all) this.cfg.selectedPieces = this.cfg.selectedPieces.filter((n) => !names.includes(n));
    else for (const n of names) if (!this.isSelected(n)) this.cfg.selectedPieces.push(n);
  }

  togglePiece(name: string) {
    if (this.isSelected(name)) this.cfg.selectedPieces = this.cfg.selectedPieces.filter((n) => n !== name);
    else this.cfg.selectedPieces.push(name);
  }

  handle(im: InputHub): { kind: 'start'; config: CustomConfig } | { kind: 'back' } | null {
    return this.mode === 'pieces' ? this.handlePieces(im) : this.handleGroups(im);
  }

  private handleGroups(im: InputHub): { kind: 'start'; config: CustomConfig } | { kind: 'back' } | null {
    const nav = im.navDir();
    if (nav) {
      const { dr, dc } = nav;
      if (this.groupFocus === PIECE_GROUPS.length && dc) {
        this.bombOpt = (this.bombOpt + dc + 3) % 3;
        sound.play('menu_move');
        return null;
      }
      if (this.groupFocus === PIECE_GROUPS.length + 1 && dc) {
        this.intervalOpt = (this.intervalOpt + dc + 5) % 5;
        sound.play('menu_move');
        return null;
      }
      if (dr) {
        this.groupFocus = (this.groupFocus + dr + this.rowCount()) % this.rowCount();
        sound.play('menu_move');
        return null;
      }
    }
    if (im.consume('confirm')) {
      sound.play('confirm');
      if (this.groupFocus < PIECE_GROUPS.length) {
        this.mode = 'pieces';
        this.pieceFocus = 0;
        return null;
      }
      if (this.groupFocus === PIECE_GROUPS.length + 2) {
        if (this.cfg.selectedPieces.length === 0) this.cfg.selectedPieces = ['dot'];
        this.cfg.bombsPerPiece = this.bombOpt;
        this.cfg.bombPieceInterval = [0, 3, 5, 7, 10][this.intervalOpt];
        return { kind: 'start', config: this.cfg };
      }
      if (this.groupFocus === PIECE_GROUPS.length + 3) return { kind: 'back' };
      return null;
    }
    if (im.consume('back')) { sound.play('cancel'); return { kind: 'back' }; }
    return null;
  }

  private handlePieces(im: InputHub): { kind: 'start'; config: CustomConfig } | { kind: 'back' } | null {
    const group = PIECE_GROUPS[this.groupFocus].pieces;
    const nChips = group.length + 1;
    const nav = im.navDir();
    if (nav) {
      if (nav.dc) {
        this.pieceFocus = (this.pieceFocus + nav.dc + nChips) % nChips;
        sound.play('menu_move');
      } else if (nav.dr) {
        this.mode = 'groups';
        sound.play('cancel');
      }
      return null;
    }
    if (im.consume('confirm')) {
      if (this.pieceFocus === 0) this.toggleGroup(this.groupFocus);
      else this.togglePiece(group[this.pieceFocus - 1].name);
      sound.play('confirm');
      return null;
    }
    if (im.consume('back')) { this.mode = 'groups'; sound.play('cancel'); return null; }
    return null;
  }

  tap(px: number, py: number): { kind: 'start'; config: CustomConfig } | { kind: 'back' } | null {
    const W = CustomScreen.W;
    const H = CustomScreen.H;
    const x = (LOGICAL_W - W) / 2;
    const y = (LOGICAL_H - H) / 2;

    if (this.mode === 'pieces') {
      const group = PIECE_GROUPS[this.groupFocus].pieces;
      const n = group.length + 1;
      const totalW = n * 110;
      const cx = x + (980 - totalW) / 2;
      const cy = y + 300;
      for (let i = 0; i < n; i++) {
        if (inRect(px, py, { x: cx + i * 110, y: cy, w: 100, h: 130 })) {
          this.pieceFocus = i;
          if (i === 0) this.toggleGroup(this.groupFocus);
          else this.togglePiece(group[i - 1].name);
          sound.play('confirm');
          return null;
        }
      }
      this.mode = 'groups';
      sound.play('cancel');
      return null;
    }

    const startRect = { x: x + W * 0.3 - 40, y: y + CustomScreen.BTN_Y, w: 190, h: CustomScreen.BTN_H };
    const backRect = { x: x + W * 0.7 - 40, y: y + CustomScreen.BTN_Y, w: 190, h: CustomScreen.BTN_H };
    if (inRect(px, py, startRect)) {
      if (this.cfg.selectedPieces.length === 0) this.cfg.selectedPieces = ['dot'];
      this.cfg.bombsPerPiece = this.bombOpt;
      this.cfg.bombPieceInterval = [0, 3, 5, 7, 10][this.intervalOpt];
      sound.play('confirm');
      return { kind: 'start', config: this.cfg };
    }
    if (inRect(px, py, backRect)) {
      sound.play('cancel');
      return { kind: 'back' };
    }

    for (let gi = 0; gi < PIECE_GROUPS.length; gi++) {
      const rect = { x: x + 30, y: y + CustomScreen.GROUP_TOP + gi * CustomScreen.GROUP_STEP,
        w: 560, h: CustomScreen.GROUP_H };
      if (inRect(px, py, rect)) {
        if (this.groupFocus === gi) { this.mode = 'pieces'; this.pieceFocus = 0; sound.play('confirm'); }
        else { this.groupFocus = gi; sound.play('menu_move'); }
        return null;
      }
    }
    const bombRowY = y + CustomScreen.BOMB_ROW_Y;
    const intRowY = y + CustomScreen.INT_ROW_Y;
    for (let i = 0; i < 3; i++) {
      if (inRect(px, py, { x: x + 300 + i * 92, y: bombRowY, w: 84, h: 36 })) {
        this.groupFocus = PIECE_GROUPS.length;
        this.bombOpt = i;
        sound.play('menu_move');
        return null;
      }
    }
    for (let i = 0; i < 5; i++) {
      if (inRect(px, py, { x: x + 300 + i * 92, y: intRowY, w: 84, h: 36 })) {
        this.groupFocus = PIECE_GROUPS.length + 1;
        this.intervalOpt = i;
        sound.play('menu_move');
        return null;
      }
    }
    return null;
  }

  draw(r: Renderer, t: number) {
    r.setScreen('custom');
    const W = CustomScreen.W;
    const H = CustomScreen.H;
    const x = (LOGICAL_W - W) / 2;
    const y = (LOGICAL_H - H) / 2;
    // heavier than the modal overlay: the title menu behind must not read as part
    // of this screen (it showed through at the reference's 0.71 alpha)
    r.ctx.fillStyle = 'rgba(0,0,0,0.88)';
    r.ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    r.roundRect(x, y, W, H, 16, 'rgba(20,20,58,0.96)', 'rgba(255,107,53,0.47)', 2);
    r.text('CUSTOM MODE', 32, C.ACC, x + W / 2, y + 36, { bold: true, align: 'center', maxWidth: W - 80 });
    if (this.mode === 'pieces') this.drawPieceMode(r, x, y, t);
    else this.drawGroupsMode(r, x, y, t);
  }

  private drawGroupsMode(r: Renderer, x: number, y: number, t: number) {
    r.text('PIECE SELECTION', 16, C.DIM, x + 36, y + CustomScreen.LABEL_TOP, { bold: true, maxWidth: 400 });
    for (let gi = 0; gi < PIECE_GROUPS.length; gi++) {
      const group = PIECE_GROUPS[gi];
      const sel = gi === this.groupFocus;
      const gy = y + CustomScreen.GROUP_TOP + gi * CustomScreen.GROUP_STEP;
      r.roundRect(x + 30, gy, 560, CustomScreen.GROUP_H, 8, 'rgb(22,22,56)');
      if (sel) r.flashBorder(x + 30, gy, 560, CustomScreen.GROUP_H, t, 8, 3);
      const st = this.groupState(gi);
      const mark = st === 'all' ? '■ ALL' : st === 'partial' ? '▣ PART' : '□';
      const color = st === 'all' ? C.BLUE : st === 'partial' ? C.GOLD : C.DIM;
      r.text(group.label, 20, sel ? C.FG : C.DIM, x + 44, gy + CustomScreen.GROUP_H / 2,
        { bold: sel, maxWidth: 380 });
      r.text(mark, 16, color, x + 560, gy + CustomScreen.GROUP_H / 2, { bold: true, align: 'center', maxWidth: 120 });
    }
    r.text('BOMBS PER PIECE', 16, C.DIM, x + 36, y + CustomScreen.BOMB_LABEL_Y, { bold: true, maxWidth: 400 });
    this.drawSelectorRow(r, x, y + CustomScreen.BOMB_ROW_Y, t, CustomScreen.BOMB_OPTIONS,
      this.bombOpt, PIECE_GROUPS.length);
    r.text('ALL-BOMB EVERY N TURNS', 16, C.DIM, x + 36, y + CustomScreen.INT_LABEL_Y,
      { bold: true, maxWidth: 400 });
    this.drawSelectorRow(r, x, y + CustomScreen.INT_ROW_Y, t, CustomScreen.INTERVAL_OPTIONS,
      this.intervalOpt, PIECE_GROUPS.length + 1);

    const startRect = { x: x + CustomScreen.W * 0.3 - 40, y: y + CustomScreen.BTN_Y, w: 190, h: CustomScreen.BTN_H };
    const backRect = { x: x + CustomScreen.W * 0.7 - 40, y: y + CustomScreen.BTN_Y, w: 190, h: CustomScreen.BTN_H };
    this.drawButton(r, startRect, 'START GAME', t, PIECE_GROUPS.length + 2);
    this.drawButton(r, backRect, 'BACK', t, PIECE_GROUPS.length + 3);
  }

  private drawSelectorRow(r: Renderer, x: number, y: number, t: number, options: string[],
                          current: number, focusRow: number) {
    for (let i = 0; i < options.length; i++) {
      const ox = x + 300 + i * 92;
      const sel = i === current;
      const focus = this.groupFocus === focusRow;
      r.roundRect(ox, y, 84, 36, 18, 'rgb(22,22,56)');
      if (focus && sel) r.flashBorder(ox, y, 84, 36, t, 18, 2);
      if (sel) r.roundRect(ox, y, 84, 36, 18, null, hex(C.ACC), 2);
      r.text(options[i], 18, sel ? C.ACC : C.DIM, ox + 42, y + 18, { bold: sel, align: 'center', maxWidth: 76 });
    }
  }

  private drawButton(r: Renderer, rect: Rect, label: string, t: number, focusRow: number) {
    const focus = this.groupFocus === focusRow;
    r.roundRect(rect.x, rect.y, rect.w, rect.h, 10, focus ? hex(C.ACC) : 'rgb(26,26,64)');
    if (focus) r.flashBorder(rect.x, rect.y, rect.w, rect.h, t, 10, 3);
    r.text(label, 20, focus ? 0xffffff : C.DIM, rect.x + rect.w / 2, rect.y + rect.h / 2,
      { bold: focus, align: 'center', maxWidth: rect.w - 20 });
  }

  private drawPieceMode(r: Renderer, x: number, y: number, t: number) {
    const group = PIECE_GROUPS[this.groupFocus];
    r.text(`${group.label.toUpperCase()}  —  ←→ SELECT    A TOGGLE    B BACK`, 18, C.DIM,
      x + 490, y + 80, { align: 'center', maxWidth: 720 });
    const chips: Array<[string, Piece | null]> = [['ALL', null]];
    for (const def of group.pieces) chips.push([def.name, { name: def.name, blocks: def.blocks, bombs: def.blocks.map(() => 0), isBombPiece: false } as Piece]);
    const n = chips.length;
    const totalW = n * 110;
    const cx = x + (980 - totalW) / 2;
    const cy = y + 300;
    for (let i = 0; i < n; i++) {
      const [name, piece] = chips[i];
      const rx = cx + i * 110;
      const sel = i === this.pieceFocus;
      const selected = i === 0 || this.isSelected(name);
      r.roundRect(rx, cy, 100, 130, 10, 'rgb(22,22,56)');
      if (selected) {
        r.roundRect(rx, cy, 100, 130, 10, null, hex(C.BLUE), 2);
        r.ctx.strokeStyle = hex(C.BLUE);
        r.ctx.lineWidth = 3;
        r.ctx.beginPath();
        r.ctx.moveTo(rx + 8, cy + 8); r.ctx.lineTo(rx + 20, cy + 20);
        r.ctx.moveTo(rx + 8, cy + 20); r.ctx.lineTo(rx + 20, cy + 8);
        r.ctx.stroke();
      }
      if (sel) r.flashBorder(rx, cy, 100, 130, t, 10, 3);
      if (!piece) {
        r.text('ALL', 20, sel ? C.FG : C.DIM, rx + 50, cy + 65, { bold: sel, align: 'center', maxWidth: 90 });
      } else {
        r.drawPiecePreview(piece, rx + 50, cy + 58, 18);
        r.text(name, 13, C.DIM, rx + 50, cy + 130 - 16, { align: 'center', maxWidth: 92 });
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────
// Modal
// ─────────────────────────────────────────────────────────────
type BodyLine = [string, number, number, boolean];

export class Modal {
  title: string;
  bodyLines: BodyLine[];
  buttons: string[];
  menu: Menu;
  w = 560;
  h: number;
  armedAt = 0;

  constructor(title: string, bodyLines: BodyLine[], buttons: string[]) {
    this.title = title;
    this.bodyLines = bodyLines;
    this.buttons = buttons;
    this.menu = new Menu(buttons);
    // the reference's 330 px base left a large empty middle on a 3-line card
    this.h = 180 + bodyLines.length * 26 + buttons.length * 64;
  }

  handle(im: InputHub, nowMs: number): ['button' | 'back', number] | null {
    const a = this.menu.handle(im);
    if (!a) return null;
    const [kind, idx] = a;
    if (kind === 'confirm') {
      if (nowMs < this.armedAt) return null;
      return ['button', idx];
    }
    if (kind === 'back') return ['back', idx];
    if (kind === 'move') sound.play('menu_move');
    return null;
  }

  buttonRects(): Rect[] {
    const x = (LOGICAL_W - this.w) / 2;
    const y = (LOGICAL_H - this.h) / 2;
    const out: Rect[] = [];
    for (let i = 0; i < this.buttons.length; i++) {
      const by = y + this.h - 60 * (this.buttons.length - i);
      out.push({ x: x + 70, y: by - 30, w: this.w - 140, h: 52 });
    }
    return out;
  }

  hitButton(px: number, py: number): number | null {
    const rects = this.buttonRects();
    for (let i = 0; i < rects.length; i++) if (inRect(px, py, rects[i])) return i;
    return null;
  }

  draw(r: Renderer, t: number) {
    const x = (LOGICAL_W - this.w) / 2;
    const y = (LOGICAL_H - this.h) / 2;
    r.ctx.fillStyle = 'rgba(0,0,0,0.71)';
    r.ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    r.roundRect(x, y, this.w, this.h, 16, 'rgba(20,20,58,0.96)', 'rgba(255,107,53,0.47)', 2);
    r.text(this.title, 34, C.FG, x + this.w / 2, y + 40, { bold: true, align: 'center', maxWidth: this.w - 60 });
    let yy = y + 84;
    for (const [line, size, color, bold] of this.bodyLines) {
      r.text(line, size, color, x + this.w / 2, yy, { bold, align: 'center', maxWidth: this.w - 70 });
      yy += 26;
    }
    const rects = this.buttonRects();
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      const sel = i === this.menu.focus;
      r.roundRect(rect.x, rect.y, rect.w, rect.h, 10, sel ? 'rgb(34,34,82)' : 'rgb(24,24,60)');
      if (sel) r.flashBorder(rect.x, rect.y, rect.w, rect.h, t, 10, 3);
      r.text(this.buttons[i], 22, sel ? C.FG : C.DIM, rect.x + rect.w / 2, rect.y + rect.h / 2,
        { bold: sel, align: 'center', maxWidth: rect.w - 24 });
    }
  }
}

// ─────────────────────────────────────────────────────────────
// GameScreen
// ─────────────────────────────────────────────────────────────
interface Particle {
  x: number; y: number; vx: number; vy: number; life: number;
  color: string; size: number; g: number;
}
interface Shockwave { x: number; y: number; t0: number; hue: number }
interface ClearFx { r: number; c: number; value: number; t0: number }
interface PopFx { r: number; c: number; t0: number }

export class GameScreen {
  game: Game;
  settings: Settings;
  onExit: () => void;
  onRestart: () => void;

  paused = false;
  goShown = false;
  pauseModal: Modal | null = null;
  goModal: Modal | null = null;
  isNewBest = false;

  // presentation state (never read by src/core)
  timeMs = 0;
  waveTimer = 0;
  chainLabel: string[] | null = null;
  chainHoldUntil = 0;
  particles: Particle[] = [];
  shockwaves: Shockwave[] = [];
  clears: ClearFx[] = [];
  pops: PopFx[] = [];
  flashAt = -1e9;
  flashAlpha = 0;
  shakeUntil = 0;
  shakeDur = 250;
  shakeAmp = 0;
  scoreShown = 0;
  scorePopAt = -1e9;
  bufferedAt = -1e9;
  landedTurn = 0;

  moveRepeatAt = 0;
  private lastHoldDir: [number, number] | null = null;
  private bombWarned = false;
  private rngState = 12345;
  private reduced = false;

  constructor(game: Game, settings: Settings, onExit: () => void, onRestart: () => void) {
    this.game = game;
    this.settings = settings;
    this.onExit = onExit;
    this.onRestart = onRestart;
    try {
      this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch { /* not in a browser */ }
    this.scoreShown = 0;
  }

  private rand(): number {
    let x = this.rngState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
  }

  private buzz(ms: number) {
    if (this.reduced) return;
    try { navigator.vibrate?.(ms); } catch { /* no haptics */ }
  }

  // ── input ──
  handle(im: InputHub, dtMs: number, nowMs: number) {
    this.timeMs += dtMs;
    const g = this.game;

    if (this.pauseModal) {
      const action = this.pauseModal.handle(im, nowMs);
      if (action) {
        const [kind, idx] = action;
        if (kind === 'button') {
          if (idx === 0) { this.paused = false; this.pauseModal = null; sound.play('confirm'); }
          else if (idx === 1) { this.pauseModal = null; this.onRestart(); }
          else { this.pauseModal = null; this.onExit(); }
        } else {
          this.paused = false;
          this.pauseModal = null;
          sound.play('cancel');
        }
      }
      return;
    }

    if (this.goModal) {
      const action = this.goModal.handle(im, nowMs);
      if (action) {
        const [kind, idx] = action;
        if (kind === 'button') {
          if (idx === 0) this.onRestart();
          else this.onExit();
        } else {
          this.onRestart();
        }
      }
      return;
    }

    if (im.consume('mute')) { this.toggleMute(); return; }

    if (g.state === GameState.GAME_OVER) {
      this.showGameOver(nowMs);
      return;
    }

    if (im.consume('pause')) { this.togglePause(nowMs); return; }

    // During a chain the player is never locked out: confirm accelerates the wave
    // (earliest at WAVE_MIN_DWELL_MS) and the press is remembered if it came early.
    if (g.state === GameState.EXPLODING) {
      if (im.consume('confirm')) {
        if (this.waveTimer >= WAVE_MIN_DWELL_MS) this.advanceWaveNow();
        else this.bufferedAt = this.timeMs;
      }
      return;
    }

    if (g.state === GameState.DRAGGING) this.handleDragging(im, dtMs);
    else if (g.state === GameState.IDLE) this.handleIdle(im);
  }

  private handleIdle(im: InputHub) {
    const g = this.game;
    const nav = im.navDir();
    if (nav) {
      if (nav.dc) { g.cycleSelection(nav.dc); sound.play('menu_move'); }
      else if (nav.dr) g.moveCursor(nav.dr, 0);
    }
    if (im.consume('cycleLeft')) { g.cycleSelection(-1); sound.play('menu_move'); }
    else if (im.consume('cycleRight')) { g.cycleSelection(1); sound.play('menu_move'); }

    if (im.consume('confirm')) {
      if (g.selectedPieceIdx < g.pieces.length) {
        g.selectCurrent();
        sound.play('confirm');
        this.buzz(6);
      }
    } else if (im.consume('back')) {
      this.togglePause(this.timeMs);
    }
  }

  private handleDragging(im: InputHub, dtMs: number) {
    const g = this.game;
    const nav = im.navDir();
    if (nav) {
      g.moveCursor(nav.dr, nav.dc);
      this.lastHoldDir = [nav.dr, nav.dc];
      this.moveRepeatAt = this.timeMs + MOVE_REPEAT_MS;
    }
    const held = im.heldDir();
    if (held && this.lastHoldDir && held.dr === this.lastHoldDir[0] && held.dc === this.lastHoldDir[1]
        && this.timeMs >= this.moveRepeatAt) {
      g.moveCursor(held.dr, held.dc);
      this.moveRepeatAt = this.timeMs + MOVE_REPEAT_MS;
    }
    if (!held) this.lastHoldDir = null;

    if (im.consume('confirm')) {
      this.commitPlacement();
    } else if (im.consume('rotate')) {
      g.rotatePiece();
      sound.play('rotate');
    } else if (im.consume('back')) {
      g.cancelDrag();
      sound.play('cancel');
    }
  }

  private commitPlacement() {
    const g = this.game;
    const { dragR, dragC, dragged } = g;
    const before = g.state;
    const placed = g.placePiece();
    const st: string = g.state;
    if (!placed) { sound.play('cancel', 0.6); return; }
    if (dragged) {
      for (const [br, bc] of dragged.blocks) {
        this.pops.push({ r: dragR + br, c: dragC + bc, t0: this.timeMs });
      }
    }
    this.landedTurn = g.turnCount;
    this.buzz(8);
    if (st === GameState.EXPLODING) {
      this.startWaveFx();
    } else {
      sound.play('place');
      if (st === GameState.GAME_OVER) this.showGameOver(this.timeMs);
    }
    void before;
  }

  // ── pointer (touch) support ──
  trayRects(): Rect[] {
    const x = PANEL_X + 28;
    const y = PANEL_Y + 300;
    const out: Rect[] = [];
    for (let i = 0; i < 3; i++) {
      out.push({ x: x + i * (TRAY_SLOT_W + TRAY_GAP), y, w: TRAY_SLOT_W, h: TRAY_SLOT });
    }
    return out;
  }

  touchButtons(): Array<{ rect: Rect; action: 'confirm' | 'rotate' | 'back'; label: string }> {
    const y = PANEL_Y + PANEL_H - TOUCH_BTN_H - 18;
    const w = (PANEL_W - 56 - TOUCH_BTN_GAP * 2) / 3;
    const x0 = PANEL_X + 28;
    return [
      { rect: { x: x0, y, w, h: TOUCH_BTN_H }, action: 'confirm', label: 'PLACE' },
      { rect: { x: x0 + w + TOUCH_BTN_GAP, y, w, h: TOUCH_BTN_H }, action: 'rotate', label: 'ROTATE' },
      { rect: { x: x0 + (w + TOUCH_BTN_GAP) * 2, y, w, h: TOUCH_BTN_H }, action: 'back', label: 'CANCEL' },
    ];
  }

  /** returns true when the tap was consumed */
  pointerTap(x: number, y: number): boolean {
    const g = this.game;
    if (g.state === GameState.EXPLODING) {
      if (this.waveTimer >= WAVE_MIN_DWELL_MS) this.advanceWaveNow();
      else this.bufferedAt = this.timeMs;
      return true;
    }
    for (const btn of this.touchButtons()) {
      if (inRect(x, y, btn.rect)) {
        if (btn.action === 'confirm') {
          if (g.state === GameState.IDLE) { g.selectCurrent(); sound.play('confirm'); this.buzz(6); }
          else if (g.state === GameState.DRAGGING) this.commitPlacement();
        } else if (btn.action === 'rotate') {
          if (g.state === GameState.DRAGGING) { g.rotatePiece(); sound.play('rotate'); }
        } else {
          if (g.state === GameState.DRAGGING) { g.cancelDrag(); sound.play('cancel'); }
          else this.togglePause(this.timeMs);
        }
        return true;
      }
    }
    const tray = this.trayRects();
    for (let i = 0; i < 3; i++) {
      if (inRect(x, y, tray[i])) {
        if (g.state === GameState.IDLE && i < g.pieces.length) {
          g.selectedPieceIdx = i;
          g.selectPiece(i);
          sound.play('confirm');
          this.buzz(6);
        }
        return true;
      }
    }
    if (x >= BOARD_X && x < BOARD_X + BOARD_W && y >= BOARD_Y && y < BOARD_Y + BOARD_H) {
      const c = Math.floor((x - BOARD_X) / CELL);
      const r = Math.floor((y - BOARD_Y) / CELL);
      if (g.state === GameState.IDLE) { g.setCursor(r, c); return true; }
      if (g.state === GameState.DRAGGING) { g.setCursor(r, c); return true; }
    }
    return false;
  }

  pointerMove(x: number, y: number) {
    if (this.game.state !== GameState.DRAGGING) return;
    if (x < BOARD_X || x >= BOARD_X + BOARD_W || y < BOARD_Y || y >= BOARD_Y + BOARD_H) return;
    this.game.setCursor(Math.floor((y - BOARD_Y) / CELL), Math.floor((x - BOARD_X) / CELL));
  }

  tapModal(px: number, py: number): boolean {
    const m = this.pauseModal ?? this.goModal;
    if (!m) return false;
    const idx = m.hitButton(px, py);
    if (idx === null) return false;
    m.menu.focus = idx;
    const armed = this.pauseModal !== null || this.timeMs >= m.armedAt;
    if (!armed) return true;
    if (this.pauseModal) {
      if (idx === 0) { this.paused = false; this.pauseModal = null; sound.play('confirm'); }
      else if (idx === 1) { this.pauseModal = null; this.onRestart(); }
      else { this.pauseModal = null; this.onExit(); }
    } else if (this.goModal) {
      if (idx === 0) this.onRestart();
      else this.onExit();
    }
    return true;
  }

  // ── wave / explosion ──
  private startWaveFx() {
    const g = this.game;
    const step = g.chain[0];
    if (step) this.waveImpact(step);
    this.flashAt = this.timeMs;
    this.flashAlpha = 0.32;
    this.updateChainLabel();
    this.waveTimer = 0;
  }

  /** visual + audio impact of one wave (called for wave 0 on placement and on every advance) */
  private waveImpact(step: { bombCells: number[][]; blastCells: number[][]; isLargeWave: boolean }) {
    const g = this.game;
    const occupied = (r: number, c: number) =>
      r >= 0 && r < 10 && c >= 0 && c < 10 && g.grid.get(r, c) !== 0;

    let sx = 0;
    let sy = 0;
    for (const [r, c] of step.bombCells) { sx += r; sy += c; }
    const n = Math.max(1, step.bombCells.length);
    const cx = BOARD_X + (sy / n) * CELL + CELL / 2;
    const cy = BOARD_Y + (sx / n) * CELL + CELL / 2;

    this.shockwaves.push({ x: cx, y: cy, t0: this.timeMs, hue: step.isLargeWave ? 285 : 38 });
    this.spawnParticles(step.blastCells);
    const amp = Math.min(9, 3 + step.blastCells.length * 0.12) * (step.isLargeWave ? 1.5 : 1);
    this.triggerShake(amp, step.isLargeWave ? 320 : 230);
    if (step.isLargeWave) sound.play('largeboom', 1.0);
    else sound.chainExplode(g.currentWave);
    this.buzz(step.isLargeWave ? 28 : 14);
  }

  private advanceWaveNow() {
    const g = this.game;
    const step = g.chain[g.currentWave];
    if (step) {
      const grid = g.grid;
      const occupied = (r: number, c: number) =>
        r >= 0 && r < 10 && c >= 0 && c < 10 && grid.get(r, c) !== 0;
      let bombR = 0;
      let bombC = 0;
      for (const [r, c] of step.bombCells) { bombR += r; bombC += c; }
      const bn = Math.max(1, step.bombCells.length);
      const br = bombR / bn;
      const bc = bombC / bn;
      for (const [r, c] of step.blastCells) {
        if (!occupied(r, c)) continue;
        const value = grid.get(r, c);
        const dist = Math.min(60, Math.hypot(r - br, c - bc) * 9);
        this.clears.push({ r, c, value, t0: this.timeMs + dist });
      }
    }

    g.advanceWave();
    this.waveTimer = 0;
    this.updateChainLabel();

    if (g.state === GameState.EXPLODING) {
      const next = g.chain[g.currentWave];
      if (next) this.waveImpact(next);
      this.flashAlpha = Math.max(this.flashAlpha, 0.22);
      this.flashAt = this.timeMs;
    } else {
      this.chainHoldUntil = this.timeMs + 380;
      if (g.state === GameState.GAME_OVER) this.showGameOver(this.timeMs);
    }
  }

  update(dtMs: number) {
    const g = this.game;
    if (this.paused || this.goModal) {
      this.ageFx(dtMs);
      return;
    }

    if (g.state === GameState.EXPLODING) {
      this.waveTimer += dtMs;
      const canSkip = this.waveTimer >= WAVE_MIN_DWELL_MS
        && this.timeMs - this.bufferedAt <= INPUT_BUFFER_MS;
      if (canSkip || this.waveTimer >= waveMs(g.currentWave)) {
        this.bufferedAt = -1e9;
        this.advanceWaveNow();
      }
    } else if (g.state === GameState.IDLE) {
      // buffered pick: a press during the last moments of a chain still counts
      if (this.timeMs - this.bufferedAt <= INPUT_BUFFER_MS
          && g.selectedPieceIdx < g.pieces.length) {
        this.bufferedAt = -1e9;
        g.selectCurrent();
        sound.play('confirm');
        this.buzz(6);
      }
      if (this.chainLabel && this.timeMs > this.chainHoldUntil) this.chainLabel = null;
    }

    // score rolls to its new value instead of teleporting
    if (this.scoreShown !== g.score) {
      const delta = g.score - this.scoreShown;
      const step = Math.max(1, Math.ceil(Math.abs(delta) * Math.min(1, dtMs / SCORE_ROLL_MS)));
      this.scoreShown += Math.sign(delta) * Math.min(Math.abs(delta), step);
      if (this.scoreShown !== g.score) this.scorePopAt = this.timeMs;
    }

    this.ageFx(dtMs);
    if (g.pieces.some((p) => p.isBombPiece)) {
      if (!this.bombWarned) { sound.play('bomb_warn', 0.7); this.bombWarned = true; }
    } else this.bombWarned = false;
  }

  private ageFx(dtMs: number) {
    for (const p of this.particles) {
      p.x += (p.vx * dtMs) / 16;
      p.y += (p.vy * dtMs) / 16;
      p.vx *= 0.985;
      p.vy += (p.g * dtMs) / 16;
      p.life -= dtMs / 16;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.clears = this.clears.filter((c) => this.timeMs - c.t0 < CLEAR_MS);
    this.pops = this.pops.filter((p) => this.timeMs - p.t0 < POP_MS);
    this.shockwaves = this.shockwaves.filter((s) => this.timeMs - s.t0 < 320);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dtMs * 0.006);
    if (this.timeMs >= this.shakeUntil) this.shakeUntil = 0;
  }

  private updateChainLabel() {
    const g = this.game;
    if (g.state === GameState.EXPLODING) {
      const n = g.chain.length;
      this.chainLabel = n > 1 ? [`CHAIN ×${n}`, `WAVE ${g.currentWave + 1}/${n}`] : [g.blastType];
      this.chainHoldUntil = this.timeMs + 380;
    } else if (this.timeMs > this.chainHoldUntil) {
      this.chainLabel = null;
    }
  }

  private spawnParticles(blastCells: number[][]) {
    if (this.reduced) return;
    if (!blastCells.length) return;
    const colors = ['rgb(255,214,120)', 'rgb(255,140,60)', 'rgb(255,96,96)', 'rgb(210,220,255)', 'rgb(255,255,255)'];
    const cx = blastCells.reduce((a, [r]) => a + r, 0) / blastCells.length;
    const cy = blastCells.reduce((a, [, c]) => a + c, 0) / blastCells.length;
    for (const [r, c] of blastCells) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const px = BOARD_X + c * CELL + CELL / 2;
      const py = BOARD_Y + r * CELL + CELL / 2;
      const outward = Math.atan2(r - cx, c - cy);
      for (let k = 0; k < 3; k++) {
        if (this.particles.length >= MAX_PARTICLES) break;
        const spread = (this.rand() - 0.5) * 1.2;
        const speed = 1.6 + this.rand() * 4.2;
        this.particles.push({
          x: px + (this.rand() - 0.5) * 20,
          y: py + (this.rand() - 0.5) * 20,
          vx: Math.cos(outward + spread) * speed,
          vy: Math.sin(outward + spread) * speed,
          g: 0.18 + this.rand() * 0.12,
          life: 16 + Math.floor(this.rand() * 22),
          color: colors[Math.floor(this.rand() * colors.length)],
          size: 2 + Math.floor(this.rand() * 5),
        });
      }
    }
  }

  private triggerShake(amp: number, durMs: number) {
    if (this.reduced) return;
    this.shakeAmp = amp;
    this.shakeDur = durMs;
    this.shakeUntil = this.timeMs + durMs;
  }

  // ── pause / game over ──
  togglePause(nowMs: number) {
    if (this.game.state === GameState.GAME_OVER) return;
    this.paused = !this.paused;
    if (this.paused) {
      const m = new Modal('PAUSED', [
        ['Score ' + fmtScore(this.game.score), 18, C.DIM, false],
        ['A PLACE   X ROTATE   B CANCEL', 16, C.DIM, false],
        ['START RESUME   Y MUTE', 16, C.DIM, false],
      ], ['Resume', 'Restart', 'Title']);
      m.menu.focus = 0;
      this.pauseModal = m;
      sound.play('pause');
      void nowMs;
    } else {
      this.pauseModal = null;
    }
  }

  toggleMute() {
    const m = !sound.muted;
    sound.setMuted(m);
    this.settings.muted = m;
    saveSettings(this.settings);
    sound.play(m ? 'cancel' : 'confirm');
  }

  showGameOver(nowMs: number) {
    if (this.goShown) return;
    this.goShown = true;
    const g = this.game;
    const s: GameSummary = g.getStateSummary();
    const key = (g.difficulty === 'custom' ? 'custom' : g.difficulty) as DifficultyName;
    const b = bestScore(this.settings, key);
    this.isNewBest = s.score > b && s.score > 0;
    if (this.isNewBest) recordBest(this.settings, key, s.score);
    sound.play(this.isNewBest ? 'newbest' : 'gameover');

    const diffLabel = g.difficulty.toUpperCase();
    // the score is already on the next line; do not print the same number twice
    const bestLine = this.isNewBest ? 'NEW BEST!' : (b > 0 ? `BEST ${fmtScore(b)}` : '');
    const body: BodyLine[] = [[bestLine, 20, this.isNewBest ? C.GOLD : C.DIM, true]];
    body.push([`${fmtScore(s.score)} — ${diffLabel}`, 26, C.FG, true]);
    body.push([`NO ROOM FOR THE LAST PIECE`, 16, C.DIM, false]);
    body.push([`Pieces ${s.piecesPlaced}  ·  Bombs ${s.bombsUsed}  ·  Chain ${s.maxChain}  ·  Cleared ${s.cellsCleared}`,
      16, C.DIM, false]);
    const m = new Modal('GAME OVER', body, ['Play Again', 'Title']);
    m.menu.focus = 0;
    m.armedAt = nowMs + 400;
    this.goModal = m;
  }

  // ── draw ──
  draw(r: Renderer, t: number, mode: UiMode = 'pad') {
    r.setScreen('game');
    const g = this.game;
    r.ctx.fillStyle = hex(C.BG);
    r.ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    this.drawBoard(r, t);
    this.drawPanel(r, t, mode);
    if (this.pauseModal) this.pauseModal.draw(r, t);
    else if (this.goModal) this.goModal.draw(r, t);
  }

  private boardOrigin(): [number, number] {
    let ox = 0;
    let oy = 0;
    if (this.timeMs < this.shakeUntil && this.shakeUntil > 0) {
      const remain = (this.shakeUntil - this.timeMs) / this.shakeDur;
      const amp = this.shakeAmp * remain * remain;
      ox = (this.rand() - 0.5) * amp * 2;
      oy = (this.rand() - 0.5) * amp * 2;
    }
    return [Math.trunc(ox), Math.trunc(oy)];
  }

  private drawBoard(r: Renderer, t: number) {
    const g = this.game;
    const ctx = r.ctx;
    const [ox, oy] = this.boardOrigin();
    const bx = BOARD_X + ox;
    const by = BOARD_Y + oy;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, BOARD_W, BOARD_H);
    ctx.clip();
    r.boardBg(bx, by);

    // cells, with the placement pop and the clear afterimage
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) {
        const v = g.grid.get(row, col);
        if (v === 0) continue;
        const pop = this.pops.find((p) => p.r === row && p.c === col);
        let scale = 1;
        if (pop) {
          const k = Math.min(1, (this.timeMs - pop.t0) / POP_MS);
          scale = 1 + 0.09 * Math.sin(k * Math.PI);
        }
        r.drawCellScaled(v, bx + col * CELL, by + row * CELL, CELL, scale);
      }
    }
    for (const c of this.clears) {
      const k = Math.min(1, Math.max(0, (this.timeMs - c.t0) / CLEAR_MS));
      if (k <= 0) continue;
      const ease = 1 - Math.pow(1 - k, 3);
      r.drawCellScaled(c.value, bx + c.c * CELL, by + c.r * CELL, CELL, 1 + ease * 0.16, 1 - ease);
      if (k < 0.55) {
        ctx.save();
        ctx.globalAlpha = (0.55 - k) * 1.1;
        ctx.fillStyle = 'rgba(255,236,190,0.9)';
        ctx.beginPath();
        ctx.arc(bx + c.c * CELL + CELL / 2, by + c.r * CELL + CELL / 2, CELL * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (g.state === GameState.DRAGGING && g.dragged) {
      r.drawGhost(g.dragged.blocks, g.validPos, CELL, bx + g.dragC * CELL, by + g.dragR * CELL);
    }
    if (g.state === GameState.EXPLODING && g.chain.length) {
      const step = g.chain[g.currentWave];
      const bombSet = new Set(step.bombCells.map(([br, bc]) => br + ',' + bc));
      for (const [row, col] of step.blastCells) {
        r.drawBlastCell(bx + col * CELL, by + row * CELL, CELL, t, bombSet.has(row + ',' + col));
      }
    }
    if ((g.cursorActive || this.shouldOnboard())
        && (g.state === GameState.IDLE || g.state === GameState.DRAGGING)) {
      r.drawCursor(bx + g.cursorC * CELL, by + g.cursorR * CELL, CELL, t);
    }

    for (const s of this.shockwaves) {
      const k = (this.timeMs - s.t0) / 320;
      r.drawShockwave(s.x + ox, s.y + oy, 20 + k * CELL * 2.6, Math.max(0, 1 - k), s.hue);
    }
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.trunc(p.x + ox), Math.trunc(p.y + oy), p.size, p.size);
    }
    // peripheral flash: the reference washed the whole board white (0.4 alpha) which
    // hid the cells being cleared; keep the cells readable and energise the border.
    if (this.flashAlpha > 0) {
      const grd = ctx.createRadialGradient(bx + BOARD_W / 2, by + BOARD_H / 2, BOARD_H * 0.18,
        bx + BOARD_W / 2, by + BOARD_H / 2, BOARD_H * 0.72);
      grd.addColorStop(0, `rgba(255,238,200,0)`);
      grd.addColorStop(1, `rgba(255,220,170,${(this.flashAlpha * 1.6).toFixed(3)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(bx, by, BOARD_W, BOARD_H);
      ctx.strokeStyle = `rgba(255,214,140,${(this.flashAlpha * 2.2).toFixed(3)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(bx + 3, by + 3, BOARD_W - 6, BOARD_H - 6);
    }
    ctx.restore();

    if (this.chainLabel) this.drawChainLabel(r, bx, by, t);
  }

  private drawChainLabel(r: Renderer, bx: number, by: number, t: number) {
    const g = this.game;
    const ctx = r.ctx;
    const big = this.chainLabel![0];
    const sub = this.chainLabel![1];
    const n = g.chain.length;
    const size = n > 3 ? 40 : 34;
    ctx.save();
    ctx.font = r.font(size, true);
    let w = ctx.measureText(big).width;
    if (sub) w = Math.max(w, ctx.measureText(sub).width);
    const h = sub ? size + 8 + 20 : size + 8;
    const x = bx + BOARD_W / 2 - (w + 44) / 2;
    const y = by + BOARD_H / 2 - (h + 20) / 2;
    const pop = Math.min(1, (this.timeMs - (this.chainHoldUntil - 380)) / 160);
    const scale = 0.86 + 0.14 * Math.min(1, pop * 1.6);
    ctx.translate(bx + BOARD_W / 2, y + h / 2 + 10);
    ctx.scale(scale, scale);
    ctx.translate(-(bx + BOARD_W / 2), -(y + h / 2 + 10));
    r.roundRect(x, y, w + 44, h + 20, 12, 'rgba(6,6,18,0.62)', 'rgba(255,196,92,0.55)', 2);
    r.text(big, size, n > 2 ? C.GOLD : C.FG, bx + BOARD_W / 2, y + 12 + size / 2,
      { bold: true, align: 'center', maxWidth: w + 32 });
    if (sub) {
      r.text(sub, 20, C.ACC, bx + BOARD_W / 2, y + 16 + size + 8, { bold: true, align: 'center', maxWidth: w + 32 });
    }
    ctx.restore();
  }

  private drawPanel(r: Renderer, t: number, mode: UiMode) {
    const g = this.game;
    r.roundRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 14, 'rgba(20,20,48,0.92)', 'rgba(138,138,162,0.31)', 1);
    const x = PANEL_X + 28;
    const y = PANEL_Y + 24;
    const diffLabel = g.difficulty.toUpperCase();

    r.roundRect(x, y, 170, 34, 17, 'rgb(36,36,84)', hex(C.ACC), 2);
    r.text(diffLabel, 18, C.ACC, x + 85, y + 17, { bold: true, align: 'center', maxWidth: 160 });

    r.text('SCORE', 16, C.DIM, x, y + 56, { bold: true, maxWidth: 200 });
    const shown = this.scoreShown;
    const pop = Math.min(1, (this.timeMs - this.scorePopAt) / 160);
    const scoreScale = 1 + 0.06 * Math.sin(pop * Math.PI);
    const ctx = r.ctx;
    ctx.save();
    ctx.translate(x, y + 96);
    ctx.scale(scoreScale, scoreScale);
    r.text(fmtScore(shown), 52, C.FG, 0, 0, { bold: true, maxWidth: 420 });
    ctx.restore();

    const key = g.difficulty as DifficultyName;
    const b = bestScore(this.settings, key);
    if (b > 0) r.text('BEST ' + fmtScore(b), 18, C.GOLD, x, y + 152, { bold: true, maxWidth: 300 });
    else if (this.isNewBest) r.text('NEW BEST!', 18, C.GOLD, x, y + 152, { bold: true, maxWidth: 300 });

    this.drawBombGauge(r, x, y + 170, t);

    // mute chip (contrast fixed: the reference-tinted red measured 3.54:1)
    const chipW = 108;
    const chipX = PANEL_X + PANEL_W - 28 - chipW;
    r.roundRect(chipX, y, chipW, 34, 17, sound.muted ? 'rgb(84,26,26)' : 'rgb(20,64,46)',
      sound.muted ? 'rgb(255,138,138)' : 'rgb(96,232,160)', 2);
    r.text(sound.muted ? 'MUTED' : 'SOUND', 16, sound.muted ? 0xffc9c9 : 0xa8f5cd, chipX + chipW / 2, y + 17,
      { bold: true, align: 'center', maxWidth: chipW - 16 });

    const ty = PANEL_Y + 300;
    r.text('PIECES', 16, C.DIM, x, ty - 26, { bold: true, maxWidth: 200 });
    const tray = this.trayRects();
    for (let i = 0; i < 3; i++) {
      const rect = tray[i];
      if (i < g.pieces.length) {
        const piece = g.pieces[i];
        const sel = g.state === GameState.IDLE && i === g.selectedPieceIdx;
        const drag = g.state === GameState.DRAGGING && i === g.dragIdx;
        if (sel) {
          r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(30,30,74)');
          r.flashBorder(rect.x, rect.y, rect.w, rect.h, t, 12, 3);
        } else {
          r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(20,20,52)', 'rgb(58,58,92)', 1);
        }
        if (!drag) {
          const scale = sel ? 1.06 : 1;
          r.drawPiecePreview(piece, rect.x + rect.w / 2, rect.y + rect.h / 2, 26 * scale);
        }
        r.text(String(i + 1), 14, C.DIM, rect.x + 12, rect.y + 10, { align: 'center', maxWidth: 24 });
        if (drag) r.text('GHOST', 16, C.GOLD, rect.x + rect.w / 2, rect.y + rect.h / 2,
          { bold: true, align: 'center', maxWidth: rect.w - 12 });
      } else {
        r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(20,20,52)', 'rgb(42,42,72)', 1);
      }
    }

    if (mode === 'touch') {
      const placeActive = g.state === GameState.DRAGGING || g.state === GameState.EXPLODING;
      for (const btn of this.touchButtons()) {
        const rct = btn.rect;
        const active = btn.action !== 'confirm' || placeActive;
        r.roundRect(rct.x, rct.y, rct.w, rct.h, 12,
          active ? 'rgb(26,26,64)' : 'rgb(18,18,44)',
          active ? 'rgba(255,107,53,0.55)' : 'rgb(40,40,70)', 2);
        r.text(btn.label, 20, active ? C.FG : C.DIM, rct.x + rct.w / 2, rct.y + rct.h / 2,
          { bold: true, align: 'center', maxWidth: rct.w - 12 });
      }
      r.text('TAP PIECE · TAP BOARD TO MOVE', 16, C.DIM, PANEL_X + PANEL_W / 2,
        PANEL_Y + PANEL_H - TOUCH_BTN_H - 42, { align: 'center', maxWidth: PANEL_W - 40 });
      return;
    }

    if (this.shouldOnboard()) this.drawOnboarding(r, mode);
    else this.drawHints(r, mode, g);
  }

  private drawHints(r: Renderer, mode: UiMode, g: Game) {
    const hy = PANEL_Y + PANEL_H - 96;
    const pad = mode === 'pad';
    if (g.state === GameState.EXPLODING) {
      r.text(pad ? 'A SPEED UP' : 'ENTER SPEED UP', 17, C.GOLD, PANEL_X + PANEL_W / 2, hy,
        { align: 'center', maxWidth: PANEL_W - 40 });
      r.text('WAVES RESOLVE AUTOMATICALLY', 16, C.DIM, PANEL_X + PANEL_W / 2, hy + 28,
        { align: 'center', maxWidth: PANEL_W - 40 });
      return;
    }
    if (g.state === GameState.DRAGGING) {
      r.text(pad ? 'A PLACE   X ROTATE   B CANCEL' : 'ENTER PLACE   R ROTATE   ESC CANCEL',
        17, C.DIM, PANEL_X + PANEL_W / 2, hy, { align: 'center', maxWidth: PANEL_W - 40 });
      r.text(pad ? 'D-PAD MOVE' : 'ARROWS MOVE', 17, C.DIM, PANEL_X + PANEL_W / 2, hy + 28,
        { align: 'center', maxWidth: PANEL_W - 40 });
    } else {
      r.text(pad ? 'A PICK   ←→ CYCLE   START PAUSE' : 'ENTER PICK   ←→ CYCLE   P PAUSE',
        17, C.DIM, PANEL_X + PANEL_W / 2, hy, { align: 'center', maxWidth: PANEL_W - 40 });
    }
    r.text(pad ? 'Y MUTE' : 'M MUTE', 16, C.DIM, PANEL_X + PANEL_W / 2, hy + 56,
      { align: 'center', maxWidth: PANEL_W - 40 });
  }

  // first-run teaching: three chips that light up with the step the player is on
  private shouldOnboard(): boolean {
    const g = this.game;
    const key = g.difficulty as DifficultyName;
    return g.turnCount < 2 && bestScore(this.settings, key) === 0 && g.state !== GameState.GAME_OVER;
  }

  private drawOnboarding(r: Renderer, mode: UiMode) {
    const g = this.game;
    const step = g.state === GameState.DRAGGING ? (g.validPos ? 3 : 2) : 1;
    // keep the chips short (they must fit three across a 432 px strip) and put the
    // actual button names in the legend line below them
    const labels = ['1  PICK', '2  MOVE', '3  PLACE'];
    const legend = mode === 'touch'
      ? 'TAP PIECE · TAP BOARD · PLACE BUTTON'
      : mode === 'pad'
        ? 'A PICK/PLACE · D-PAD MOVE · X ROTATE'
        : 'ENTER PICK/PLACE · ARROWS MOVE · R ROTATE';
    const w = 136;
    const gap = 12;
    const total = labels.length * w + (labels.length - 1) * gap;
    const x0 = PANEL_X + PANEL_W / 2 - total / 2;
    const y = PANEL_Y + PANEL_H - 128;
    for (let i = 0; i < labels.length; i++) {
      const active = i + 1 === step;
      const done = i + 1 < step;
      const x = x0 + i * (w + gap);
      r.roundRect(x, y, w, 44, 10,
        active ? 'rgb(48,30,18)' : done ? 'rgb(22,40,32)' : 'rgb(18,18,44)',
        active ? hex(C.ACC) : done ? 'rgb(60,190,120)' : 'rgb(44,44,74)', active ? 2 : 1);
      r.text(labels[i], 18, active ? C.ACC : done ? 0x74d9a0 : C.DIM, x + w / 2, y + 22,
        { bold: active, align: 'center', maxWidth: w - 14 });
    }
    r.text(legend, 16, C.FG, PANEL_X + PANEL_W / 2,
      y + 66, { align: 'center', maxWidth: PANEL_W - 40 });
    r.text('FILL A WHOLE ROW OR COLUMN TO BLAST', 16, C.DIM, PANEL_X + PANEL_W / 2,
      y + 90, { align: 'center', maxWidth: PANEL_W - 40 });
  }

  // bomb economy made legible: ring shows progress to the all-bomb piece
  private drawBombGauge(r: Renderer, x: number, y: number, t: number) {
    const g = this.game;
    const ctx = r.ctx;
    const ready = g.pieces.some((p) => p.isBombPiece);
    const interval = Math.max(1, g.bombInterval);
    const progress = ready ? 1 : 1 - Math.min(1, g.bombPieceCounter / interval);

    r.text('ALL-BOMB', 16, C.DIM, x, y, { bold: true, maxWidth: 120 });
    const cx = x + 14;
    const cy = y + 40;
    const rad = 15;
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(52,52,86)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    if (progress > 0) {
      ctx.strokeStyle = ready ? hex(C.GOLD) : hex(C.RED);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
    }
    // bomb glyph in the middle
    ctx.fillStyle = ready ? hex(C.GOLD) : hex(C.RED);
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (ready) {
      const pulse = 0.65 + 0.35 * Math.sin((t % 1) * Math.PI * 2 * 1.5);
      r.text('READY', 26, C.GOLD, x + 42, cy - 2, { bold: true, alpha: pulse, maxWidth: 130 });
    } else if (g.bombInterval > 0) {
      const left = g.bombPieceCounter;
      r.text(`${left}`, 26, left <= 2 ? C.RED : C.FG, x + 64, cy - 2, { bold: true, align: 'right', maxWidth: 60 });
      r.text(left === 1 ? 'TURN TO GO' : 'TURNS TO GO', 16, C.DIM, x + 72, cy + 1, { maxWidth: 150 });
    } else {
      r.text('OFF', 24, C.DIM, x + 42, cy - 2, { bold: true, maxWidth: 60 });
    }
  }
}
