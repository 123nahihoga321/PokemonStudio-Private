import type { StudioConversationBlock } from '@modelEntities/conversation';
import type { Tile } from '@utils/map/mapEdits';
import { everyoneAt, lookedAt, PLAYER, secondsOfWay, type StageCamera, type StageMoment, type StagePerson, type StagePlay, type StageSnap, type StageWay } from './stageMoments';

// A scene played on the stage (Habitat H5.3): when each step begins, and what is to be seen at any time in between. Ways and the camera take as long as in the
// game; words stay for as long as it takes to read them. It is a drawing: nothing of the game's state is changed or read here.

export type FilmEntry = { id: string; at: number; until: number; moment: StageMoment };
export type FilmFrame = {
  /** the step that is shown; undefined: before the first */
  entry: FilmEntry | undefined;
  snap: StageSnap;
  /** where everyone is, between two tiles while they walk; `part`: which part of the row of their picture */
  people: (StagePerson & { part?: number })[];
  camera: Tile;
};
export type Film = { entries: FilmEntry[]; seconds: number; at: (time: number) => FilmFrame };

const READING = { least: 1.4, first: 0.8, letters: 16 };
const readable = (words: string) => Math.max(READING.least, READING.first + words.length / READING.letters);

/** Seconds a step is seen for, without the walks that go on meanwhile */
const lasts = (moment: StageMoment, words: (block: StudioConversationBlock) => string): number => {
  const { block, ways, problem } = moment;
  switch (block.kind) {
    case 'line':
    case 'choice':
      return readable(words(block));
    case 'walk':
      return ways[0] ? secondsOfWay(ways[0]) : 0;
    case 'camera':
      return problem ? 0 : block.seconds;
    case 'wait':
    case 'picture':
    case 'screen':
      return block.seconds;
    case 'person':
      return Math.max(0.2, block.seconds);
    case 'hop':
      return block.times * 0.35;
    case 'bubble':
      return 1;
    case 'turn':
      return 0.25;
    case 'elsewhere':
      return problem ? 0 : Math.max(0.7, block.seconds * 2);
    case 'pose':
      return block.do === 'take' && block.motion === 'once' ? block.seconds : 0.25;
    // what the game does and the stage only tells
    case 'effects':
    case 'go_to':
      return 0.7;
    case 'battle':
    case 'scene':
      return 1.2;
    default:
      return 0;
  }
};
const waits = (block: StudioConversationBlock) => !('wait' in block) || block.wait;
const mix = (from: number, to: number, part: number) => from + (to - from) * part;

export const stageTimeline = (play: StagePlay, words: (block: StudioConversationBlock) => string): Film => {
  const entries: FilmEntry[] = [];
  const cameras: { at: number; until: number; from: Tile; to: StageCamera; soft: boolean }[] = [];
  const busy = new Map<string, number>();
  let clock = 0;

  /** Where somebody is on a way that is not over yet */
  const onWay = (person: StagePerson, way: StageWay, part: number): StagePerson & { part?: number } => {
    const done = part * way.steps.length;
    const i = Math.min(way.steps.length - 1, Math.floor(done));
    const to = way.steps[i];
    const from = way.steps[i - 1] ?? way.from;
    const rest = done - i;
    return { ...person, here: true, x: mix(from.x, to.x, rest), y: mix(from.y, to.y, rest), direction: to.direction, pose: undefined, part: Math.floor(done * 2) % 4 };
  };
  const at = (time: number): FilmFrame => {
    let entry: FilmEntry | undefined;
    const walking = new Map<string, StagePerson & { part?: number }>();
    for (const one of entries) {
      if (one.at > time) break;
      entry = one;
      one.moment.ways.forEach((way) => {
        const seconds = one.moment.ways[0] ? secondsOfWay(one.moment.ways[0]) || secondsOfWay(way) : 0;
        const person = one.moment.after.people.get(way.who);
        if (person && way.steps.length && time < one.at + seconds) walking.set(way.who, onWay(person, way, (time - one.at) / seconds));
        else walking.delete(way.who);
      });
      // somewhere else, everyone is somebody else
      if (one.moment.before.map !== one.moment.after.map) walking.clear();
    }
    const snap = entry?.moment.after ?? play.start;
    const people = everyoneAt(snap).map((one) => walking.get(one.key) ?? one);
    walking.forEach((one) => !people.includes(one) && people.push(one));
    const position = (key: string) => people.find((one) => one.key === key) ?? lookedAt(snap);
    let camera: Tile = position(PLAYER);
    const move = cameras.filter((one) => one.at <= time).pop();
    if (move) {
      const to = 'who' in move.to ? position(move.to.who) : move.to;
      let part = move.until > move.at ? Math.min(1, (time - move.at) / (move.until - move.at)) : 1;
      if (move.soft) part = part * part * (3 - 2 * part);
      camera = { x: mix(move.from.x, to.x, part), y: mix(move.from.y, to.y, part) };
    }
    return { entry, snap, people, camera: { x: camera.x, y: camera.y } };
  };

  play.order.forEach((id) => {
    const moment = play.moments.get(id);
    if (!moment) return;
    const { block, who, ways } = moment;
    const everyone = Math.max(clock, ...busy.values());
    let start = clock;
    if (block.kind === 'go_to' || block.kind === 'elsewhere' || block.kind === 'battle' || block.kind === 'end') start = everyone;
    else if (block.kind === 'camera') start = Math.max(clock, busy.get('camera') ?? 0);
    else if (who) start = Math.max(clock, busy.get(who) ?? 0);
    const seconds = lasts(moment, words);
    if (block.kind === 'camera' && !moment.problem && (block.do === 'back' || block.to)) cameras.push({ at: start, until: start + seconds, from: at(start).camera, to: moment.after.camera, soft: block.soft });
    if (block.kind === 'go_to' || (block.kind === 'elsewhere' && !moment.problem)) cameras.push({ at: start, until: start, from: { x: 0, y: 0 }, to: moment.after.camera, soft: false });
    entries.push({ id, at: start, until: start + seconds, moment });
    ways.forEach((way) => busy.set(way.who, start + seconds));
    if (block.kind === 'camera') busy.set('camera', start + seconds);
    clock = waits(block) ? start + seconds : start;
  });
  return { entries, seconds: Math.max(clock, ...busy.values()) + 0.3, at };
};
