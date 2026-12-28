// The way someone walks in a scene (Habitat H5.1), Studio's side: what a way is like, and 1200 random grounds with walls, half walls, ledges,
// water, stairs, slopes, bridges and people, written to <export>/ways.json. The game's search has to find the same ones
// (custom/tests/world/paths_checks.rb).
import fs from 'fs';
import path from 'path';
import { findWay, Ground, straight, type Direction } from '../../../src/utils/map/paths';
const expect = (label: string, ok: boolean, got?: unknown) => console.log(ok ? 'PASS' : 'FAIL', label, ok || got === undefined ? '' : JSON.stringify(got));

const tag = (x: number, y: number) => ({ systemTag: 384 + x + y * 8 });
/** Tiles by letter, each a list of parts as Tiled's converter writes them. Layers from the ground up */
const TILES: Record<string, any[][]> = {
  '.': [[{ globalId: 1 }, { passage: 0 }]],
  '#': [[{ globalId: 2 }, { passage: 15 }]],
  '|': [[{ globalId: 3 }, { passage: 4 }]], // cannot be left or entered to the right
  '_': [[{ globalId: 4 }, { passage: 1 }]], // … downwards
  o: [[{ globalId: 1 }, { passage: 0 }], [{ priority: 1 }, { globalId: 9 }]], // under a roof
  t: [[{ globalId: 1 }, { passage: 15 }], [{ priority: 2 }, { globalId: 9 }]], // a wall below something high
  v: [[{ globalId: 5 }, tag(0, 3), { passage: 0 }]], // ledge
  '~': [[{ globalId: 6 }, tag(5, 2), { passage: 0 }]], // sea
  l: [[{ globalId: 7 }, tag(1, 4), { passage: 0 }]], // stairs to the left
  r: [[{ globalId: 7 }, tag(4, 4), { passage: 0 }]],
  '\\': [[{ globalId: 8 }, tag(7, 3), { passage: 0 }]], // slopes
  '/': [[{ globalId: 8 }, tag(7, 4), { passage: 0 }]],
  '=': [[{ globalId: 2 }, { passage: 15 }], [{ priority: 3 }, { globalId: 10 }, tag(4, 2)]], // a bridge to the side, over a chasm
  H: [[{ globalId: 1 }, { passage: 0 }], [{ priority: 3 }, { globalId: 10 }, tag(2, 2)]], // … up and down, over land
  '4': [[{ globalId: 1 }, tag(3, 5), { passage: 0 }]], // from here on one is as high as the bridge
  '1': [[{ globalId: 1 }, tag(1, 5), { passage: 0 }]], // on the ground again
};
const letters = Object.keys(TILES);
const tileByTileId = letters.flatMap((letter) => TILES[letter]);
const ids = Object.fromEntries(letters.map((letter, i) => [letter, TILES[letter].map((_, layer) => letters.slice(0, i).reduce((n, other) => n + TILES[other].length, 0) + layer)]));
const metaOf = (rows: string[]) => ({ width: rows[0].length, height: rows.length, tileByTileId, layerData: rows.flatMap((row) => [...row].map((letter) => ids[letter])) });
const way = (rows: string[], from: [number, number, Direction], goals: [number, number][], people: [number, number][] = []) => {
  const tiles = (list: [number, number][]) => list.map(([x, y]) => ({ x, y }));
  return findWay(new Ground(metaOf(rows)), { x: from[0], y: from[1], direction: from[2] }, tiles(goals), tiles(people));
};
const short = (found: ReturnType<typeof way>) => found && found.steps.map(({ direction }) => ({ 2: 'd', 4: 'l', 6: 'r', 8: 'u' })[direction]).join('') + (found.through ? '!' : '');

const open = Array.from({ length: 6 }, () => '........');
expect('across a field: one corner, straight on first', short(way(open, [0, 0, 6], [[5, 3]])) === 'rrrrrddd' && short(way(open, [0, 0, 2], [[5, 3]])) === 'dddrrrrr', [short(way(open, [0, 0, 6], [[5, 3]])), short(way(open, [0, 0, 2], [[5, 3]]))]);
expect('there already; the nearest of several', short(way(open, [2, 2, 2], [[2, 2]])) === '' && short(way(open, [2, 2, 2], [[7, 5], [2, 4]])) === 'dd');
expect('round a wall; no way out of a cell', short(way(['...', '.#.', '...'], [0, 1, 6], [[2, 1]]))?.length === 4 && way(['.#.', '.#.'], [0, 0, 2], [[2, 0]]) === undefined);
expect('round people, through them when there is no other way', short(way(['...', '...'], [0, 0, 6], [[2, 0]], [[1, 0]])) === 'drru' && short(way(['...'], [0, 0, 6], [[2, 0]], [[1, 0]])) === 'rr!');
expect('half walls, ledges and water', way(['.|.'], [0, 0, 6], [[2, 0]]) === undefined && way(['.', 'v', '.'], [0, 0, 2], [[0, 2]]) === undefined && way(['.~.'], [0, 0, 6], [[2, 0]]) === undefined);
expect('stairs to the side lead up', JSON.stringify(way(['l...', '.l..', '..l.', '....'], [3, 3, 4], [[0, 0]])?.steps.map(({ x, y }) => [x, y])) !== undefined);
expect('over a bridge from its height, not from the ground', short(way(['4===4'], [0, 0, 6], [[4, 0]])) === 'rrrr' && way(['1===1'], [0, 0, 6], [[4, 0]]) === undefined, [short(way(['4===4'], [0, 0, 6], [[4, 0]])), short(way(['1===1'], [0, 0, 6], [[4, 0]]))]);

// ---- the same as the game --------------------------------------------------------------------------------------------------------------------------
let seed = 12345;
const random = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const mixes = ['.........##', '.....#|_', '......##ot', '.......v~#', '......lr#', '......\\/#', '....4=H1~', '.......#|_otv~lr\\/=H41'];
const grounds = Array.from({ length: 1200 }, (_, i) => {
  const [width, height] = i % 40 === 0 ? [60, 45] : [6 + random(18), 5 + random(14)];
  const mix = mixes[i % mixes.length];
  const rows = Array.from({ length: height }, () => Array.from({ length: width }, () => mix[random(mix.length)]).join(''));
  const tile = (): [number, number] => [random(width), random(height)];
  const from: [number, number, Direction] = [...tile(), ([2, 4, 6, 8] as const)[random(4)]];
  const goals = Array.from({ length: i % 5 === 0 ? 4 : 1 }, tile);
  const people = Array.from({ length: random(12) }, tile);
  const found = way(rows, from, goals, people);
  const steps = straight(new Ground(metaOf(rows)), { x: from[0], y: from[1] }, from[2], 5).map(({ x, y }) => [x, y]);
  return { steps, meta: { width, height, layerData: metaOf(rows).layerData }, rows, from, goals, people, way: found && found.steps.map(({ x, y, direction }) => [x, y, direction]), through: found?.through ?? false };
});
const found = grounds.filter((ground) => ground.way);
expect('1200 random grounds: many have a way, some through people, some none', found.length > 400 && grounds.length - found.length > 100 && found.some((ground) => ground.through), [found.length, found.filter((ground) => ground.through).length]);
const big = Array.from({ length: 100 }, () => Array.from({ length: 100 }, () => (random(100) < 22 ? '#' : '.')).join('')); big[0] = `.${big[0].slice(1)}`; big[99] = `${big[99].slice(0, 99)}.`;
const ground = new Ground(metaOf(big));
const started = performance.now();
const across = findWay(ground, { x: 0, y: 0, direction: 2 }, [{ x: 99, y: 99 }]);
console.log('INFO', `a way across 100 x 100 tiles: ${(performance.now() - started).toFixed(1)} ms, ${across?.steps.length ?? 'none'} steps`);
if (process.env.VERDIA_EXPORT) {
  fs.mkdirSync(process.env.VERDIA_EXPORT, { recursive: true });
  fs.writeFileSync(path.join(process.env.VERDIA_EXPORT, 'ways.json'), JSON.stringify({ tileByTileId, grounds, big }));
}
