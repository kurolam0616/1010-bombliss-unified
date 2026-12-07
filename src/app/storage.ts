// Best scores + mute — same shape as reference/pygame/settings.py (per-difficulty best).
import { ALL_DIFFICULTIES, type DifficultyName } from '../core/constants.ts';

export interface Settings {
  bestScores: Record<string, number>;
  muted: boolean;
}

const KEY = 'bombliss1010.settings.v1';

export function loadSettings(): Settings {
  const out: Settings = { bestScores: {}, muted: false };
  for (const d of ALL_DIFFICULTIES) out.bestScores[d] = 0;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as Partial<Settings>;
      if (data.bestScores && typeof data.bestScores === 'object') {
        for (const d of ALL_DIFFICULTIES) {
          const v = Number(data.bestScores[d]);
          if (Number.isFinite(v) && v > 0) out.bestScores[d] = Math.floor(v);
        }
      }
      out.muted = Boolean(data.muted);
    }
  } catch { /* corrupt or blocked storage: defaults */ }
  return out;
}

export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function bestScore(s: Settings, difficulty: DifficultyName): number {
  return s.bestScores[difficulty] ?? 0;
}

export function recordBest(s: Settings, difficulty: DifficultyName, score: number): boolean {
  if (score > bestScore(s, difficulty)) {
    s.bestScores[difficulty] = score;
    saveSettings(s);
    return true;
  }
  return false;
}
