import { announces, type StudioConversationBlock, type StudioPartStart } from '@modelEntities/conversation';
import { isHeardOnce, soundFrames } from './soundLengths';

// “At the same time” (Habitat H5.4): when each part begins and is over. The order in which parts are over exists twice, here (`inOrder`) and in the PSDK fork
// (World::Together.each_in_order, 4_Systems_821_World_Together.rb): change both. No React and no map here.

type Block = StudioConversationBlock;
const FPS = 60;
/** Frames, as in the game (World::Stage::Hop::FRAMES, World::Together::BUBBLE and READ) */
export const HOP = 14;
const BUBBLE = 34;
/** “The party gathers” with six of them, whoever they are (World::Own::FRAMES, P2) */
export const GATHER = { fade: 12, gap: 8 };
const GATHERING = GATHER.gap * 5 + GATHER.fade;
const READ = 120;
const frames = (seconds: number) => Math.round(seconds * FPS);

/** Who hangs on nobody, or in a circle, begins with the step */
export const startsOf = (parts: Block[]): Map<string, StudioPartStart> => {
  const starts = new Map(parts.map(({ id, start }): [string, StudioPartStart] => [id, { at: start?.at ?? 0, ...(start?.after && { after: start.after }) }]));
  parts.forEach(({ id }) => {
    const seen = new Set([id]);
    for (let other = starts.get(id); other?.after; ) {
      const { after } = other;
      const next = starts.get(after);
      if (!next || seen.has(after)) {
        starts.set(id, { at: starts.get(id)?.at ?? 0 });
        return;
      }
      seen.add(after);
      other = next;
    }
  });
  return starts;
};

/** What opens a box that has to be read */
export const isWords = (block: Block) => block.kind === 'line' || announces(block);
/** Which parts wait for each other: the same person, the camera, the words */
export const rowOf = (block: Block): string | undefined => {
  if (isWords(block)) return 'words';
  if (block.kind === 'camera') return 'camera';
  return 'who' in block && block.kind !== 'bubble' ? block.who || 'this' : undefined;
};
export const isBehind = (block: Block) => block.kind === 'walk' && block.to?.kind === 'behind';
/** Only so once it is over: whoever walks is there then, whoever fades is gone. All else counts from its beginning (World::Together::Part#late?) */
export const isLate = (block: Block) => (block.kind === 'walk' ? !isBehind(block) : block.kind === 'person' && block.do === 'disappear');
/** Frames a part takes; undefined: a walk, words. Whoever walks behind another: until they are behind them, the walk they go along with comes on top (`each`) */
const framesOf = (block: Block): number | undefined => {
  switch (block.kind) {
    case 'camera':
    case 'person':
    case 'picture':
    case 'screen':
      return frames(block.seconds);
    case 'pose':
      return block.do === 'take' && block.motion === 'once' ? Math.max(4, frames(block.seconds)) : 0;
    case 'hop':
      return block.times * HOP;
    case 'bubble':
      return BUBBLE;
    case 'gather':
      return GATHERING;
    case 'walk':
    case 'line':
      return undefined;
    case 'effects':
      return announces(block) ? undefined : 0;
    case 'sound':
      return soundFrames(block) ?? 0;
    default:
      return 0;
  }
};

type Span = { start: number; end: number };
/**
 * Which walks somebody goes along with who walks behind another: those of that one, of whom that one is behind, and so on. Not one that waits for them itself
 * (World::Together.leads)
 */
export const leadsOf = (parts: Block[], starts = startsOf(parts)): Map<string, string[]> => {
  const leads = new Map<string, string[]>();
  const walksOf = (who: string, seen: string[]): string[] =>
    seen.includes(who) ? [] : parts.flatMap((part) => (part.kind !== 'walk' || (part.who || 'this') !== who ? [] : part.to?.kind === 'behind' ? walksOf(part.to.who || 'this', [...seen, who]) : [part.id]));
  const waitsFor = (id: string, other: string): boolean => id === other || [starts.get(id)?.after, ...(leads.get(id) ?? [])].some((next) => next !== undefined && waitsFor(next, other));
  parts.forEach((part) => {
    if (part.kind !== 'walk' || part.to?.kind !== 'behind') return;
    const walks: string[] = [];
    leads.set(part.id, walks);
    new Set(walksOf(part.to.who || 'this', [part.who || 'this'])).forEach((walk) => !waitsFor(walk, part.id) && walks.push(walk));
  });
  return leads;
};

/**
 * Takes the parts in the order they begin (World::Together::Order). One that hangs on another never begins before that one does: until then nobody can say when it is over
 * @param asDue those that count from when they were due, also when they have to wait for their row
 */
const each = (parts: Block[], begin: (start: StudioPartStart, other: Span | undefined) => number, take: (part: Block, start: number, due: number) => number, asDue = (_: Block) => false) => {
  const starts = startsOf(parts);
  const leads = leadsOf(parts, starts);
  const spans = new Map<string, Span>();
  const rows = new Map<string, number>();
  /** who walks behind another, and the part that says so */
  const behind = new Map<string, string>();
  const waiting = [...parts];
  const walksOf = (id: string | undefined) => (leads.get(id ?? '') ?? []).flatMap((walk) => spans.get(walk) ?? []).sort((a, b) => a.start - b.start);
  /** From when to when a part takes; of somebody who walks behind another: the first walk they go along with. undefined: nobody can say yet */
  const spanOf = (id: string): Span | undefined => {
    const own = spans.get(id);
    const walks = leads.get(id);
    if (!own || !walks?.length) return own;
    const first = walksOf(id).find(({ start, end }) => end > start && end > own.start);
    if (first) return { start: Math.max(own.start, first.start), end: Math.max(own.end, first.end) };
    return walks.every((walk) => spans.has(walk)) ? own : undefined;
  };
  while (waiting.length) {
    let best = -1;
    let from = Infinity;
    let early = Infinity;
    let due = 0;
    waiting.forEach((part, i) => {
      const start = starts.get(part.id) ?? { at: 0 };
      const other = start.after ? spanOf(start.after) : undefined;
      if (start.after && !other) return;
      const wanted = begin(start, other);
      const row = rowOf(part) ?? '';
      let at = Math.max(wanted, rows.get(row) ?? 0);
      // on their way behind somebody
      walksOf(behind.get(row)).forEach((walk) => at >= walk.start && at < walk.end && (at = walk.end));
      const rank = asDue(part) ? wanted : at;
      if (rank < early) [best, from, early, due] = [i, at, rank, wanted];
    });
    const [part] = best < 0 ? waiting.splice(0, 1) : waiting.splice(best, 1);
    if (best < 0) from = 0;
    const over = take(part, from, due);
    spans.set(part.id, { start: from, end: over });
    const row = rowOf(part);
    if (!row) continue;
    rows.set(row, isBehind(part) ? from : over);
    if (part.kind !== 'walk' && part.kind !== 'person' && part.kind !== 'hop') continue;
    // no longer behind anybody, also when that one has not walked yet
    const before = behind.get(row);
    behind.delete(row);
    if (before && !spanOf(before)) {
      leads.set(before, []);
      spans.set(before, { start: spans.get(before)?.start ?? 0, end: from });
    }
    if (isBehind(part)) behind.set(row, part.id);
  }
  return spanOf;
};

/**
 * The parts in the order in which they change something, if nobody gets in the way
 * @param length frames of a walk from where everybody is once the parts before it are done; behind somebody: until they are there
 */
export const inOrder = (parts: Block[], length: (walk: Block) => number, done: (part: Block) => void) => {
  let open: { part: Block; over: number }[] = [];
  const finish = (until: number) => {
    const over = open.filter((one) => one.over <= until).sort((a, b) => a.over - b.over);
    open = open.filter((one) => one.over > until);
    over.forEach(({ part }) => done(part));
  };
  each(parts, ({ at }, other) => Math.max(other?.start ?? 0, (other?.end ?? 0) + frames(at)), (part, start) => {
    finish(start);
    const over = start + (framesOf(part) ?? (isWords(part) ? READ : length(part)));
    open.push({ part, over: isLate(part) ? over : start });
    return over;
  });
  finish(Infinity);
};

export type PartTime = { id: string; start: number; end: number; /** only heard from then on: the scene does not wait for it */ rings?: boolean };
/**
 * When each part is seen, in seconds. While words are open and the next ones are due, the clock stands still
 * @param seconds how long a part takes: a walk (behind somebody: until they are there), words
 */
export const timesOf = (parts: Block[], seconds: (part: Block) => number): Map<string, PartTime> => {
  const times = new Map<string, PartTime>();
  const stops: [number, number][] = [];
  let read = 0;
  /** what the clock shows at a time, and when it shows that */
  const shows = (time: number) => stops.reduce((clock, [from, to]) => clock - Math.max(0, Math.min(time, to) - from), time);
  const when = (clock: number) => stops.reduce((time, [from, to]) => (time > from ? time + to - from : time), clock);
  const spanOf = each(
    parts,
    ({ at }, other) => (!other ? when(Math.max(0, at)) : at < 0 ? Math.max(other.start, other.end + at) : when(shows(other.end) + at)),
    (part, start, due) => {
      const known = framesOf(part);
      // the next words were due before the ones before were read
      if (isWords(part) && due < read) stops.push([due, read]);
      const end = start + (known === undefined ? seconds(part) : known / FPS);
      if (isWords(part)) read = end;
      times.set(part.id, { id: part.id, start, end, ...(isHeardOnce(part) && { rings: true }) });
      return end;
    },
    isWords,
  );
  parts.filter(isBehind).forEach(({ id }) => {
    const time = times.get(id);
    const end = spanOf(id)?.end;
    if (time && end !== undefined) times.set(id, { ...time, end });
  });
  return times;
};
/** Seconds until everything is over that the scene waits for */
export const lengthOf = (times: Map<string, PartTime>) => Math.max(0, ...[...times.values()].map(({ start, end, rings }) => (rings ? start : end)));

/** The parts as somebody would tell them: by when they begin, those that hang on another behind it */
export const beginOrder = (parts: Block[]): Block[] => {
  const times = timesOf(parts, () => 1);
  const start = ({ id }: Block) => times.get(id)?.start ?? 0;
  return [...parts].sort((a, b) => start(a) - start(b));
};
