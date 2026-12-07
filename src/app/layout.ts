// Layout — numbers lifted from reference/pygame/screens.py (TSP edition canon).
// Portrait is NOT a separate layout: the game is a fixed 1280×720 landscape
// surface that is letterboxed into any viewport, exactly like the handheld.

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

export const CELL = 66;
export const BOARD_W = CELL * 10; // 660
export const BOARD_H = CELL * 10; // 660
export const BOARD_X = (LOGICAL_W - BOARD_W - 540) / 2; // 40
export const BOARD_Y = (LOGICAL_H - BOARD_H) / 2; // 30

export const PANEL_X = BOARD_X + BOARD_W + 44; // 744
export const PANEL_W = LOGICAL_W - PANEL_X - 48; // 488
export const PANEL_Y = 36;
export const PANEL_H = LOGICAL_H - PANEL_Y * 2; // 648

export const TRAY_SLOT = 152;
export const TRAY_GAP = 16;
export const TRAY_SLOT_W = Math.floor((PANEL_W - 56 - TRAY_GAP * 2) / 3); // 133

// ── presentation timing (feel) ──────────────────────────────────────────────
// The reference used a flat 550 ms per chain wave. Measured with probe_pacing.ts
// that left the player unable to act for 84 % of a bot session (worst turn 6.6 s,
// 12 waves) with no visual escalation. The curve below keeps long chains readable
// while cutting the aggregate lockout ~45 %, and `confirm` may skip a wave after
// WAVE_MIN_DWELL_MS — the input never stops responding, it just accelerates.
export const WAVE_MS = 550; // reference value, kept for the record
export const WAVE_MS_CURVE = [340, 250, 210, 190, 170, 160, 150, 140, 130, 120];
export const WAVE_MIN_DWELL_MS = 90;
export const INPUT_BUFFER_MS = 220;
export const POP_MS = 160;
export const CLEAR_MS = 220;
export const SCORE_ROLL_MS = 260;

export const MOVE_REPEAT_MS = 180;
export const MAX_PARTICLES = 260;

// Custom-config screen rhythm. The shipped TSP build overlapped START/BACK with
// the "ALL-BOMB EVERY N TURNS" row and pushed the interval chips past the panel;
// these numbers are the fix, and scripts/gates/geometry.ts enforces them.
export const CUSTOM = {
  W: 980,
  H: 640,
  LABEL_TOP: 66,
  GROUP_TOP: 84,
  GROUP_STEP: 38,
  GROUP_H: 34,
  BOMB_LABEL_Y: 398,
  BOMB_ROW_Y: 420,
  INT_LABEL_Y: 468,
  INT_ROW_Y: 490,
  BTN_Y: 552,
  BTN_H: 56,
  ROW_H: 36,
  PAD: 24,
} as const;

// panel geometry used by the touch strip (only drawn for coarse pointers)
export const TOUCH_BTN_H = 72;
export const TOUCH_BTN_GAP = 12;

export interface DeviceProfile {
  name: string;
  /** physical panel diagonal in inches — used for the mm readability gate */
  diagonalInch: number;
  /** logical size of the panel the game is rendered into, in CSS px */
  viewport: { w: number; h: number };
  coarse: boolean;
  /** typical eye distance in cm — used for the angular readability gate */
  viewingCm: number;
}

export const PROFILES: DeviceProfile[] = [
  // TSP is a pad handheld with no touch panel: hints show A/B/X/Y, no touch strip
  { name: 'tsp', diagonalInch: 4.0, viewport: { w: 1280, h: 720 }, coarse: false, viewingCm: 22 },
  { name: 'phone-landscape', diagonalInch: 6.1, viewport: { w: 844, h: 390 }, coarse: true, viewingCm: 26 },
  { name: 'tablet', diagonalInch: 10.9, viewport: { w: 1180, h: 820 }, coarse: true, viewingCm: 35 },
  { name: 'desktop', diagonalInch: 15.6, viewport: { w: 1440, h: 900 }, coarse: false, viewingCm: 60 },
];

/** mm per logical canvas px for a profile (canvas is letterboxed, so px scale matters). */
export function mmPerLogicalPx(p: DeviceProfile): number {
  const diagPx = Math.hypot(p.viewport.w, p.viewport.h);
  const scale = Math.min(p.viewport.w / LOGICAL_W, p.viewport.h / LOGICAL_H);
  const diagLogical = diagPx / scale;
  return (p.diagonalInch * 25.4) / diagLogical;
}

/** cap-height fraction of the font size used for the mm gate (DejaVu/System sans). */
export const CAP_RATIO = 0.72;

export interface LayoutSnapshot {
  board: { x: number; y: number; w: number; h: number };
  panel: { x: number; y: number; w: number; h: number };
  tray: { x: number; y: number; slotW: number; slotH: number; gap: number };
  deadSpaceBelow: number;
  cardAspect: number;
}

export function waveMs(waveIndex: number): number {
  return WAVE_MS_CURVE[Math.min(waveIndex, WAVE_MS_CURVE.length - 1)];
}

export function layoutSnapshot(): LayoutSnapshot {
  const trayY = PANEL_Y + 300;
  return {
    board: { x: BOARD_X, y: BOARD_Y, w: BOARD_W, h: BOARD_H },
    panel: { x: PANEL_X, y: PANEL_Y, w: PANEL_W, h: PANEL_H },
    tray: { x: PANEL_X + 28, y: trayY, slotW: TRAY_SLOT_W, slotH: TRAY_SLOT, gap: TRAY_GAP },
    deadSpaceBelow: LOGICAL_H - (BOARD_Y + BOARD_H),
    cardAspect: TRAY_SLOT_W / TRAY_SLOT,
  };
}
