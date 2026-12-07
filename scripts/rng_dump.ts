// Cross-check DetRng against the Python reference RNG.
import { DetRng } from '../src/core/rng.ts';

const seed = Number(process.argv[2] ?? 7);
const n = Number(process.argv[3] ?? 5);
const r = new DetRng(seed);
const vals: number[] = [];
for (let i = 0; i < n; i++) vals.push(r.next());
console.log(JSON.stringify({ seed, values: vals }));
