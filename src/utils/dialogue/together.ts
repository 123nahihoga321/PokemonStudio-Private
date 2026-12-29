import type { StudioConversationBlock, StudioPartStart } from '@modelEntities/conversation';

// “At the same time” (Habitat H5.4): when each part begins and is over. The order in which parts are over exists twice, here (`inOrder`) and in the PSDK fork
// (World::Together.each_in_order, 4_Systems_821_World_Together.rb): change both. No React and no map here.

type Block = StudioConversationBlock;
const FPS = 60;
/** Frames, as in World::Together (HOP, BUBBLE, READ) */
const HOP = 20;
const BUBBLE = 34;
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

/** Which parts wait for each other: the same person, the camera, the words */
export const rowOf = (block: Block): string | undefined => {
  if (block.kind === 'line') return 'words';
  if (block.kind === 'camera') return 'camera';
  return 'who' in block && block.kind !== 'bubble' ? block.who || 'this' : undefined;
};
const isBehind = (block: Block) => block.kind === 'walk' && block.to?.kind === 'behind';
/** Only so once it is over: whoever walks is there then, whoever fades is gone. All else counts from its beginning (World::Together::Part#late?) */
export const isLate = (block: Block) => (block.kind === 'walk' ? !isBehind(block) : block.kind === 'person' && block.do === 'disappear');
/** Frames a part takes; undefined: a walk, words */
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
    case 'walk':
      return isBehind(block) ? 0 : undefined;
    case 'line':
      return undefined;
    default:
      return 0;
  }
};

type Span = { start: number; end: number };
/**
 * Takes the parts in the order they begin. One that hangs on another never begins before that one does: until then nobody can say when it is over
 * @param asDue those that count from when they were due, also when they have to wait for their row
 */
const each = (parts: Block[], begin: (start: StudioPartStart, other: Span | undefined) => number, take: (part: Block, start: number, due: number) => number, asDue = (_: Block) => false) => {
  const starts = startsOf(parts);
  const spans = new Map<string, Span>();
  const rows = new Map<string, number>();
  const waiting = [...parts];
  while (waiting.length) {
    let best = -1;
    let from = Infinity;
    let early = Infinity;
    let due = 0;
    waiting.forEach((part, i) => {
      const start = starts.get(part.id) ?? { at: 0 };
      if (start.after && !spans.has(start.after)) return;
      const wanted = begin(start, start.after ? spans.get(start.after) : undefined);
      const at = Math.max(wanted, rows.get(rowOf(part) ?? '') ?? 0);
      const rank = asDue(part) ? wanted : at;
      if (rank < early) [best, from, early, due] = [i, at, rank, wanted];
    });
    const [part] = waiting.splice(best, 1);
    const over = take(part, from, due);
    spans.set(part.id, { start: from, end: over });
    const row = rowOf(part);
    if (row) rows.set(row, over);
  }
};

/**
 * The parts in the order in which they change something, if nobody gets in the way
 * @param length frames of a walk from where everybody is once the parts before it are done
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
    const over = start + (framesOf(part) ?? (part.kind === 'line' ? READ : length(part)));
    open.push({ part, over: isLate(part) ? over : start });
    return over;
  });
  finish(Infinity);
};

export type PartTime = { id: string; start: number; end: number };
/**
 * When each part is seen, in seconds. While words are open and the next ones are due, the clock stands still
 * @param seconds how long a part takes: a walk, words
 */
export const timesOf = (parts: Block[], seconds: (part: Block) => number): Map<string, PartTime> => {
  const times = new Map<string, PartTime>();
  const stops: [number, number][] = [];
  let read = 0;
  /** what the clock shows at a time, and when it shows that */
  const shows = (time: number) => stops.reduce((clock, [from, to]) => clock - Math.max(0, Math.min(time, to) - from), time);
  const when = (clock: number) => stops.reduce((time, [from, to]) => (time > from ? time + to - from : time), clock);
  each(
    parts,
    ({ at }, other) => (!other ? when(Math.max(0, at)) : at < 0 ? Math.max(other.start, other.end + at) : when(shows(other.end) + at)),
    (part, start, due) => {
      const known = framesOf(part);
      // the next words were due before the ones before were read
      if (part.kind === 'line' && due < read) stops.push([due, read]);
      const end = start + (known === undefined ? seconds(part) : known / FPS);
      if (part.kind === 'line') read = end;
      times.set(part.id, { id: part.id, start, end });
      return end;
    },
    ({ kind }) => kind === 'line',
  );
  return times;
};
/** Seconds until everything is over */
export const lengthOf = (times: Map<string, PartTime>) => Math.max(0, ...[...times.values()].map(({ end }) => end));

/** The parts as somebody would tell them: by when they begin, those that hang on another behind it */
export const beginOrder = (parts: Block[]): Block[] => {
  const times = timesOf(parts, () => 1);
  const start = ({ id }: Block) => times.get(id)?.start ?? 0;
  return [...parts].sort((a, b) => start(a) - start(b));
};
