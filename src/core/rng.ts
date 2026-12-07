// Deterministic RNG — mulberry32, bit-identical to scripts/parity_ref.py's DetRng.
// The reference Python build is driven by random.Random(); for parity we inject this
// RNG into both sides so piece generation is comparable turn by turn.

export interface Rng {
  random(): number;
  randrange(n: number): number;
  randint(a: number, b: number): number;
  shuffle<T>(list: T[]): void;
  choice<T>(list: T[]): T;
}

export class DetRng implements Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), 1 | t) >>> 0;
    const u = t + Math.imul(t ^ (t >>> 7), 61 | t);
    t = (u ^ t) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  random(): number {
    return this.next();
  }

  // floor(random()*n) — same as random.Random.randrange for n > 0
  randrange(n: number): number {
    return Math.floor(this.next() * n);
  }

  randint(a: number, b: number): number {
    return Math.floor(this.next() * (b - a + 1)) + a;
  }

  shuffle<T>(list: T[]): void {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.randrange(i + 1);
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
  }

  choice<T>(list: T[]): T {
    return list[this.randrange(list.length)];
  }
}
