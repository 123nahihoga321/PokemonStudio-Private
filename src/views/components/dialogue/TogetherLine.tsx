import React, { useMemo, useRef, useState } from 'react';
import { announces, type StudioConversationBlock, type StudioPartStart, type StudioTogetherBlock } from '@modelEntities/conversation';
import { nameOf, PAGE } from '@hooks/useSceneEditing';
import { createBlock, findBlock, locate, type ConversationIds } from '@utils/dialogue/blockTree';
import { READING, readable } from '@utils/dialogue/stageTimeline';
import type { MomentNote } from '@utils/dialogue/sceneMoments';
import { isHeardOnce, soundFrames } from '@utils/dialogue/soundLengths';
import { chipOf, personName } from '@utils/dialogue/stepLabels';
import { isBehind, leadsOf, lengthOf, startsOf, timesOf } from '@utils/dialogue/together';
import { useScene } from './sceneContext';
import { SceneLine } from './SceneLine';
import { StepMenu } from './StepMenu';

// The timeline of “at the same time” (Habitat H5.4): a row for each person, the camera, sound, the screen and the words, a bar for each part. Only here a scene has
// a time axis, and only for what is inside of this one step.

type Block = StudioConversationBlock;
/** Room for the names at the left, and the least width of a bar */
const NAMES = 84;
const PADDING = 6;
const LEAST = 24;
const LANE = 24;
/** So close to the end of another bar it hangs on that one */
const NEAR = 7;
/** A walk nobody can tell the length of */
const UNKNOWN = 1;

/** Bars that can be made longer: the time is one of their settings */
export const hasLength = (block: Block): block is Extract<Block, { seconds: number }> =>
  block.kind === 'camera' || block.kind === 'screen' || block.kind === 'picture' || (block.kind === 'person' && block.seconds > 0) || (block.kind === 'pose' && block.do === 'take' && block.motion === 'once');

/** How long each part takes, and when: what is certain of the walks, words as long as they are read */
export const partTimes = (block: StudioTogetherBlock, moments: ReadonlyMap<string, MomentNote>, words: (text: number) => string) => {
  const unknown = new Set<string>();
  const times = timesOf(block.blocks, (part) => {
    if (part.kind === 'line') return Math.max(READING.least, readable(words(part.text)));
    if (part.kind === 'effects') return READING.least; // the box it opens
    const walk = moments.get(part.id)?.walk;
    if (isBehind(part)) return walk?.seconds ?? 0; // until they are behind them: known on the stage
    if (!walk) unknown.add(part.id);
    return walk?.seconds ?? UNKNOWN;
  });
  // whoever walks behind somebody takes as long as that one
  leadsOf(block.blocks).forEach((walks, id) => walks.some((walk) => unknown.has(walk)) && unknown.add(id));
  block.blocks.forEach((part) => part.kind === 'sound' && isHeardOnce(part) && (part.file || part.creature) && soundFrames(part) === undefined && unknown.add(part.id));
  return { times, unknown, seconds: lengthOf(times) };
};
const usePartTimes = (block: StudioTogetherBlock) => {
  const { scene, moments, sounds } = useScene();
  const { words } = scene;
  // the words of a line are looked up when the scene or its texts change: both draw this again
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => partTimes(block, moments, words), [block, moments, words, sounds]);
};
const tenth = (value: number) => Math.round(value * 10) / 10;

type Row = { key: string; name: string; icon: string; lanes: Block[][] };
type Drag = { id: string; what: 'move' | 'end'; from: number; by: number; /** pixels for a second: stays while one drags */ scale: number; hang?: string };

export const TogetherLine = ({ block, width }: { block: StudioTogetherBlock; width: number }) => {
  const { scene, names, problems, menu, openMenu, drop } = useScene();
  const { act, chosen, source, words } = scene;
  const { times, unknown, seconds } = usePartTimes(block);
  const [drag, setDrag] = useState<Drag | undefined>();
  const moved = useRef(false);
  const room = Math.max(120, width - NAMES - 12);
  /** a sound may be heard longer than the step takes */
  const reach = Math.max(seconds, ...[...times.values()].map(({ end }) => end));
  const scale = drag?.scale ?? (room - LEAST) / Math.max(2, reach + 0.2);
  const starts = useMemo(() => startsOf(block.blocks), [block]);
  const chosenPart = block.blocks.find(({ id }) => chosen?.path === undefined && chosen?.ids.includes(id));

  const rows = useMemo(() => {
    const all = new Map<string, Row>();
    const row = (part: Block): Omit<Row, 'lanes'> => {
      if (part.kind === 'line') return { key: 'words', name: 'words', icon: '❝' };
      if (part.kind === 'camera') return { key: 'camera', name: 'camera', icon: '🎥' };
      if (part.kind === 'sound') return { key: 'sound', name: 'sound', icon: '♪' };
      if (part.kind === 'screen' || part.kind === 'picture') return { key: 'screen', name: 'screen', icon: '◼' };
      if (part.kind === 'effects') return { key: 'changes', name: 'changes', icon: '✦' };
      const who = 'who' in part ? part.who || 'this' : part.kind;
      return { key: `who:${who}`, name: 'who' in part ? personName(who, names) : part.kind, icon: '' };
    };
    const order = ['camera', 'sound', 'screen', 'words', 'changes'];
    block.blocks.forEach((part) => {
      const own = row(part);
      const known = all.get(own.key) ?? { ...own, lanes: [] };
      const { start = 0 } = times.get(part.id) ?? {};
      // two things of one row at once are drawn below each other
      const lane = known.lanes.find((others) => others.every((other) => { const { start: from = 0, end = 0 } = times.get(other.id) ?? {}; return Math.max(end, from + LEAST / scale) <= start + 0.001 || start + LEAST / scale <= from; }));
      if (lane) lane.push(part);
      else known.lanes.push([part]);
      all.set(own.key, known);
    });
    return [...all.values()].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }, [block, times, names, scale]);

  /** Those that wait for a part cannot be waited for by it */
  const leansOn = (id: string, other: string): boolean => {
    for (let at: string | undefined = other; at; at = starts.get(at)?.after) if (at === id) return true;
    return false;
  };
  const partAt = (part: Block): { start: number; end: number } => {
    const { start = 0, end = 0 } = times.get(part.id) ?? {};
    if (drag?.id !== part.id) return { start, end };
    if (drag.what === 'end') return { start, end: Math.max(start, end + drag.by / scale) };
    const by = drag.hang ? (times.get(drag.hang)?.end ?? 0) - start : Math.max(-start, drag.by / scale);
    return { start: start + by, end: end + by };
  };
  const setStart = (id: string, start: StudioPartStart) => act.update(id, (part) => ({ ...part, start }) as Block);
  const grab = (event: React.PointerEvent, part: Block, what: Drag['what']) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    moved.current = false;
    const first: Drag = { id: part.id, what, from: event.clientX, by: 0, scale };
    const at = times.get(part.id) ?? { start: 0, end: 0 };
    let last = first;
    const move = (e: PointerEvent) => {
      const by = e.clientX - first.from;
      if (!moved.current && Math.abs(by) < 4) return;
      moved.current = true;
      const x = at.start * scale + by;
      const near = what === 'move' ? block.blocks.filter(({ id }) => id !== part.id && !leansOn(part.id, id)).map(({ id }) => ({ id, far: Math.abs((times.get(id)?.end ?? 0) * scale - x) })).sort((a, b) => a.far - b.far)[0] : undefined;
      last = { ...first, by, hang: near && near.far <= NEAR ? near.id : undefined };
      setDrag(last);
    };
    const end = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDrag(undefined);
      if (!moved.current || e.type === 'pointercancel') return;
      const by = tenth(last.by / scale);
      if (what === 'end') return void (hasLength(part) && act.update(part.id, (now) => ({ ...now, seconds: Math.max(0.1, tenth(part.seconds + by)) }) as Block));
      if (last.hang) return setStart(part.id, { at: 0, after: last.hang });
      const start = starts.get(part.id) ?? { at: 0 };
      // from where it is seen: it may have waited for something else of its row
      if (!start.after) return setStart(part.id, { at: Math.max(0, tenth(at.start + by)) });
      return setStart(part.id, { ...start, at: tenth(at.start - (times.get(start.after)?.end ?? 0) + by) });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const step = reach > 24 ? 5 : reach > 10 ? 2 : 1;
  const marks = Array.from({ length: Math.floor((room - 8) / scale / step) + 1 }, (_, i) => i * step);
  const shownMenu = menu?.list?.block === block.id;
  const hung = drag?.hang ? times.get(drag.hang)?.end : undefined;
  return (
    <div className={`together${drop && 'onto' in drop && drop.onto === block.id ? ' drop-onto' : ''}`} data-together={block.id} role="group" aria-label="At the same time">
      <div className="axis" style={{ marginLeft: NAMES }}>
        {marks.map((mark) => (
          <span key={mark} style={{ left: mark * scale }}>
            {mark}
          </span>
        ))}
      </div>
      {rows.map(({ key, name, icon, lanes }) => (
        <div key={key} className="together-row" style={{ height: lanes.length * LANE + 2 }}>
          <span className="who" title={name} style={{ width: NAMES }}>
            {icon} {name}
          </span>
          {lanes.map((lane, n) =>
            lane.map((part) => {
              const { start, end } = partAt(part);
              const { icon: own, text } = chipOf({ ids: [part.id], block: part }, names);
              const label = part.kind === 'line' ? words(part.text) || '…' : text.replace(`${name} `, '');
              const wrong = problems.get(part.id)?.join('\n');
              const { at = 0, after } = starts.get(part.id) ?? {};
              const other = after && findBlock(block.blocks, after);
              const heard = times.get(part.id)?.rings && end - start > 0.05;
              const when = other ? `${at ? `${Math.abs(at)} s ${at < 0 ? 'before' : 'after'}` : 'when'} “${chipOf({ ids: [other.id], block: other }, names).text}” is over` : at ? `after ${at} s` : 'at once';
              return (
                <button
                  key={part.id}
                  type="button"
                  tabIndex={-1}
                  data-part={part.id}
                  aria-pressed={chosenPart?.id === part.id}
                  className={`part${chosenPart?.id === part.id ? ' picked' : ''}${wrong ? ' wrong' : ''}${unknown.has(part.id) ? ' unknown' : ''}${after ? ' hangs' : ''}${drag?.id === part.id ? ' dragged' : ''}`}
                  style={{ left: NAMES + start * scale, width: Math.max(LEAST, (end - start) * scale), top: n * LANE + 1 }}
                  title={`${text}: ${when}${end - start > 0.05 ? `, ${unknown.has(part.id) ? 'nobody can say how long' : `${tenth(end - start)} s`}` : ''}${heard ? '. The scene does not wait for its end' : ''}${announces(part) ? '. Its box waits its turn among the words' : ''}${wrong ? `\n⚠ ${wrong}` : ''}`}
                  onPointerDown={(e) => grab(e, part, 'move')}
                  onClick={() => {
                    if (moved.current) return;
                    act.choose({ ids: [part.id], anchor: part.id, open: true });
                    if (part.kind !== 'line') act.focus(PAGE);
                  }}
                >
                  <span className="icon">{own}</span> {label}
                  {hasLength(part) && <span className="grip" data-grip={part.id} title="Longer or shorter" onPointerDown={(e) => grab(e, part, 'end')} />}
                </button>
              );
            }),
          )}
        </div>
      ))}
      {hung !== undefined && <div className="hang" style={{ left: PADDING + NAMES + hung * scale }} />}
      <div className="together-foot">
        <button type="button" tabIndex={-1} title="One more thing at the same time" onClick={() => openMenu({ list: { block: block.id, path: 0 }, after: chosenPart?.id ?? null })}>
          ＋ {chosenPart ? 'After the chosen one' : 'Add'}
        </button>
        <span className="muted" aria-label="How long it takes">
          {block.blocks.length ? `about ${tenth(seconds)} s` : 'Drop steps here, or add some'}
        </span>
      </div>
      {shownMenu && (
        <StepMenu
          parts
          onPick={(entry) => {
            const place = menu;
            openMenu(undefined);
            // whoever spoke last says it, in here or before it
            const around = locate(source.conversation.blocks, block.id);
            const last = [...(around?.items.slice(0, around.index) ?? []), ...block.blocks].reverse().find((one) => one.kind === 'line');
            const spoken = (ids: ConversationIds) => [{ ...createBlock('line', ids, source.conversation.character), ...(last?.kind === 'line' && { speaker: last.speaker }) } as Block];
            act.insert(place, entry.special === 'line' ? { make: spoken } : entry);
          }}
          onClose={() => openMenu(undefined)}
        />
      )}
      {chosenPart?.kind === 'line' && (
        <SceneLine
          id={chosenPart.id}
          words={words(chosenPart.text)}
          speaker={nameOf(chosenPart.speaker, source)}
          tone={chosenPart.speaker.type}
          same={false}
          notes=""
          problem={problems.get(chosenPart.id)?.join('\n') ?? ''}
          empty={false}
          picked
          gear={false}
          drop=""
          act={act}
        />
      )}
    </div>
  );
};

/** When a part begins; and what can be done with it */
export const PartStart = ({ part, block }: { part: Block; block: StudioTogetherBlock }) => {
  const { scene, names } = useScene();
  const { act, source } = scene;
  const starts = startsOf(block.blocks);
  const { at, after } = starts.get(part.id) ?? { at: 0 };
  const set = (start: StudioPartStart) => act.update(part.id, (now) => ({ ...now, start }) as Block);
  const waitsFor = (id: string) => {
    for (let other = starts.get(id)?.after; other; other = starts.get(other)?.after) if (other === part.id) return true;
    return false;
  };
  const [typed, setTyped] = useState<string | undefined>();
  const store = () => {
    const seconds = Number((typed ?? '').replace(',', '.'));
    if (typed !== undefined && typed.trim() && Number.isFinite(seconds)) set({ at: Math.min(600, Math.max(after ? -60 : 0, Math.round(seconds * 100) / 100)), ...(after && { after }) });
    setTyped(undefined);
  };
  return (
    <div className="form part-start" aria-label="When it begins" role="group">
      <span className="muted">begins</span>
      <input aria-label="Seconds" title={after ? 'Below 0: before that one is over' : undefined} style={{ width: 46 }} value={typed ?? String(at)} onChange={(e) => setTyped(e.target.value)} onBlur={store} onKeyDown={(e) => e.key === 'Enter' && store()} />
      <span className="muted">s</span>
      <select aria-label="After what" value={after ?? ''} onChange={(e) => set(e.target.value ? { at: 0, after: e.target.value } : { at: 0 })}>
        <option value="">after the step begins</option>
        {block.blocks
          .filter(({ id }) => id !== part.id && !waitsFor(id))
          .map((other) => (
            <option key={other.id} value={other.id}>
              after “{other.kind === 'line' ? source.text(other.text) || '…' : chipOf({ ids: [other.id], block: other }, names).text}” is over
            </option>
          ))}
      </select>
      <button type="button" title="Behind “at the same time”, as a step of its own" onClick={() => act.takeOut(part.id)}>
        Take out
      </button>
    </div>
  );
};

/** The settings of “at the same time” itself */
export const TogetherForm = ({ block }: { block: StudioTogetherBlock }) => {
  const { scene } = useScene();
  const { seconds } = usePartTimes(block);
  return (
    <>
      <div className="muted">
        {block.blocks.length} {block.blocks.length === 1 ? 'thing' : 'things'}, about {tenth(seconds)} s. Drag a bar to when it should begin; let go at the end of another one it begins when that is over, also if that gets longer. Words stay until they are read: the next ones wait.
      </div>
      <div className="form">
        <button type="button" disabled={!block.blocks.length} title="One after the other again" onClick={() => scene.act.split(block.id)}>
          Take apart
        </button>
      </div>
    </>
  );
};
