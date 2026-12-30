import log from 'electron-log';
import fs from 'fs';
import path from 'path';

/**
 * A project from before the clock window (Habitat H3.2a) is given the usual clock when it is opened, so that the game does what Studio shows: a day of 2 hours,
 * a new game at 08:00, morning and night without an opening event. `seen: false`: the map view says so until the author has looked at it.
 * psdk.dat goes, or the game would not read it.
 * @returns whether it was given one
 */
export const giveClock = (projectPath: string): boolean => {
  const folder = path.join(projectPath, 'Data', 'Studio');
  const file = path.join(folder, 'worldStateIds.json');
  try {
    const known = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, { encoding: 'utf-8' })) as Record<string, unknown>) : { nextUid: 1, nextSwitch: 201, nextVariable: 101 };
    if (known.clock) return false;
    fs.writeFileSync(file, JSON.stringify({ ...known, clock: { seen: false } }, null, 2));
    fs.rmSync(path.join(folder, 'psdk.dat'), { force: true });
    log.info('give-clock');
    return true;
  } catch (error) {
    log.error('give-clock/failed', error); // opening the project matters more
    return false;
  }
};
