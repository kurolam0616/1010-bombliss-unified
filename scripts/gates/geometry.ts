// Gate 1 — geometry. Imports the real layout module and prints a table per
// device profile. Fails on overflow, dead space, aspect drift, small touch
// targets, or the custom screen rhythm regressing into overlap.
import {
  BOARD_H, BOARD_W, BOARD_X, BOARD_Y, CELL, CUSTOM, LOGICAL_H, LOGICAL_W, PANEL_H, PANEL_W,
  PANEL_X, PANEL_Y, PROFILES, TOUCH_BTN_GAP, TOUCH_BTN_H, TRAY_GAP, TRAY_SLOT, TRAY_SLOT_W,
  layoutSnapshot, mmPerLogicalPx,
} from '../../src/app/layout.ts';

let failures = 0;
const fail = (msg: string) => { failures++; console.log('  ✗ ' + msg); };
const ok = (msg: string) => console.log('  ✓ ' + msg);

const frame = { x: 0, y: 0, w: LOGICAL_W, h: LOGICAL_H };
const inside = (x: number, y: number, w: number, h: number) =>
  x >= 0 && y >= 0 && x + w <= frame.w && y + h <= frame.h;

console.log('[geometry] frame 1280×720');

// ── content inside the frame ────────────────────────────────────────────────
if (!inside(BOARD_X, BOARD_Y, BOARD_W, BOARD_H)) fail('board overflows the frame');
else ok(`board ${BOARD_W}×${BOARD_H} at (${BOARD_X},${BOARD_Y})`);
if (!inside(PANEL_X, PANEL_Y, PANEL_W, PANEL_H)) fail('panel overflows the frame');
else ok(`panel ${PANEL_W}×${PANEL_H} at (${PANEL_X},${PANEL_Y})`);

// tray row
const trayX = PANEL_X + 28;
const trayY = PANEL_Y + 300;
const trayRight = trayX + TRAY_SLOT_W * 3 + TRAY_GAP * 2;
if (trayRight > PANEL_X + PANEL_W - 10) fail(`tray row overflows the panel (${trayRight})`);
else ok('tray row fits the panel');
if (trayY + TRAY_SLOT > PANEL_Y + PANEL_H - 100) fail('tray collides with the hint strip');
else ok('tray clears the hint strip');

// ── dead space and card aspect ──────────────────────────────────────────────
const snap = layoutSnapshot();
const dead = snap.deadSpaceBelow / LOGICAL_H;
if (dead > 0.22) fail(`dead space below board ${(dead * 100).toFixed(1)}% > 22%`);
else ok(`dead space below board ${(dead * 100).toFixed(1)}%`);

const canonAspect = 133 / 152; // TSP tray slot
const drift = Math.abs(snap.cardAspect / canonAspect - 1);
if (drift > 0.05) fail(`tray aspect drift ${(drift * 100).toFixed(1)}% > 5%`);
else ok(`tray aspect ${snap.cardAspect.toFixed(3)} (canon ${canonAspect.toFixed(3)})`);

// ── custom screen rhythm (the shipped overlap must not come back) ────────────
{
  const groupBottom = CUSTOM.GROUP_TOP + 8 * CUSTOM.GROUP_STEP - (CUSTOM.GROUP_STEP - CUSTOM.GROUP_H);
  if (groupBottom > CUSTOM.BOMB_LABEL_Y - 8) fail(`group rows reach ${groupBottom}, BOMBS label at ${CUSTOM.BOMB_LABEL_Y}`);
  if (CUSTOM.BOMB_ROW_Y + CUSTOM.ROW_H > CUSTOM.INT_LABEL_Y - 4) fail('bomb chips collide with the interval label');
  if (CUSTOM.INT_ROW_Y + CUSTOM.ROW_H > CUSTOM.BTN_Y - 8) fail('interval chips collide with START/BACK');
  if (CUSTOM.BTN_Y + CUSTOM.BTN_H > CUSTOM.H - CUSTOM.PAD) fail('START/BACK fall outside the panel');
  if (CUSTOM.INT_ROW_Y + CUSTOM.ROW_H > CUSTOM.H - CUSTOM.PAD) fail('interval chips fall outside the panel');
  ok('custom screen rows do not overlap and stay inside the panel');
}

// ── per-profile physical checks ─────────────────────────────────────────────
console.log('\n[geometry] per device profile');
for (const p of PROFILES) {
  const mm = mmPerLogicalPx(p);
  const btnMm = TOUCH_BTN_H * mm;
  const trayMm = TRAY_SLOT_W * mm;
  const cellMm = CELL * mm;
  const touchOk = !p.coarse || btnMm >= 6 || p.name === 'tsp';
  console.log(`  ${p.name.padEnd(15)} ${mm.toFixed(4)} mm/px  touch button ${btnMm.toFixed(1)}mm  tray ${trayMm.toFixed(1)}mm  cell ${cellMm.toFixed(1)}mm`);
  if (p.coarse && btnMm < 6) fail(`${p.name}: touch button ${btnMm.toFixed(2)}mm < 6mm`);
  if (p.coarse && trayMm < 8) fail(`${p.name}: tray slot ${trayMm.toFixed(2)}mm < 8mm`);
  if (!touchOk) fail(`${p.name}: touch target check`);
}

// touch strip inside the panel
{
  const w = (PANEL_W - 56 - TOUCH_BTN_GAP * 2) / 3;
  const y = PANEL_Y + PANEL_H - TOUCH_BTN_H - 18;
  const right = PANEL_X + 28 + w * 3 + TOUCH_BTN_GAP * 2;
  if (right > PANEL_X + PANEL_W - 20) fail('touch buttons overflow the panel');
  if (y < PANEL_Y + 440) fail('touch buttons overlap the tray');
  ok('touch strip fits below the tray');
}

if (failures > 0) {
  console.error(`\nGEOMETRY FAILED — ${failures} finding(s)`);
  process.exit(1);
}
console.log('\nGEOMETRY OK');
