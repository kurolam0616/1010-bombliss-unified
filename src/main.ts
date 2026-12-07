// Entry point — boots the canvas app and exposes read-only hooks used by gates.
import { App } from './app/app.ts';
import { snapshot } from '../src/core/game.ts';
import { LOGICAL_H, LOGICAL_W, PROFILES, layoutSnapshot, mmPerLogicalPx } from './app/layout.ts';
import type { ActionName } from './app/input.ts';
import { sound } from './app/audio.ts';
import { CustomScreen } from './app/screens.ts';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const app = new App(canvas);
app.start();
document.getElementById('boot')?.remove();

function state() {
  const g = app.game?.game ?? null;
  return {
    screen: app.screen,
    paused: app.game?.paused ?? false,
    modal: app.game?.pauseModal ? 'pause' : (app.game?.goModal ? 'gameover' : null),
    muted: sound.muted,
    coarse: app.input.coarse,
    uiMode: app.uiMode,
    scale: app.scale,
    viewport: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
    settings: app.settings,
    game: g ? snapshot(g) : null,
  };
}

(window as any).__app = {
  app,
  state,
  fit: () => app.measure(),
  press: (a: ActionName) => { app.inject(a); },
  nav: (dr: number, dc: number) => { app.injectNav(dr, dc); },
  tap: (x: number, y: number) => { app.pointerDown(x, y); app.advance(16); },
  tick: (ms: number) => app.advance(ms),
  startGame: (diff: string) => app.startGame(diff as any),
  startCustom: () => {
    app.custom = new CustomScreen(null);
    app.screen = 'custom';
  },
  showGameOver: () => {
    if (!app.game) return;
    app.game['goShown'] = false;
    app.game.showGameOver(app.game.timeMs);
  },
  setMuted: (m: boolean) => { sound.setMuted(m); },
  setUiMode: (m: 'touch' | 'pad' | 'key' | 'auto') => app.setUiMode(m),
  uiMode: () => app.uiMode,
  logic: { w: LOGICAL_W, h: LOGICAL_H },
  layout: layoutSnapshot(),
  profiles: PROFILES,
  mm: (name: string) => {
    const p = PROFILES.find((x) => x.name === name) ?? PROFILES[0];
    return mmPerLogicalPx(p);
  },
};

// PWA: cache-first service worker (offline reload proven by gates/behaviour)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is best effort */ });
  });
}
