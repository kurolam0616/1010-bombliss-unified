// Input hub — the ONLY surface game logic sees is the abstract action list below.
// Keyboard, gamepad and pointer each map into it (control-model rule).
//
// Canon mapping (TSP, Nintendo-positional):
//   confirm = east button (SDL 1 / Gamepad 1)   back = south (SDL 0 / Gamepad 0)
//   (no rotate: removed in v3.2.0)              mute = west (SDL 2 / Gamepad 2)
//   pause   = Start (SDL 7 / Gamepad 9)         tray cycle = L1/R1 (SDL 4/5, Gamepad 4/5)
//   d-pad / left stick / WASD / arrows = nav    180 ms hold repeat while dragging

export type ActionName =
  | 'confirm' | 'back' | 'pause' | 'mute' | 'cycleLeft' | 'cycleRight';

export interface NavEvent { dr: number; dc: number }

const KEY_ACTIONS: Record<string, ActionName> = {
  Enter: 'confirm',
  ' ': 'confirm',
  Escape: 'back',
  p: 'pause',
  P: 'pause',
  m: 'mute',
  M: 'mute',
  q: 'cycleLeft',
  Q: 'cycleLeft',
  Tab: 'cycleLeft',
  e: 'cycleRight',
  E: 'cycleRight',
};

const KEY_DIRS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], w: [-1, 0], W: [-1, 0],
  ArrowDown: [1, 0], s: [1, 0], S: [1, 0],
  ArrowLeft: [0, -1], a: [0, -1], A: [0, -1],
  ArrowRight: [0, 1], d: [0, 1], D: [0, 1],
};

// Standard Gamepad API mapping. Nintendo positional layout falls out of it:
// index 0 is the south face button (B on Nintendo), 1 east (A), 3 north (X), 2 west (Y).
// X / SDL 3 is deliberately unmapped: rotation was removed in v3.2.0.
const PAD_ACTIONS: Record<number, ActionName> = {
  1: 'confirm',
  0: 'back',
  2: 'mute',
  9: 'pause',
  4: 'cycleLeft',
  5: 'cycleRight',
};

export class InputHub {
  // listeners accumulate here; beginFrame swaps them in once per frame. Clearing
  // the live sets inside beginFrame (the obvious version) drops every event that
  // arrives between frames — which is exactly when keyboard input arrives.
  private pressed = new Set<ActionName>();
  private navQueue: NavEvent[] = [];
  private pendingPressed = new Set<ActionName>();
  private pendingNav: NavEvent[] = [];
  private keysDown = new Set<string>();
  private padPrev: boolean[] = [];
  private axisPrev: [number, number] = [0, 0];
  private padIndex: number | null = null;
  /** set true when the last input came from a touch/pen pointer */
  coarse = typeof window !== 'undefined'
    ? (window.matchMedia?.('(pointer: coarse)').matches ?? false)
    : false;
  usingPad = false;

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const a = KEY_ACTIONS[e.key];
    if (a) {
      this.pendingPressed.add(a);
      if (e.key === 'Tab' || e.key === ' ') e.preventDefault();
    }
    const d = KEY_DIRS[e.key];
    if (d) {
      this.keysDown.add(e.key);
      this.pendingNav.push({ dr: d[0], dc: d[1] });
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.key);
  };

  attachKeyboard(target: Window) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
  }

  detachKeyboard(target: Window) {
    target.removeEventListener('keydown', this.onKeyDown);
    target.removeEventListener('keyup', this.onKeyUp);
  }

  /** call once per frame, before screens handle input: drain what arrived since last frame */
  beginFrame() {
    this.pressed = this.pendingPressed;
    this.pendingPressed = new Set();
    this.navQueue = this.pendingNav;
    this.pendingNav = [];
    this.pollGamepad();
  }

  private pollGamepad() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads
      ? navigator.getGamepads()
      : [];
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (p && p.connected) { pad = p; break; }
    }
    if (!pad) {
      if (this.padIndex !== null) { this.padIndex = null; this.padPrev = []; }
      return;
    }
    this.padIndex = pad.index;
    this.usingPad = true;

    for (let i = 0; i < pad.buttons.length; i++) {
      const now = pad.buttons[i].pressed;
      const was = this.padPrev[i] ?? false;
      if (now && !was) {
        const a = PAD_ACTIONS[i];
        if (a) this.pressed.add(a);
        if (i === 12) this.navQueue.push({ dr: -1, dc: 0 });
        if (i === 13) this.navQueue.push({ dr: 1, dc: 0 });
        if (i === 14) this.navQueue.push({ dr: 0, dc: -1 });
        if (i === 15) this.navQueue.push({ dr: 0, dc: 1 });
      }
      this.padPrev[i] = now;
    }

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const nx = Math.abs(ax) > 0.35 ? Math.sign(ax) : 0;
    const ny = Math.abs(ay) > 0.35 ? Math.sign(ay) : 0;
    if ((nx || ny) && (nx !== this.axisPrev[0] || ny !== this.axisPrev[1])) {
      this.navQueue.push({ dr: ny, dc: nx });
    }
    this.axisPrev = [nx, ny];
  }

  /** true = pressed this frame (edge triggered) */
  consume(action: ActionName): boolean {
    return this.pressed.has(action);
  }

  /** first nav edge this frame, or null */
  navDir(): NavEvent | null {
    return this.navQueue.length > 0 ? this.navQueue[0] : null;
  }

  /** held direction for cursor repeat (keyboard + stick) */
  heldDir(): NavEvent | null {
    let dr = 0;
    let dc = 0;
    for (const k of this.keysDown) {
      const d = KEY_DIRS[k];
      if (!d) continue;
      dr += d[0];
      dc += d[1];
    }
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads
      ? navigator.getGamepads()
      : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.abs(ax) > 0.35) dc = Math.sign(ax);
      if (Math.abs(ay) > 0.35) dr = Math.sign(ay);
      const b = pad.buttons;
      if (b[12]?.pressed) dr = -1;
      if (b[13]?.pressed) dr = 1;
      if (b[14]?.pressed) dc = -1;
      if (b[15]?.pressed) dc = 1;
      break;
    }
    if (dr || dc) return { dr: Math.sign(dr), dc: Math.sign(dc) };
    return null;
  }

  // synthetic input, used by gates and the Playwright smoke test
  emit(action: ActionName) {
    this.pressed.add(action);
  }

  emitNav(dr: number, dc: number) {
    this.navQueue.push({ dr, dc });
  }
}
