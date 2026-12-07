// Canvas renderer — all drawing is live (zero image assets), mirroring
// reference/pygame/screens.py Renderer.
import { C, hex, rgba } from '../core/constants.ts';
import type { Piece } from '../core/pieces.ts';
import type { Blocks } from '../core/pieces.ts';
import { CELL } from './layout.ts';

export const FONT_STACK =
  '"DejaVu Sans", "Noto Sans", "Noto Sans CJK TC", system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif';

export interface MeasureRecord {
  screen: string;
  label: string;
  size: number;
  width: number;
  maxWidth: number | null;
  height: number;
  maxHeight: number | null;
}

export interface TextOpts {
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  maxWidth?: number;
  maxHeight?: number;
  alpha?: number;
}

const cellCache = new Map<string, HTMLCanvasElement>();

export class Renderer {
  ctx: CanvasRenderingContext2D;
  screen = 'title';
  measures: MeasureRecord[] = [];
  recording = false;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  setScreen(name: string) {
    this.screen = name;
  }

  beginMeasure() {
    this.measures = [];
    this.recording = true;
  }

  endMeasure(): MeasureRecord[] {
    this.recording = false;
    return this.measures;
  }

  font(size: number, bold = false): string {
    return `${bold ? '700' : '400'} ${size}px ${FONT_STACK}`;
  }

  textWidth(s: string, size: number, bold = false): number {
    this.ctx.font = this.font(size, bold);
    return this.ctx.measureText(s).width;
  }

  text(s: string, size: number, color: number | string, x: number, y: number, opts: TextOpts = {}) {
    const ctx = this.ctx;
    const bold = opts.bold ?? false;
    ctx.font = this.font(size, bold);
    const w = ctx.measureText(s).width;
    const h = size;
    let left = x;
    if (opts.align === 'center') left = x - w / 2;
    else if (opts.align === 'right') left = x - w;
    const fill = typeof color === 'string' ? color : hex(color);
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.fillStyle = fill;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, left, y);
    ctx.restore();
    if (this.recording) {
      this.measures.push({
        screen: this.screen,
        label: s,
        size,
        width: Math.round(w * 100) / 100,
        maxWidth: opts.maxWidth ?? null,
        height: Math.round(h * 100) / 100,
        maxHeight: opts.maxHeight ?? null,
      });
    }
    return w;
  }

  roundRect(x: number, y: number, w: number, h: number, r: number, fill?: string | null,
            stroke?: string | null, lineWidth = 1) {
    const ctx = this.ctx;
    ctx.beginPath();
    const rr = Math.min(r, Math.min(w, h) / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  // ── animated selection border (same idea as pygame draw_flash_border) ──
  flashColor(t: number, speed = 0.55): { h: number; css: string } {
    const h = Math.floor(((t * speed) % 1) * 360);
    return { h, css: `hsl(${h}, 85%, 62%)` };
  }

  flashBorder(x: number, y: number, w: number, h: number, t: number, radius = 0, width = 4) {
    const { css } = this.flashColor(t);
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = css;
    ctx.shadowBlur = width * 3;
    ctx.globalAlpha = 0.9;
    // stroke only — the filled version drowned the label (pygame draws a border too)
    this.roundRect(x + width / 2, y + width / 2, w - width, h - width, radius, null, css, width);
    ctx.restore();
  }

  // ── board ──
  boardBg(x: number, y: number) {
    const ctx = this.ctx;
    this.roundRect(x, y, CELL * 10, CELL * 10, 4, hex(C.BOARD_BG));
    ctx.save();
    ctx.strokeStyle = hex(C.GRID_LINE);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      ctx.moveTo(x + i * CELL + 0.5, y);
      ctx.lineTo(x + i * CELL + 0.5, y + CELL * 10);
      ctx.moveTo(x, y + i * CELL + 0.5);
      ctx.lineTo(x + CELL * 10, y + i * CELL + 0.5);
    }
    ctx.stroke();
    ctx.restore();
    this.roundRect(x, y, CELL * 10, CELL * 10, 4, null, hex(C.BG2), 3);
  }

  private cellSprite(value: number): HTMLCanvasElement {
    const key = 'cell' + value;
    const cached = cellCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = CELL;
    c.height = CELL;
    const g = c.getContext('2d')!;
    const style: Record<number, [number, number]> = {
      1: [C.BLOCK, C.BLOCK_BORDER],
      2: [C.BOMB, C.BOMB_BORDER],
      3: [C.LARGE_BOMB, C.LARGE_BOMB_BORDER],
    };
    const [fill, border] = style[value];
    const pad = 3;
    const r = 6;
    const x = pad;
    const y = pad;
    const w = CELL - pad * 2;
    const h = CELL - pad * 2;
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fillStyle = hex(fill);
    g.fill();
    g.strokeStyle = hex(border);
    g.lineWidth = 2;
    g.stroke();
    if (value === 2 || value === 3) {
      const cx = CELL / 2;
      const cy = CELL / 2;
      const rr = CELL / 6;
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.fillStyle = hex(C.BG2);
      g.fill();
      g.strokeStyle = hex(border);
      g.lineWidth = 2;
      g.stroke();
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - rr, cy); g.lineTo(cx + rr, cy);
      g.moveTo(cx, cy - rr); g.lineTo(cx, cy + rr);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + rr - 2, cy - rr + 2);
      g.lineTo(CELL - pad - 4, 8);
      g.stroke();
    }
    cellCache.set(key, c);
    return c;
  }

  drawCell(value: number, x: number, y: number) {
    if (value === 0) return;
    this.ctx.drawImage(this.cellSprite(value), x, y);
  }

  drawPiecePreview(piece: Piece, centerX: number, centerY: number, cell: number, alpha = 1) {
    const ctx = this.ctx;
    let w = 0;
    let h = 0;
    for (const [r, c] of piece.blocks) {
      if (c + 1 > w) w = c + 1;
      if (r + 1 > h) h = r + 1;
    }
    const ox = centerX - (w * cell) / 2;
    const oy = centerY - (h * cell) / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < piece.blocks.length; i++) {
      const [r, c] = piece.blocks[i];
      const x = ox + c * cell + 1;
      const y = oy + r * cell + 1;
      const isBomb = piece.bombs[i] === 1;
      this.roundRect(x, y, cell - 2, cell - 2, 4,
        hex(isBomb ? C.BOMB : C.BLOCK), hex(isBomb ? C.BOMB_BORDER : C.BLOCK_BORDER), 1);
      if (isBomb) {
        const cx = x + (cell - 2) / 2;
        const cy = y + (cell - 2) / 2;
        const rr = cell / 4;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.fillStyle = hex(C.BG2);
        ctx.fill();
        ctx.strokeStyle = hex(C.BG2);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - rr, cy); ctx.lineTo(cx + rr, cy);
        ctx.moveTo(cx, cy - rr); ctx.lineTo(cx, cy + rr);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Ghost preview. The reference drew a single flat 0.35-alpha fill: measured
  // 1.26:1 against the empty board for the *invalid* case, i.e. invisible. Now the
  // fill carries a solid stroke plus a diagonal slash, so the cue is not colour-only.
  drawGhost(blocks: Blocks, valid: boolean, cell: number, ox: number, oy: number) {
    const fill = valid ? 0x5cffa8 : 0xff7a5a;
    const ctx = this.ctx;
    for (const [r, c] of blocks) {
      const x = ox + c * cell + 1;
      const y = oy + r * cell + 1;
      // dark halo first: orange-on-blue is only 1.26:1, the halo restores separation
      // when the preview overlaps existing blocks (the whole point of "invalid")
      this.roundRect(x, y, cell - 2, cell - 2, 5, rgba(fill, 0.5), 'rgba(3,3,12,0.78)', 5);
      this.roundRect(x, y, cell - 2, cell - 2, 5, null, hex(fill), 2);
      if (!valid) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(3,3,12,0.8)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 10);
        ctx.lineTo(x + cell - 12, y + cell - 12);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 10);
        ctx.lineTo(x + cell - 12, y + cell - 12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Cursor: a dark halo under a gold ring, so it stays readable on top of a block
  // (gold on block blue is only 2.30:1; the halo restores the separation).
  drawCursor(x: number, y: number, cell: number, t: number) {
    const ctx = this.ctx;
    const pulse = 0.5 + 0.5 * Math.sin((t % 1) * Math.PI * 2 * 0.9);
    ctx.save();
    ctx.strokeStyle = 'rgba(3,3,12,0.72)';
    ctx.lineWidth = 6;
    this.roundRect(x + 3, y + 3, cell - 6, cell - 6, 7, null, 'rgba(3,3,12,0.72)', 6);
    ctx.shadowColor = hex(C.CURSOR);
    ctx.shadowBlur = 6 + pulse * 6;
    this.roundRect(x + 3, y + 3, cell - 6, cell - 6, 7, null, hex(C.CURSOR), 2.5);
    ctx.restore();
    const k = 7;
    ctx.save();
    ctx.strokeStyle = hex(C.CURSOR);
    ctx.lineWidth = 3;
    const corners: Array<[number, number, number, number]> = [
      [x + 6, y + 6, 1, 1], [x + cell - 8, y + 6, -1, 1],
      [x + 6, y + cell - 8, 1, -1], [x + cell - 8, y + cell - 8, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + k * sy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + k * sx, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** cell drawn at a scale (placement pop / clear afterimage) */
  drawCellScaled(value: number, x: number, y: number, cell: number, scale: number, alpha = 1) {
    if (value === 0 || scale <= 0.02) return;
    const ctx = this.ctx;
    const size = CELL * scale;
    const dx = x + (CELL - size) / 2;
    const dy = y + (CELL - size) / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.cellSprite(value), dx, dy, size, size);
    ctx.restore();
  }

  /**
   * Blast target cell. The reference tinted it orange over the block, which measures
   * 1.02:1 — indistinguishable. Now: darken the cell, then a bright warm rim + corner
   * ticks, so the blast reads on blocks, bombs and empty cells alike.
   */
  drawBlastCell(x: number, y: number, cell: number, t: number, isBomb = false) {
    const ctx = this.ctx;
    const hot = 0.55 + 0.45 * Math.sin((t % 1) * Math.PI * 2 * 3);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(x, y, cell, cell);
    ctx.strokeStyle = `rgba(255,196,92,${(0.55 + hot * 0.45).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
    if (!isBomb) { ctx.restore(); return; }
    ctx.strokeStyle = `rgba(255,255,255,${(0.25 + hot * 0.4).toFixed(3)})`;
    ctx.lineWidth = 2;
    const k = 9;
    const corners: Array<[number, number, number, number]> = [
      [x + 5, y + 5, 1, 1], [x + cell - 5, y + 5, -1, 1],
      [x + 5, y + cell - 5, 1, -1], [x + cell - 5, y + cell - 5, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + k * sy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + k * sx, cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** expanding shockwave ring for a blast */
  drawShockwave(cx: number, cy: number, radius: number, alpha: number, hue = 40) {
    if (radius <= 0 || alpha <= 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = `hsl(${hue}, 95%, 68%)`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawBlastOverlay(x: number, y: number, occupied: boolean) {
    this.ctx.fillStyle = occupied ? 'rgba(255,150,40,0.27)' : 'rgba(255,200,120,0.12)';
    this.ctx.fillRect(x, y, CELL, CELL);
  }

  clear(color = hex(C.BG)) {
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    this.ctx.restore();
  }
}
