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
  TRAY_GAP, TRAY_SLOT, TRAY_SLOT_W, WAVE_MS,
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
    this.h = 210 + bodyLines.length * 26 + buttons.length * 64;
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
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }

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

  waveTimer = 0;
  chainLabel: string[] | null = null;
  particles: Particle[] = [];
  flashAlpha = 0;
  shakeUntil = 0;
  shakeDur = 250;
  shakeInt = 5;
  moveRepeatAt = 0;
  timeMs = 0;
  private lastHoldDir: [number, number] | null = null;
  private bombWarned = false;
  private rngState = 12345;

  constructor(game: Game, settings: Settings, onExit: () => void, onRestart: () => void) {
    this.game = game;
    this.settings = settings;
    this.onExit = onExit;
    this.onRestart = onRestart;
  }

  private rand(): number {
    // small xorshift, only used for cosmetic particles/shake
    let x = this.rngState;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 4294967296;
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
      if (g.selectedPieceIdx < g.pieces.length) { g.selectCurrent(); sound.play('confirm'); }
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
      const placed = g.placePiece();
      if (placed) {
        if (g.state === GameState.EXPLODING) this.startWaveFx();
        else {
          sound.play('place');
          if (g.state === GameState.GAME_OVER) this.showGameOver(this.timeMs);
        }
      } else {
        sound.play('cancel', 0.6);
      }
    } else if (im.consume('rotate')) {
      g.rotatePiece();
      sound.play('rotate');
    } else if (im.consume('back')) {
      g.cancelDrag();
      sound.play('cancel');
    }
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
    for (const btn of this.touchButtons()) {
      if (inRect(x, y, btn.rect)) {
        if (btn.action === 'confirm') {
          if (g.state === GameState.IDLE) { g.selectCurrent(); sound.play('confirm'); }
          else if (g.state === GameState.DRAGGING) {
            const placed = g.placePiece();
            const st: string = g.state;
            if (placed) {
              if (st === GameState.EXPLODING) this.startWaveFx();
              else sound.play('place');
              if (st === GameState.GAME_OVER) this.showGameOver(this.timeMs);
            } else sound.play('cancel', 0.6);
          }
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
        }
        return true;
      }
    }
    if (x >= BOARD_X && x < BOARD_X + BOARD_W && y >= BOARD_Y && y < BOARD_Y + BOARD_H) {
      const c = Math.floor((x - BOARD_X) / CELL);
      const r = Math.floor((y - BOARD_Y) / CELL);
      if (g.state === GameState.IDLE) {
        g.setCursor(r, c);
        return true;
      }
      if (g.state === GameState.DRAGGING) {
        g.setCursor(r, c);
        return true;
      }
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
    if (g.chain.length) {
      this.spawnParticles(g.chain[0].blastCells);
      if (g.chain[0].isLargeWave) sound.play('largeboom', 1.0);
      else sound.chainExplode(0);
    }
    this.triggerShake(5, 250);
    this.flashAlpha = 0.4;
    this.updateChainLabel();
  }

  update(dtMs: number) {
    const g = this.game;
    if (this.paused || this.goModal) return;
    if (g.state === GameState.EXPLODING) {
      this.waveTimer += dtMs;
      if (this.waveTimer >= WAVE_MS) {
        this.waveTimer = 0;
        g.advanceWave();
        this.updateChainLabel();
        if (g.state === GameState.EXPLODING) {
          const step = g.chain[g.currentWave];
          this.spawnParticles(step.blastCells);
          this.triggerShake(4, 200);
          if (step.isLargeWave) sound.play('largeboom', 1.0);
          else sound.chainExplode(g.currentWave);
        } else if (g.state === GameState.GAME_OVER) {
          this.showGameOver(this.timeMs);
        }
      }
    }

    for (const p of this.particles) {
      p.x += (p.vx * dtMs) / 16;
      p.y += (p.vy * dtMs) / 16;
      p.life -= dtMs / 16;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dtMs * 0.004);
    if (this.timeMs >= this.shakeUntil) this.shakeUntil = 0;

    if (g.pieces.some((p) => p.isBombPiece)) {
      if (!this.bombWarned) { sound.play('bomb_warn', 0.7); this.bombWarned = true; }
    } else this.bombWarned = false;
  }

  private updateChainLabel() {
    const g = this.game;
    if (g.state === GameState.EXPLODING) {
      const n = g.chain.length;
      if (n > 1) this.chainLabel = [`Chain x${n}`, `Wave ${g.currentWave + 1}/${n}`];
      else this.chainLabel = [g.blastType];
    } else this.chainLabel = null;
  }

  private spawnParticles(blastCells: number[][]) {
    if (!blastCells.length) return;
    const colors = ['rgb(255,200,100)', 'rgb(255,120,50)', 'rgb(255,100,100)', 'rgb(200,200,255)'];
    for (const [r, c] of blastCells) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const px = BOARD_X + c * CELL + CELL / 2;
      const py = BOARD_Y + r * CELL + CELL / 2;
      for (let k = 0; k < 2; k++) {
        if (this.particles.length >= MAX_PARTICLES) break;
        this.particles.push({
          x: px, y: py,
          vx: (this.rand() - 0.5) * 7,
          vy: (this.rand() - 0.5) * 7,
          life: 15 + Math.floor(this.rand() * 21),
          color: colors[Math.floor(this.rand() * colors.length)],
          size: 3 + Math.floor(this.rand() * 5),
        });
      }
    }
  }

  private triggerShake(intensity: number, durMs: number) {
    this.shakeInt = intensity;
    this.shakeDur = durMs;
    this.shakeUntil = this.timeMs + durMs;
  }

  // ── pause / game over ──
  togglePause(nowMs: number) {
    if (this.game.state === GameState.GAME_OVER) return;
    this.paused = !this.paused;
    if (this.paused) {
      const m = new Modal('PAUSED', [['Score ' + fmtScore(this.game.score), 18, C.DIM, false]],
        ['Resume', 'Restart', 'Title']);
      m.menu.focus = 0;
      this.pauseModal = m;
      sound.play('pause');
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
    const bestLine = this.isNewBest ? `NEW BEST! ${fmtScore(s.score)}` : (b > 0 ? `BEST ${fmtScore(b)}` : '');
    const body: BodyLine[] = [[bestLine, 20, this.isNewBest ? C.GOLD : C.DIM, true]];
    body.push([`${fmtScore(s.score)} — ${diffLabel}`, 26, C.FG, true]);
    body.push([`Pieces: ${s.piecesPlaced} | Bombs: ${s.bombsUsed} | Chain: ${s.maxChain}`, 16, C.DIM, false]);
    const m = new Modal('GAME OVER', body, ['Play Again', 'Title']);
    m.menu.focus = 0;
    m.armedAt = nowMs + 400; // stray A press must not restart instantly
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
      const remain = this.shakeUntil - this.timeMs;
      const d = remain / this.shakeDur;
      ox = (this.rand() - 0.5) * this.shakeInt * 2 * d;
      oy = (this.rand() - 0.5) * this.shakeInt * 2 * d;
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
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 10; col++) {
        const v = g.grid.get(row, col);
        if (v !== 0) r.drawCell(v, bx + col * CELL, by + row * CELL);
      }
    }
    if (g.state === GameState.DRAGGING && g.dragged) {
      r.drawGhost(g.dragged.blocks, g.validPos, CELL, bx + g.dragC * CELL, by + g.dragR * CELL);
    }
    if (g.state === GameState.EXPLODING && g.chain.length) {
      const step = g.chain[g.currentWave];
      for (const [row, col] of step.blastCells) {
        r.drawBlastOverlay(bx + col * CELL, by + row * CELL, g.grid.get(row, col) !== 0);
      }
      for (const [row, col] of step.bombCells) {
        r.roundRect(bx + col * CELL + 2, by + row * CELL + 2, CELL - 4, CELL - 4, 6,
          null, r.flashColor(t).css, 3);
      }
    }
    if (g.cursorActive && (g.state === GameState.IDLE || g.state === GameState.DRAGGING)) {
      r.drawCursor(bx + g.cursorC * CELL, by + g.cursorR * CELL, CELL);
    }
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.trunc(p.x), Math.trunc(p.y), p.size, p.size);
    }
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.flashAlpha.toFixed(3)})`;
      ctx.fillRect(bx, by, BOARD_W, BOARD_H);
    }
    ctx.restore();

    if (this.chainLabel) {
      ctx.save();
      ctx.font = r.font(30, true);
      let w = 0;
      for (const line of this.chainLabel) w = Math.max(w, ctx.measureText(line).width);
      const h = this.chainLabel.length * 30 + 6 * (this.chainLabel.length - 1);
      const bx2 = bx + BOARD_W / 2 - (w + 30) / 2;
      const by2 = by + BOARD_H / 2 - (h + 14) / 2;
      r.roundRect(bx2, by2, w + 30, h + 14, 10, 'rgba(0,0,0,0.59)');
      ctx.restore();
      let yy = by2 + 7 + 15;
      for (const line of this.chainLabel) {
        r.text(line, 30, C.GOLD, bx2 + 15, yy, { bold: true, maxWidth: w + 30 });
        yy += 36;
      }
    }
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
    r.text(fmtScore(g.score), 52, C.FG, x, y + 96, { bold: true, maxWidth: 420 });

    const key = g.difficulty as DifficultyName;
    const b = bestScore(this.settings, key);
    if (b > 0) r.text('BEST ' + fmtScore(b), 18, C.GOLD, x, y + 152, { bold: true, maxWidth: 300 });
    else if (this.isNewBest) r.text('NEW BEST!', 18, C.GOLD, x, y + 152, { bold: true, maxWidth: 300 });

    const by = y + 190;
    r.text('BOMB', 16, C.DIM, x, by, { bold: true, maxWidth: 120 });
    if (g.pieces.some((p) => p.isBombPiece)) {
      r.text('! NEXT', 24, C.RED, x, by + 30, { bold: true, maxWidth: 160 });
    } else if (g.bombInterval > 0 && g.bombPieceCounter > 0) {
      const color = g.bombPieceCounter <= 2 ? C.RED : C.DIM;
      r.text(String(g.bombPieceCounter), 24, color, x, by + 30, { bold: true, maxWidth: 60 });
    } else {
      r.text('-', 24, C.DIM, x, by + 30, { bold: true, maxWidth: 60 });
    }

    // mute chip (gate: mute state must be visible, not only audible)
    const chipW = 108;
    const chipX = PANEL_X + PANEL_W - 28 - chipW;
    r.roundRect(chipX, y, chipW, 34, 17, sound.muted ? 'rgb(70,24,24)' : 'rgb(24,58,44)',
      sound.muted ? hex(C.RED) : 'rgb(60,190,120)', 2);
    r.text(sound.muted ? 'MUTED' : 'SOUND', 16, sound.muted ? C.RED : 0x3cbe78, chipX + chipW / 2, y + 17,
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
          r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(28,28,70)');
          r.flashBorder(rect.x, rect.y, rect.w, rect.h, t, 12, 3);
        } else {
          r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(20,20,52)', 'rgb(58,58,92)', 1);
        }
        if (!drag) r.drawPiecePreview(piece, rect.x + rect.w / 2, rect.y + rect.h / 2, 26);
        r.text(String(i + 1), 14, C.DIM, rect.x + 12, rect.y + 10, { align: 'center', maxWidth: 24 });
        if (drag) r.text('GHOST', 16, C.GOLD, rect.x + rect.w / 2, rect.y + rect.h / 2,
          { bold: true, align: 'center', maxWidth: rect.w - 12 });
      } else {
        r.roundRect(rect.x, rect.y, rect.w, rect.h, 12, 'rgb(20,20,52)', 'rgb(42,42,72)', 1);
      }
    }

    if (mode === 'touch') {
      for (const btn of this.touchButtons()) {
        const rct = btn.rect;
        const active = btn.action !== 'confirm' || g.state === GameState.DRAGGING;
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

    const hy = PANEL_Y + PANEL_H - 96;
    const pad = mode === 'pad';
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
}
