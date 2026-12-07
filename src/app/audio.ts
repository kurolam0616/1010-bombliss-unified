// Sound — mirrors reference/pygame/sound.py: same clips, same event names,
// chain volume ramp 0.55 + 0.15*wave (no pitch shift), master 0.8.
import { AUDIO_DATA } from './audio_data.ts';

export const SFX = {
  menu_move: 'select_change',
  cancel: 'select_change',
  rotate: 'select_change',
  confirm: 'select_confirm',
  place: 'bomb_set',
  bomb_warn: 'get_item',
  pause: 'pause',
  gameover: 'mission_fail',
  newbest: 'mission_clear',
  explode: 'bomb_explode',
  largeboom: 'bomb_explode',
} as const;

export type SoundName = keyof typeof SFX;

const DEFAULT_VOLUME = 0.8;

export class Sound {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private decoded = new Set<string>();
  muted = false;

  constructor() {
    try {
      const saved = localStorage.getItem('bombliss1010.muted');
      if (saved !== null) this.muted = saved === '1';
    } catch { /* storage may be blocked */ }
  }

  /** must be called from a user gesture on mobile */
  unlock() {
    const ctx = this.ac();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  private ac(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem('bombliss1010.muted', m ? '1' : '0'); } catch { /* ignore */ }
  }

  play(name: SoundName, volume = 1.0) {
    if (this.muted) return;
    const ctx = this.ac();
    if (!ctx) return;
    const file = SFX[name];
    const data = AUDIO_DATA[file];
    if (!data) return;
    const go = (buf: AudioBuffer) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = Math.min(1, DEFAULT_VOLUME * volume);
      src.connect(gain).connect(ctx.destination);
      src.start();
    };
    const cached = this.buffers.get(file);
    if (cached) { go(cached); return; }
    if (this.decoded.has(file)) return;
    this.decoded.add(file);
    const bin = atob(data.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    void ctx.decodeAudioData(bytes.buffer).then((buf) => {
      this.buffers.set(file, buf);
      go(buf);
    }).catch(() => { this.decoded.delete(file); });
  }

  chainExplode(wave: number) {
    this.play('explode', Math.min(1, 0.55 + wave * 0.15));
  }
}

export const sound = new Sound();
