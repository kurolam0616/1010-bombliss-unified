// App shell — owns the canvas, the frame loop and screen switching.
// Mirrors reference/pygame/main.py App.
import { Difficulty, type DifficultyName } from '../core/constants.ts';
import { Game } from '../core/game.ts';
import { InputHub, type ActionName } from './input.ts';
import { LOGICAL_H, LOGICAL_W } from './layout.ts';
import { Renderer } from './renderer.ts';
import { CustomScreen, GameScreen, TitleScreen, type UiMode } from './screens.ts';
import { loadSettings, type Settings } from './storage.ts';
import { sound } from './audio.ts';
import type { CustomConfig } from '../core/pieces.ts';

export class App {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  renderer: Renderer;
  input = new InputHub();
  settings: Settings = loadSettings();

  title: TitleScreen;
  custom: CustomScreen | null = null;
  game: GameScreen | null = null;
  screen: 'title' | 'custom' | 'game' = 'title';

  scale = 1;
  offsetX = 0;
  offsetY = 0;

  uiMode: UiMode = 'touch';

  private lastTs = 0;
  private raf = 0;
  private quit = false;
  private lastDiff: DifficultyName = Difficulty.NORMAL;
  private lastConfig: CustomConfig | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2d canvas unavailable');
    this.ctx = ctx;
    this.renderer = new Renderer(ctx);
    this.title = new TitleScreen(this.settings);
    sound.muted = this.settings.muted;
    this.input.attachKeyboard(window);
    this.attachPointer();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => this.resize());
  }

  // ── lifecycle ──
  start() {
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      if (this.quit) return;
      this.tick(ts);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.quit = true;
    cancelAnimationFrame(this.raf);
    this.input.detachKeyboard(window);
  }

  tick(ts: number) {
    const dt = Math.min(100, Math.max(0, ts - this.lastTs));
    this.lastTs = ts;
    this.input.beginFrame();
    this.updateUiMode();
    this.handle(dt);
    this.update(dt);
    this.render();
  }

  /** drive one frame without RAF (gates + tests) */
  advance(dtMs: number) {
    this.lastTs = performance.now();
    this.input.beginFrame();
    this.updateUiMode();
    this.handle(dtMs);
    this.update(dtMs);
    this.render();
  }

  private uiModeLocked = false;

  /** force a mode for gates; pass 'auto' to follow the connected device again */
  setUiMode(mode: UiMode | 'auto') {
    if (mode === 'auto') this.uiModeLocked = false;
    else { this.uiMode = mode; this.uiModeLocked = true; }
  }

  private updateUiMode() {
    if (this.uiModeLocked) return;
    if (this.input.coarse) this.uiMode = 'touch';
    else this.uiMode = this.input.usingPad ? 'pad' : 'key';
  }

  /** inject a synthetic action (gates/tests): skips beginFrame so the press survives */
  inject(action: ActionName, dtMs = 16) {
    this.input.beginFrame();
    this.updateUiMode();
    this.input.emit(action);
    this.handle(dtMs);
    this.update(dtMs);
    this.render();
  }

  injectNav(dr: number, dc: number, dtMs = 16) {
    this.input.beginFrame();
    this.updateUiMode();
    this.input.emitNav(dr, dc);
    this.handle(dtMs);
    this.update(dtMs);
    this.render();
  }

  private handle(dt: number) {
    if (this.screen === 'game' && this.game) {
      this.game.handle(this.input, dt, this.now());
      return;
    }
    if (this.screen === 'custom' && this.custom) {
      const action = this.custom.handle(this.input);
      if (action) {
        if (action.kind === 'start') { this.custom = null; this.startGame('custom', action.config); }
        else { this.custom = null; this.screen = 'title'; sound.play('cancel'); }
      }
      return;
    }
    const action = this.title.handle(this.input);
    if (!action) return;
    if (action.kind === 'start') {
      this.startGame(this.title.ITEMS[this.title.menu.focus] ?? Difficulty.NORMAL);
    } else if (action.kind === 'custom') {
      this.custom = new CustomScreen(this.lastConfig);
      this.screen = 'custom';
    } else {
      this.exitApp();
    }
  }

  private update(dt: number) {
    if (this.game) this.game.update(dt);
  }

  private render() {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * this.offsetX, dpr * this.offsetY);
    const t = performance.now() / 1000;
    if (this.screen === 'game' && this.game) this.game.draw(this.renderer, t, this.uiMode);
    else if (this.screen === 'custom' && this.custom) {
      this.title.draw(this.renderer, t, this.uiMode);
      this.custom.draw(this.renderer, t);
    } else this.title.draw(this.renderer, t, this.uiMode);
  }

  private now(): number {
    return this.game ? this.game.timeMs : 0;
  }

  // ── navigation ──
  startGame(difficulty: DifficultyName, config: CustomConfig | null = null) {
    this.lastDiff = difficulty;
    this.lastConfig = config;
    const game = new Game(difficulty, config, null);
    this.game = new GameScreen(
      game, this.settings,
      () => { this.game = null; this.screen = 'title'; },
      () => this.startGame(difficulty, config),
    );
    this.screen = 'game';
    sound.unlock();
  }

  exitApp() {
    // browser cannot close a tab it did not open; show the title again instead
    this.screen = 'title';
    this.game = null;
    this.custom = null;
    this.title.menu.focus = 4;
  }

  // ── canvas sizing ──
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.canvas.width = Math.max(1, Math.round(vw * dpr));
    this.canvas.height = Math.max(1, Math.round(vh * dpr));
    this.canvas.style.width = vw + 'px';
    this.canvas.style.height = vh + 'px';
    this.scale = Math.min(vw / LOGICAL_W, vh / LOGICAL_H);
    this.offsetX = (vw - LOGICAL_W * this.scale) / 2;
    this.offsetY = (vh - LOGICAL_H * this.scale) / 2;
  }

  toLogical(clientX: number, clientY: number): [number, number] {
    const rect = this.canvas.getBoundingClientRect();
    return [
      (clientX - rect.left - this.offsetX) / this.scale,
      (clientY - rect.top - this.offsetY) / this.scale,
    ];
  }

  // ── pointer ──
  private attachPointer() {
    const canvas = this.canvas;
    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      sound.unlock();
      const [x, y] = this.toLogical(e.clientX, e.clientY);
      this.pointerDown(x, y);
      dragging = true;
      canvas.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const [x, y] = this.toLogical(e.clientX, e.clientY);
      if (this.screen === 'game' && this.game) this.game.pointerMove(x, y);
    });
    canvas.addEventListener('pointerup', (e) => {
      dragging = false;
      const [x, y] = this.toLogical(e.clientX, e.clientY);
      if (this.screen === 'game' && this.game) this.game.pointerMove(x, y);
      e.preventDefault();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pointerDown(x: number, y: number) {
    if (this.screen === 'game' && this.game) {
      if (this.game.tapModal(x, y)) return;
      this.game.pointerTap(x, y);
      return;
    }
    if (this.screen === 'custom' && this.custom) {
      const action = this.custom.tap(x, y);
      if (action) {
        if (action.kind === 'start') { this.custom = null; this.startGame('custom', action.config); }
        else { this.custom = null; this.screen = 'title'; sound.play('cancel'); }
      }
      return;
    }
    const action = this.title.tap(x, y);
    if (action) {
      if (action.kind === 'start') this.startGame(this.title.ITEMS[this.title.menu.focus] ?? Difficulty.NORMAL);
      else if (action.kind === 'custom') { this.custom = new CustomScreen(this.lastConfig); this.screen = 'custom'; }
      else this.exitApp();
    }
  }

  // ── measurement pass for the fit gate ──
  measure(): ReturnType<Renderer['endMeasure']> {
    this.renderer.beginMeasure();
    const t = performance.now() / 1000;
    if (this.screen === 'game' && this.game) this.game.draw(this.renderer, t, this.uiMode);
    else if (this.screen === 'custom' && this.custom) {
      this.title.draw(this.renderer, t, this.uiMode);
      this.custom.draw(this.renderer, t);
    } else this.title.draw(this.renderer, t, this.uiMode);
    return this.renderer.endMeasure();
  }
}
