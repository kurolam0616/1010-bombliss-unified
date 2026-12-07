// Parity gate: re-run the UNMODIFIED Python reference and compare the TS core.
//   node scripts/parity.ts            (npm run test:parity)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { blastOffsets, blastTypeName, largeBombOffsets, resolve } from '../src/core/blast.ts';
import { fmtScore, Difficulty } from '../src/core/constants.ts';
import { Game, snapshot } from '../src/core/game.ts';
import { Grid } from '../src/core/grid.ts';
import {
  ALL_PIECES, EASY_POOL, NORMAL_BOMBS, NORMAL_POOL, PIECE_GROUPS, defaultCustomConfig,
  getPool, rotateBlocks,
} from '../src/core/pieces.ts';
import { DetRng } from '../src/core/rng.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ref = (...args: string[]) =>
  JSON.parse(execFileSync('python3', [path.join(here, 'parity_ref.py'), ...args], {
    encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  }));

let failures = 0;
const fail = (msg: string) => { failures++; if (failures <= 12) console.log('  ✗ ' + msg); };

const j = (v: unknown) => JSON.stringify(v);
const sortPairs = (arr: number[][]) =>
  arr.map((p) => [p[0], p[1]]).sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));

// ── 1. static tables ────────────────────────────────────────────────────────
console.log('[1/4] static tables');
{
  const s = ref('static');
  for (let total = 0; total <= 6; total++) {
    if (j(blastOffsets(total)) !== j(s.offsets[String(total)])) fail(`blastOffsets(${total})`);
    if (blastTypeName(total) !== s.types[String(total)]) fail(`blastTypeName(${total})`);
  }
  if (j(largeBombOffsets()) !== j(s.largeOffsets)) fail('largeBombOffsets');

  const names = Object.keys(s.pieces);
  if (names.length !== Object.keys(ALL_PIECES).length) fail('ALL_PIECES count');
  for (const name of names) {
    if (j(ALL_PIECES[name].blocks) !== j(s.pieces[name])) fail(`piece ${name} blocks`);
    // 4 rotations of every piece
    let cur = ALL_PIECES[name].blocks;
    for (let k = 0; k < 3; k++) {
      cur = rotateBlocks(cur);
      if (j(cur) !== j(s.rotations[name][k + 1])) fail(`rotation ${name} #${k + 1}`);
    }
  }
  if (j(PIECE_GROUPS.map((g) => [g.label, g.pieces.map((p) => p.name)])) !== j(s.groups)) fail('PIECE_GROUPS');
  for (const [key, pool] of Object.entries({
    easy: EASY_POOL, normal: NORMAL_POOL, normalBombs: NORMAL_BOMBS, hard: getPool(Difficulty.HARD),
  }) as Array<[string, Array<{ name: string }>]>) {
    if (j(pool.map((p) => p.name)) !== j(s.pools[key])) fail(`pool ${key}`);
  }
  const dc = defaultCustomConfig();
  if (j([dc.selectedPieces, dc.bombsPerPiece, dc.bombPieceInterval]) !==
      j([s.defaultCustom.selected, s.defaultCustom.bombs, s.defaultCustom.interval])) fail('defaultCustomConfig');
  for (const [v, out] of Object.entries(s.fmt)) {
    if (fmtScore(Number(v)) !== out) fail(`fmtScore(${v})`);
  }
  console.log(`  pieces=${names.length} groups=${PIECE_GROUPS.length} pools=4`);
}

// ── 2. RNG stream ───────────────────────────────────────────────────────────
console.log('[2/4] RNG stream');
{
  for (const seed of [1, 7, 42, 99991]) {
    const py = ref('rng', '--seed', String(seed), '--n', '25');
    const r = new DetRng(seed);
    const mine = Array.from({ length: 25 }, () => r.next());
    if (j(mine) !== j(py.values)) fail(`rng seed ${seed}`);
  }
}

// ── 3. resolve() over generated boards ──────────────────────────────────────
console.log('[3/4] blast resolve');
{
  const py = ref('resolve', '--cases', '1500', '--seed', '11');
  let exploded = 0;
  let chains = 0;
  for (let i = 0; i < py.cases.length; i++) {
    const c = py.cases[i];
    const g = new Grid();
    g.data = c.before.map((row: number[]) => row.slice());
    const res = resolve(g);
    const exp = c.result;
    if ((res === null) !== (exp === null)) { fail(`case ${i}: null-ness`); continue; }
    if (j(g.data) !== j(c.after)) { fail(`case ${i}: board after`); continue; }
    if (res === null) continue;
    exploded++;
    if (res.chainSteps.length > 1) chains++;
    if (res.totalFilled !== exp.totalFilled) fail(`case ${i}: totalFilled ${res.totalFilled} != ${exp.totalFilled}`);
    if (res.blastType !== exp.blastType) fail(`case ${i}: blastType`);
    if (j(sortPairs(res.largeBombs)) !== j(sortPairs(exp.largeBombs))) fail(`case ${i}: largeBombs`);
    if (res.chainSteps.length !== exp.steps.length) {
      fail(`case ${i}: wave count ${res.chainSteps.length} != ${exp.steps.length}`);
      continue;
    }
    for (let w = 0; w < exp.steps.length; w++) {
      const a = res.chainSteps[w];
      const b = exp.steps[w];
      if (a.isLargeWave !== b.large) fail(`case ${i} wave ${w}: isLargeWave`);
      if (j(sortPairs(a.bombCells)) !== j(sortPairs(b.bombs))) fail(`case ${i} wave ${w}: bomb cells`);
      if (j(sortPairs(a.blastCells)) !== j(sortPairs(b.cells))) fail(`case ${i} wave ${w}: blast cells`);
    }
  }
  console.log(`  boards=${py.cases.length} exploded=${exploded} multi-wave=${chains}`);
}

// ── 4. full-game traces ─────────────────────────────────────────────────────
console.log('[4/4] game traces');
const canon = (s: any) => ({
  ...s,
  chain: s.chain.map((c: any) => ({
    wave: c.wave, large: c.large,
    bombs: sortPairs(c.bombs), cells: sortPairs(c.cells),
  })),
});

function applyAction(g: Game, act: any) {
  switch (act.a) {
    case 'cycle': g.cycleSelection(act.d); break;
    case 'move': g.moveCursor(act.dr, act.dc); break;
    case 'setCursor': g.setCursor(act.r, act.c); break;
    case 'select': g.selectPiece(act.i); break;
    case 'selectCurrent': g.selectCurrent(); break;
    case 'rotate': g.rotatePiece(); break;
    case 'cancel': g.cancelDrag(); break;
    case 'place': g.placePiece(); break;
    case 'placeUI':
      g.placePiece();
      while (g.state === 'exploding') g.advanceWave();
      break;
    default: throw new Error('unknown action ' + act.a);
  }
}

{
  const runs: Array<[string, string[]]> = [
    ['normal', ['--diff', 'normal', '--seed', '5', '--len', '400']],
    ['easy', ['--diff', 'easy', '--seed', '6', '--len', '400']],
    ['hard', ['--diff', 'hard', '--seed', '7', '--len', '400']],
    ['custom', ['--diff', 'custom', '--seed', '8', '--len', '300', '--custom']],
  ];
  let compared = 0;
  for (const [label, args] of runs) {
    const py = ref('trace', ...args);
    const diff = label as any;
    const g = new Game(diff, label === 'custom'
      ? { selectedPieces: defaultCustomConfig().selectedPieces, bombsPerPiece: 2, bombPieceInterval: 3 }
      : null,
      new DetRng(py.meta.seed));
    const first = snapshot(g);
    if (j(canon(first)) !== j(canon(py.snapshots[0]))) fail(`${label}: initial snapshot`);
    for (let i = 0; i < py.actions.length; i++) {
      applyAction(g, py.actions[i]);
      const got = snapshot(g);
      const exp = py.snapshots[i + 1];
      if (j(canon(got)) !== j(canon(exp))) {
        fail(`${label}: action ${i} (${j(py.actions[i])}) diverged`);
        // bounded context for the first divergence only
        if (failures === 1) {
          console.log('    got ', j(canon(got)).slice(0, 600));
          console.log('    want', j(canon(exp)).slice(0, 600));
        }
        break;
      }
      compared++;
    }
    console.log(`  ${label}: ${py.actions.length} actions, final score ${snapshot(g).score}, turns ${snapshot(g).turns}`);
  }
  // bot-driven runs: placement, scoring, chains, large bombs, game over
  const botRuns: Array<[string, string[]]> = [
    ['normal', ['--diff', 'normal', '--seed', '21', '--turns', '160']],
    ['easy', ['--diff', 'easy', '--seed', '22', '--turns', '160']],
    ['hard', ['--diff', 'hard', '--seed', '23', '--turns', '160']],
    ['custom', ['--diff', 'custom', '--seed', '24', '--turns', '160', '--custom']],
  ];
  for (const [label, args] of botRuns) {
    const py = ref('play', ...args);
    const g = new Game(label as any, label === 'custom'
      ? { selectedPieces: defaultCustomConfig().selectedPieces, bombsPerPiece: 2, bombPieceInterval: 3 }
      : null, new DetRng(py.meta.seed));
    let ok = true;
    for (let i = 0; i < py.actions.length; i++) {
      applyAction(g, py.actions[i]);
      const got = snapshot(g);
      if (j(canon(got)) !== j(canon(py.snapshots[i + 1]))) {
        fail(`${label} bot: action ${i} (${j(py.actions[i])}) diverged`);
        if (failures === 1) {
          const a = j(canon(got));
          const b = j(canon(py.snapshots[i + 1]));
          let k = 0; while (k < a.length && a[k] === b[k]) k++;
          console.log('    got  ...' + a.slice(Math.max(0, k - 80), k + 160));
          console.log('    want ...' + b.slice(Math.max(0, k - 80), k + 160));
        }
        ok = false;
        break;
      }
      compared++;
    }
    const fin = snapshot(g);
    if (!ok) break;
    console.log(`  bot ${label}: ${fin.turns} turns, score ${fin.score}, maxChain ${fin.maxChain}, ` +
      `cleared ${fin.cleared}, state ${fin.state}, bombPieces @${fin.interval}`);
  }
  console.log(`  compared snapshots=${compared}`);
}

if (failures > 0) {
  console.error(`\nPARITY FAILED — ${failures} mismatch(es)`);
  process.exit(1);
}
console.log('\nPARITY OK — 0 mismatches');
