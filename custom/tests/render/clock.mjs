// The clock (Habitat H3.2a): the hours of the day as Studio works them out, exported for the game (custom/tests/world/clock_studio.rb), and the clock a project is
// given when it is opened (src/backendTasks/giveClock.ts), on real files.
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'verdia-clock-'));
const load = async (file) => {
  const outfile = path.join(out, `${path.basename(file, '.ts')}.cjs`);
  await build({ entryPoints: [path.join(root, file)], bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error', alias: { 'electron-log': path.join(out, 'log.cjs') }, tsconfig: path.join(root, 'tsconfig.json') });
  return createRequire(import.meta.url)(outfile);
};
fs.writeFileSync(path.join(out, 'log.cjs'), 'module.exports = { info() {}, error() {} };');
let failed = 0;
const check = (label, ok) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', label); };

const { NEW_CLOCK, clockProblem, hoursOf, middleOf, perHourOfPlay, periodAt, durationText } = await load('src/models/entities/clock.ts');
const { giveClock } = await load('src/backendTasks/giveClock.ts');
const { WORLD_STATE_IDS_VALIDATOR } = await load('src/models/entities/worldState.ts');
const time = (hour) => `${String(hour).padStart(2, '0')}:00`;
const clocks = [NEW_CLOCK, { ...NEW_CLOCK, morning: 5, day: 9, evening: 17, night: 20 }, { ...NEW_CLOCK, night: 24 }, { ...NEW_CLOCK, morning: 0, day: 1, evening: 2, night: 3 }, { ...NEW_CLOCK, morning: 12, day: 11 }];
check('hours that do not follow each other are found', clocks.map((clock) => !!clockProblem(clock)).join() === 'false,false,false,false,true');
check('the middle of a part of the day is in it', clocks.every((clock) => ['morning', 'day', 'evening'].every((period) => periodAt(middleOf(period, hoursOf(clock)), hoursOf(clock)) === period)) && middleOf('night', hoursOf(clocks[2])) === '00:00');
check('what a change per day comes to in play time', perHourOfPlay(10, { dayMinutes: 120 }) === 5 && perHourOfPlay(1, { dayMinutes: 1440 }) === 0 && durationText(150) === '2.5 h' && durationText(24) === '24 min');
if (process.env.VERDIA_EXPORT) fs.writeFileSync(path.join(process.env.VERDIA_EXPORT, 'clock_hours.json'), JSON.stringify(clocks.map((clock) => ({ clock, periods: Array.from({ length: 24 }, (_, hour) => periodAt(time(hour), hoursOf(clock))) }))));

const project = (name, ids) => {
  const folder = path.join(out, name, 'Data', 'Studio');
  fs.mkdirSync(folder, { recursive: true });
  if (ids !== undefined) fs.writeFileSync(path.join(folder, 'worldStateIds.json'), ids);
  fs.writeFileSync(path.join(folder, 'psdk.dat'), 'x');
  return { root: path.join(out, name), ids: () => JSON.parse(fs.readFileSync(path.join(folder, 'worldStateIds.json'), 'utf8')), compiled: () => fs.existsSync(path.join(folder, 'psdk.dat')) };
};
const older = project('older', JSON.stringify({ nextUid: 9, nextSwitch: 210, nextVariable: 105, nextText: 4, daysAway: 3 }));
check('a project without a clock is given one; the rest of the file stays, the game reads it anew', giveClock(older.root) && older.ids().nextUid === 9 && older.ids().daysAway === 3 && older.ids().clock.seen === false && !older.compiled());
const read = WORLD_STATE_IDS_VALIDATOR.parse(older.ids());
check('... which Studio reads as the usual clock', read.clock.dayMinutes === 120 && read.clock.start === '08:00' && read.clock.seen === false && read.nextText === 4);
const before = JSON.stringify(older.ids());
check('... once', !giveClock(older.root) && JSON.stringify(older.ids()) === before);
const fresh = project('fresh');
check('a project without that file', giveClock(fresh.root) && WORLD_STATE_IDS_VALIDATOR.safeParse(fresh.ids()).success);
const broken = project('broken', '{ not json');
check('a broken file is left as it is', !giveClock(broken.root) && broken.compiled());
check('a clock that cannot be read does not cost the counters', WORLD_STATE_IDS_VALIDATOR.parse({ nextUid: 9, nextSwitch: 210, nextVariable: 105, clock: { dayMinutes: 'long' } }).clock.dayMinutes === 120);
check('without a clock there is none', WORLD_STATE_IDS_VALIDATOR.parse({ nextUid: 9, nextSwitch: 210, nextVariable: 105 }).clock === undefined);
fs.rmSync(out, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
