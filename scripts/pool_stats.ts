import {
  EASY_POOL, NORMAL_POOL, NORMAL_BOMBS, getPool, ALL_PIECES, PIECE_GROUPS,
} from '../src/core/pieces.ts';

console.log('ALL_PIECES', Object.keys(ALL_PIECES).length);
console.log('groups', PIECE_GROUPS.length);
for (const [name, pool] of Object.entries({
  easy: EASY_POOL, normal: NORMAL_POOL, normalBombs: NORMAL_BOMBS, hard: getPool('hard'),
})) {
  const uniq = new Set((pool as Array<{ name: string }>).map((p) => p.name));
  console.log(name, 'entries', pool.length, 'unique', uniq.size);
}
