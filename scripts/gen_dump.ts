import { generate3Pieces, type Piece } from '../src/core/pieces.ts';
import { DetRng } from '../src/core/rng.ts';

const seed = Number(process.argv[2] ?? 5);
const rng = new DetRng(seed);
const dump = (ps: Piece[]) => ps.map((p) => [p.name, p.blocks, p.bombs]);
const out = [dump(generate3Pieces('normal', rng)), dump(generate3Pieces('normal', rng)), dump(generate3Pieces('normal', rng))];
console.log(JSON.stringify(out));
