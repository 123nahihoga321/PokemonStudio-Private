import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getUntrackedObject } from 'react-tracked';
import type { ScenePlay } from '@hooks/useScenePlay';
import { DRAFT, headingField, PAGE, useSceneEditing, type Chosen, type SceneActions, type SceneSource } from '@hooks/useSceneEditing';
import { findBlock, joinSteps, listAt, locate, type CopiedPart, type ListRef, type Place } from '@utils/dialogue/blockTree';
import { useSoundLengths } from '@hooks/useSoundLengths';
import { useGlobalState } from '@src/GlobalStateProvider';
import { sceneMoments, type MomentNote } from '@utils/dialogue/sceneMoments';
import { REST_PLACE } from '@utils/dialogue/scenePlay';
import { wholeSteps } from '@utils/dialogue/sceneRows';
import { personName } from '@utils/dialogue/stepLabels';
import { SceneProvider, useScene, type DropMark, type SceneView } from './sceneContext';
import { usePlaceName } from './SceneBlocks';
import { ScenePageStyle } from './ScenePageStyle';
import { StepList } from './StepList';
import { StepSettings } from './StepSettings';
import { partTimes } from './TogetherLine';
import { ExtraList } from './WhoField';

type Props = {
  source: SceneSource;
  /** written inside a line card: no toolbar, settings below the step */
  inline?: boolean;
  /** a step to show, asked for by another page or the list of problems */
  request?: { step: string };
  /** for buttons around the page: undo, copy */
  actions?: React.RefObject<SceneActions | undefined>;
  /** the button around the page that plays the scene: steps can be the start too */
  play?: ScenePlay;
  /** on the stage: which steps are chosen, so the map can show that moment (H5.3) */
  onChosen?: (chosen: Chosen | undefined) => void;
  /** … and how long the walks are at that moment, with everybody where they are */
  walks?: ReadonlyMap<string, MomentNote['walk']>;
};

/** The time of a copied bar on the clipboard, beside its text */
const PART = 'text/x-scene-part';
const SIDE = 272;
/** Below this there is no room for settings beside the words */
const SIDE_FROM = 680;

/** The one page a scene is written on (H4.5): World › Scenes, and small inside a line card */
export const ScenePage = ({ source, inline, request, actions, play, onChosen, walks }: Props) => {
  const scene = useSceneEditing(source);
  const { act, wish, shown, draftId, chosen, unread } = scene;
  if (actions) actions.current = act;
  const page = useRef<HTMLDivElement>(null);
  const dragged = useRef<string[]>([]);
  const [width, setWidth] = useState(inline ? 300 : 900);
  const [menu, openMenu] = useState<Place | undefined>();
  const [drop, setDrop] = useState<DropMark | undefined>();
  const side = !inline && width >= SIDE_FROM;
  const place = usePlaceName(source.data, true);
  const [state] = useGlobalState();
  // the project itself: a proxy would note every placement of every map (see useSceneSource)
  const projectData = getUntrackedObject(state.projectData) ?? state.projectData;
  const { cast } = source.conversation;
  const spots = useMemo(
    () =>
      Object.values(projectData.eventPlacements ?? {}).flatMap((file) =>
        file.spots.map(({ key, name, x, y, direction }) => ({ name: `${name || key} (${source.data.mapName(file.mapId)})`, at: { map: file.mapId, x, y, direction, door: 0, spot: key } })),
      ),
    [projectData.eventPlacements, source.data],
  );
  // played by a bed or a fire, “this person” is that (P2)
  const self = play?.people.length && play.people.every(({ name }) => name === REST_PLACE) ? REST_PLACE : undefined;
  const names = useMemo(() => ({ data: source.data, place, extras: cast, spots, self }), [source.data, place, cast, spots, self]);
  const sounds = useSoundLengths(source.conversation.blocks, projectData.pokemon);
  const always = useMemo(() => sceneMoments(source.conversation, projectData, (who) => personName(who, names)), [source.conversation, projectData, names]);
  const moments = useMemo(() => {
    const all = new Map(always);
    walks?.forEach((walk, id) => all.set(id, { ...all.get(id), walk }));
    return all;
  }, [always, walks]);
  const problems = useMemo(() => {
    const map = new Map<string, string[]>();
    source.problems.forEach(({ blockId, text }) => blockId && map.set(blockId, [...(map.get(blockId) ?? []), text]));
    return map;
  }, [source.problems]);

  useLayoutEffect(() => {
    const node = page.current;
    if (!node) return undefined;
    const measure = () => node.clientWidth && setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const tell = useRef(onChosen);
  tell.current = onChosen;
  useEffect(() => tell.current?.(chosen), [chosen]);

  // gives the cursor to what asked for it, as soon as it is on the page
  const tries = useRef(0);
  useLayoutEffect(() => {
    const wanted = wish.current;
    const node = page.current;
    if (!wanted || !node) return;
    const done = () => {
      wish.current = undefined;
      tries.current = 0;
    };
    if (wanted.field === '') {
      // after an undo: the field may be gone
      if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });
      return done();
    }
    if (wanted.field === PAGE) {
      node.focus({ preventScroll: true });
      const step = chosen && node.querySelector(`[data-step="${chosen.ids[0]}"]`);
      step?.scrollIntoView?.({ block: 'nearest' });
      return done();
    }
    const field = wanted.field === DRAFT ? draftId : wanted.field === headingField(DRAFT) ? draftId && headingField(draftId) : wanted.field;
    const element = field && node.querySelector<HTMLTextAreaElement | HTMLInputElement>(`[data-words="${field}"]`);
    if (!element) {
      // folded, or in another tab
      if (field && tries.current === 1) act.reveal(field.replace(/[>#].*$/, ''));
      if (++tries.current > 5) done();
      return;
    }
    element.focus();
    const { caret = 'end' } = wanted;
    if (caret === 'all') element.select();
    else {
      const at = caret === 'start' ? 0 : caret === 'end' ? element.value.length : caret;
      element.setSelectionRange(at, at);
    }
    done();
  });

  // a new scene is ready to be written
  useEffect(() => {
    const [first] = source.conversation.blocks;
    if (source.conversation.blocks.length === 1 && first.kind === 'line' && !source.text(first.text) && !request) page.current?.querySelector<HTMLElement>('textarea[data-words]')?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!request || !findBlock(source.conversation.blocks, request.step)) return;
    act.reveal(request.step);
    act.choose({ ids: wholeSteps(source.conversation.blocks, [request.step]), anchor: request.step, open: true });
    act.focus(PAGE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  /** Where something added with the keyboard goes: behind the chosen steps, else at the end */
  const placeNow = (): Place => {
    const at = chosen && locate(source.conversation.blocks, chosen.ids[chosen.ids.length - 1]);
    return at ? { list: at.list, after: at.items[at.index].id } : { list: null, after: source.conversation.blocks[source.conversation.blocks.length - 1]?.id ?? null };
  };
  /** The steps themselves have the keyboard, not the words of one */
  const keyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const { key } = e;
    const inWords = e.target instanceof HTMLElement && e.target.hasAttribute('data-words');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (key.toLowerCase() === 'z' || key.toLowerCase() === 'y') && (inWords || e.target === page.current)) {
      e.preventDefault();
      e.stopPropagation(); // the page around has the same keys
      return key.toLowerCase() === 'y' || e.shiftKey ? act.redo() : act.undo();
    }
    if (e.target !== page.current || e.ctrlKey || e.metaKey) return undefined;
    const take = (run: () => void) => {
      e.preventDefault();
      e.stopPropagation();
      run();
    };
    if (key === 'Delete' || key === 'Backspace') return take(act.removeChosen);
    if (key === 'Escape') return take(() => act.choose(undefined));
    if (key === '/' || key === '+') return take(() => openMenu(placeNow()));
    if (key === 'Enter')
      return take(() => {
        const block = chosen && findBlock(shown, chosen.ids[0]);
        if (block?.kind === 'line') act.focus(block.id);
        else if (block?.kind === 'choice') act.focus(`${block.id}>${chosen?.path ?? 0}`);
        else return act.writeAt(placeNow());
        return act.choose(chosen && { ...chosen });
      });
    // words: a new line begins, and the browser writes this first letter into it
    if (key.length === 1 && key !== ' ' && !e.altKey) return act.writeAt(placeNow());
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return undefined;
    const by = key === 'ArrowUp' ? -1 : 1;
    if (e.altKey) return take(() => act.move(by));
    return take(() => {
      const steps = [...(page.current?.querySelectorAll<HTMLElement>('[data-step], [data-question]') ?? [])].map(({ dataset }) => dataset.step ?? dataset.question ?? '');
      const edge = chosen ? (e.shiftKey ? (chosen.ids[0] === chosen.anchor ? chosen.ids[chosen.ids.length - 1] : chosen.ids[0]) : chosen.ids[by > 0 ? chosen.ids.length - 1 : 0]) : undefined;
      const own = edge && wholeSteps(source.conversation.blocks, [edge])[0];
      const next = steps[own ? steps.indexOf(own) + by : by > 0 ? 0 : steps.length - 1];
      if (!next) return;
      if (e.shiftKey) act.extend(next);
      else {
        act.choose({ ids: wholeSteps(source.conversation.blocks, [next]), anchor: next });
        act.focus(PAGE);
      }
    });
  };

  /** When the chosen bar begins: goes with it to another place of a timeline */
  const chosenPart = (): CopiedPart | undefined => {
    if (!chosen || chosen.ids.length !== 1) return undefined;
    const at = locate(source.conversation.blocks, chosen.ids[0]);
    const around = at?.list && findBlock(source.conversation.blocks, at.list.block);
    if (!at || around?.kind !== 'together') return undefined;
    const { id, start = { at: 0 } } = at.items[at.index];
    return { scene: source.conversation.dbSymbol, together: around.id, start, at: partTimes(around, moments, scene.words).times.get(id)?.start ?? 0 };
  };
  const readPart = (text: string): CopiedPart | undefined => {
    try {
      return text ? (JSON.parse(text) as CopiedPart) : undefined;
    } catch {
      return undefined;
    }
  };
  /** @returns true: the page took it */
  const clipboard = (e: ClipboardEvent): boolean => {
    const active = document.activeElement;
    const area = active instanceof HTMLTextAreaElement && active.dataset.words && page.current?.contains(active) ? active : undefined;
    if (!e.clipboardData || (!area && active !== page.current)) return false;
    if (e.type !== 'paste') {
      if (area || !chosen) return false; // words of a line: the browser copies them
      e.clipboardData.setData('text/plain', act.copied());
      const part = chosenPart();
      if (part) e.clipboardData.setData(PART, JSON.stringify(part));
      if (e.type === 'cut') act.removeChosen();
      return true;
    }
    const text = e.clipboardData.getData('text/plain');
    // one row in the middle of a sentence is part of it
    if (!text.trim() || (area?.value.trim() && !text.trim().includes('\n'))) return false;
    const id = area?.dataset.words;
    const at = id && act.placeOf(id);
    if (!at) act.paste(text, placeNow(), undefined, readPart(e.clipboardData.getData(PART)));
    else if (area?.value.trim()) {
      act.flush();
      act.paste(text, { list: at.list, after: id });
    } else act.paste(text, at, id);
    return true;
  };
  const latest = useRef(clipboard);
  latest.current = clipboard;
  useEffect(() => {
    // on the document: with nothing selected the browser sends these to the body, wherever the focus is
    const listen = (e: ClipboardEvent) => latest.current(e) && e.preventDefault();
    const kinds = ['copy', 'cut', 'paste'] as const;
    kinds.forEach((kind) => document.addEventListener(kind, listen));
    return () => kinds.forEach((kind) => document.removeEventListener(kind, listen));
  }, []);

  // dragging: the page finds out what is under the mouse, so rows need no handlers of their own
  const target = (e: React.DragEvent): { mark: DropMark; place?: Place } | undefined => {
    const { blocks } = source.conversation;
    const canJoin = (onto: string) => !!joinSteps(blocks, dragged.current, () => '', onto);
    const timeline = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-together]')?.dataset.together : undefined;
    if (timeline) return canJoin(timeline) ? { mark: { onto: timeline } } : undefined;
    const over = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-step], [data-end]') : null;
    if (!over || !page.current?.contains(over)) return undefined;
    const { end, step, ids = '' } = over.dataset;
    if (end !== undefined) {
      const [block, path] = end.split('>');
      const list: ListRef = path === undefined ? null : { block, path: Number(path) };
      const items = listAt(source.conversation.blocks, list) ?? [];
      return { mark: { end }, place: { list, after: items[items.length - 1]?.id ?? null } };
    }
    if (!step || dragged.current.includes(step)) return undefined;
    const at = locate(source.conversation.blocks, step);
    if (!at) return undefined;
    const box = over.getBoundingClientRect();
    // on the middle of a chip: at the same time (H5.4); beside it: before or behind it
    const part = (e.clientX - box.left) / box.width;
    if (over.classList.contains('chip') && part > 0.28 && part < 0.72 && canJoin(step)) return { mark: { onto: step } };
    const before = over.classList.contains('chip') ? e.clientX < box.left + box.width / 2 : e.clientY < box.top + box.height / 2;
    const whole = ids.split(',');
    return { mark: { id: step, side: before ? 'before' : 'after' }, place: { list: at.list, after: before ? at.items[at.index - 1]?.id ?? null : whole[whole.length - 1] } };
  };
  const sameMark = (a: DropMark | undefined, b: DropMark | undefined) => JSON.stringify(a) === JSON.stringify(b);

  const view: SceneView = { scene, names, side, problems, moments, sounds, menu, openMenu, drop, play };
  const writing = side ? width - SIDE - 16 : width;
  return (
    <SceneProvider value={view}>
      <ScenePageStyle
        ref={page}
        data-scene={source.conversation.dbSymbol}
        tabIndex={-1}
        $side={side ? SIDE : 0}
        onKeyDown={keyDown}
        onDragStart={(e) => {
          const from = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-step]') : null;
          const id = from?.dataset.step;
          if (!id) return;
          act.flush();
          dragged.current = chosen?.path === undefined && chosen?.ids.includes(id) ? chosen.ids : (from.dataset.ids ?? id).split(',');
          e.dataTransfer.setData('text/x-scene-steps', dragged.current.join());
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(e) => {
          if (!dragged.current.length) return;
          const found = target(e);
          if (found) e.preventDefault();
          if (!sameMark(found?.mark, drop)) setDrop(found?.mark);
        }}
        onDrop={(e) => {
          const found = dragged.current.length ? target(e) : undefined;
          if (!found) return;
          e.preventDefault();
          if (found.place) act.moveTo(dragged.current, found.place);
          else if ('onto' in found.mark) act.together(dragged.current, found.mark.onto);
        }}
        onDragEnd={() => {
          dragged.current = [];
          setDrop(undefined);
        }}
      >
        <div className="writing">
          {unread.length > 0 && (
            <div className="warn unread" role="status">
              {unread.length === 1 ? 'One row could not be read and stayed as words:' : `${unread.length} rows could not be read and stayed as words:`}
              {unread.map(({ line, text }, i) => (
                <div key={i}>
                  row {line}: {text}
                </div>
              ))}
              <button type="button" onClick={act.forgetUnread}>
                OK
              </button>
            </div>
          )}
          <StepList list={null} blocks={shown} width={writing - (inline ? 0 : 24)} />
          {!side && <ExtraList />}
          {!side && <SkipField />}
        </div>
        {side && (
          <div className="side">
            <StepSettings />
            <ExtraList />
            <SkipField />
            <Keys open={source.conversation.blocks.length < 3} />
          </div>
        )}
      </ScenePageStyle>
    </SceneProvider>
  );
};

/** Can the player skip it? (H5.4) Yes, unless the author says no for one */
const SkipField = () => {
  const { scene } = useScene();
  const { conversation } = scene.source;
  if (!conversation.blocks.length) return null;
  return (
    <label className="muted skip" title="By holding the menu key for a second. Everything until the next question or battle is then done at once: what the scene changes, and where everybody is, is the same as after watching">
      <input
        type="checkbox"
        checked={conversation.skip !== false}
        onChange={(e) =>
          scene.act.edit((blocks, ids) => {
            const { skip: _, ...rest } = ids.conversation;
            ids.conversation = e.target.checked ? rest : { ...rest, skip: false };
            return blocks;
          })
        }
      />{' '}
      the player can skip it
    </label>
  );
};

const KEYS: [string, string][] = [
  ['Enter', 'next line, same speaker'],
  ['Tab', 'at the start of a line: someone else speaks'],
  ['Lyra:', 'at the start: Lyra speaks'],
  ['/', 'on an empty line: everything else'],
  ['>', 'on an empty line: an answer'],
  ['# Name', 'on an empty line: names what follows'],
  ['Shift+Enter', 'a new row in the message box'],
  ['Alt+↑ ↓', 'moves the step'],
  ['Esc', 'chooses the step: Delete, Ctrl+C, X, V'],
  ['Ctrl+Z, Y', 'undo, redo'],
];
/** No key has to be known; here they are */
const Keys = ({ open }: { open: boolean }) => {
  const [shown] = useState(open);
  return (
    <details className="keys" open={shown}>
      <summary className="muted">Keys</summary>
      {KEYS.map(([key, does]) => (
        <div key={key}>
          <kbd>{key}</kbd> <span className="muted">{does}</span>
        </div>
      ))}
    </details>
  );
};
