import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudioCharacter } from '@modelEntities/character';
import {
  walkConversationBlocks,
  type StudioConversation,
  type StudioConversationBlock,
  type StudioConversationSpeaker,
  type StudioLineBlock,
} from '@modelEntities/conversation';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { alone, asParts, ConversationIds, conversationLabels, findBlock, insertAt, isPlace, joinSteps, listAt, locate, moveBlocksTo, removeBlocks, splitTogether, updateBlock, type CopiedPart, type Place } from '@utils/dialogue/blockTree';
import type { ConversationProblem } from '@utils/dialogue/conversationProblems';
import type { ScriptProblem } from '@utils/dialogue/conversationScript';
import { headingLabel, moveSteps, stepsBetween, wholeSteps } from '@utils/dialogue/sceneRows';
import { readSteps, writeSteps } from '@utils/dialogue/sceneText';
import { ownSpeaker } from '@modelEntities/ownPokemon';
import { ownName, ownPeople, type MenuEntry } from '@utils/dialogue/stepLabels';
import { looksLikeCommand } from '@utils/dialogue/sceneScript';
import type { GraphHistory } from './useGraphHistory';

// Everything the scene page does to a scene (H4.5). The page and its parts only show what is here and call `act`.
//
// The empty line one is about to write is not in the scene: it is a *draft*, a place with a speaker. It becomes a block with its first
// words and is gone when it is left empty, so no empty message box ever reaches the game.

type Block = StudioConversationBlock;

/** Where the scene is kept: a file of World › Scenes, or a line */
export type SceneSource = {
  conversation: StudioConversation;
  /** changes the scene as it is now */
  change: (edit: (conversation: StudioConversation) => { conversation: StudioConversation; texts: [number, string][] } | undefined) => void;
  text: (id: number) => string;
  characters: Record<string, StudioCharacter>;
  data: WorldLogicData;
  problems: ConversationProblem[];
  /** a character's name in scripts: the shown one, or the symbol when two have the same */
  characterName: (symbol: string) => string;
  displayName: (character: StudioCharacter) => string;
  createCharacter: (name: string) => string;
  /** name of the background type whose line this scene is in (text 0 of the file) */
  selfName?: string;
  history: GraphHistory;
};

export type Draft = { place: Place; speaker: StudioConversationSpeaker; emotion: string; label?: string; /** the block that has this heading until something is written */ from?: string; /** the block it has become: the line stays until the scene has it */ id?: string };
/** Steps that are chosen; `path`: an answer of the question */
export type Chosen = { ids: string[]; anchor: string; path?: number; /** its settings are open where they are not at the side */ open?: boolean };
export type Someone = { key: string; name: string; speaker: StudioConversationSpeaker };
/** What gets the cursor after the next drawing: the field `data-words`; DRAFT: the empty line; PAGE: the page itself (steps are chosen) */
export type FocusWish = { field: string; caret?: 'start' | 'end' | 'all' | number };
export const DRAFT = 'draft';
export const PAGE = 'page';
export const answerField = (block: string, path: number) => `${block}>${path}`;
export const headingField = (block: string) => `${block}#`;

/** A line with an empty row in it is two message boxes: two lines */
const boxesOf = (words: string) => {
  const boxes = words.split(/\r?\n[ \t]*\r?\n/).map((box) => box.replace(/^\s*\n|\s+$/g, '')).filter(Boolean);
  return boxes.length ? boxes : [''];
};
const SELF: StudioConversationSpeaker = { type: 'name', nameText: 0 };
export const speakerKeyOf = (speaker: StudioConversationSpeaker) => (speaker.type === 'character' ? `c:${speaker.character ?? ''}` : speaker.type === 'name' ? `n:${speaker.nameText ?? 0}` : speaker.type === 'pokemon' ? `p:${speaker.pokemon ?? ''}` : speaker.type);

export const useSceneEditing = (source: SceneSource) => {
  const { conversation, text } = source;
  const [draft, setDraft] = useState<Draft | undefined>();
  const [chosen, setChosen] = useState<Chosen | undefined>();
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [tabs, setTabs] = useState<Record<string, number>>({});
  const [unread, setUnread] = useState<ScriptProblem[]>([]);
  const [, drawAgain] = useState(0);
  const wish = useRef<FocusWish | undefined>(undefined);
  const pressed = useRef(false);
  /** words being typed that are not in the scene yet, by field */
  const pending = useRef(new Map<string, () => void>());

  const draftId = draft?.id ?? `b${conversation.nextBlockId}`;
  const arrived = !!draft?.id && !!findBlock(conversation.blocks, draft.id);
  const writing = draft && !arrived && isPlace(conversation.blocks, draft.place) ? draft : undefined;
  useEffect(() => {
    if (arrived) setDraft((line) => (line?.id ? undefined : line));
  }, [arrived]);
  /** the scene with the empty line in it */
  const shown = useMemo(() => {
    if (!writing) return conversation.blocks;
    const line: StudioLineBlock = { id: draftId, kind: 'line', speaker: writing.speaker, emotion: writing.emotion, text: -1, side: '', effects: [], label: writing.label };
    const rest = writing.from ? updateBlock(conversation.blocks, writing.from, (block) => ({ ...block, label: undefined })) : conversation.blocks;
    return insertAt(rest, writing.place, [line]);
  }, [conversation.blocks, writing, draftId]);
  const words = (id: number) => (id < 0 ? '' : text(id));

  /** Everyone who can be asked for with Tab: who speaks in this scene, in order, then the player and nobody */
  const cast = useMemo((): Someone[] => {
    const people = new Map<string, Someone>();
    const add = (speaker: StudioConversationSpeaker) => {
      const key = speakerKeyOf(speaker);
      if (!people.has(key)) people.set(key, { key, speaker, name: nameOf(speaker, source) });
    };
    if (source.selfName !== undefined) add(SELF);
    if (conversation.character) add({ type: 'character', character: conversation.character });
    walkConversationBlocks(conversation.blocks, (block) => block.kind === 'line' && block.speaker.type !== 'player' && block.speaker.type !== 'narrator' && add(block.speaker));
    add({ type: 'player' });
    add({ type: 'narrator' });
    return [...people.values()];
    // names are texts, and the names of characters are in `data`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.blocks, conversation.character, source.data, source.selfName]);

  const now = useRef({ source, writing, draftId, shown, chosen, cast });
  now.current = { source, writing, draftId, shown, chosen, cast };

  const act = useMemo(() => {
    const edit = (fn: (blocks: Block[], ids: ConversationIds) => Block[]) =>
      now.current.source.change((current) => {
        const ids = new ConversationIds(current);
        const blocks = fn(current.blocks, ids);
        if (blocks === current.blocks && ids.conversation === current) return ids.texts.length ? { conversation: current, texts: ids.texts } : undefined;
        return { conversation: { ...ids.conversation, blocks }, texts: ids.texts };
      });
    const update = (id: string, fn: (block: Block, ids: ConversationIds, blocks: Block[]) => Block) => edit((blocks, ids) => updateBlock(blocks, id, (block) => fn(block, ids, blocks)));
    const focus = (field: string, caret: FocusWish['caret'] = 'end') => {
      wish.current = { field, caret };
      drawAgain((n) => n + 1);
    };
    const nameOfId = (n: number) => `b${now.current.source.conversation.nextBlockId + n}`;

    const choose = (next: Chosen | undefined) => setChosen(next);
    const speakerAt = ({ list, after }: Place): StudioConversationSpeaker => {
      // who spoke last before this place, else the main character
      const { shown: blocks, source: from } = now.current;
      let found: StudioConversationSpeaker | undefined;
      const items = listAt(blocks, list) ?? [];
      items.slice(0, items.findIndex(({ id }) => id === after) + 1).forEach((block) => block.kind === 'line' && (found = block.speaker));
      if (found) return found;
      const parent = list && locate(blocks, list.block);
      if (parent) return speakerAt({ list: parent.list, after: parent.items[parent.index - 1]?.id ?? null });
      if (from.selfName !== undefined) return SELF;
      return from.conversation.character ? { type: 'character', character: from.conversation.character } : { type: 'narrator' };
    };
    /** An empty line to write in */
    const writeAt = (wanted: Place, more: Partial<Draft> = {}) => {
      // “at the same time” has no lines to write in: behind it
      const around = wanted.list && locate(now.current.source.conversation.blocks, wanted.list.block);
      const place = around && around.items[around.index].kind === 'together' ? { list: around.list, after: around.items[around.index].id } : wanted;
      setDraft({ place, speaker: speakerAt(place), emotion: '', ...more });
      focus(DRAFT);
    };

    /** Words into a text: a text that something else shows too gets a copy of its own */
    const wordsInto = (id: number, value: string, ids: ConversationIds, blocks: Block[]) => {
      let uses = 0;
      walkConversationBlocks(blocks, (block) => {
        if (block.kind === 'line') uses += Number(block.text === id) + Number(block.speaker.nameText === id);
        if (block.kind === 'choice') uses += block.options.filter((option) => option.text === id).length;
        if (block.kind === 'choose_pokemon') uses += Number(block.refuse === id);
      });
      if (uses > 1 || (id === 0 && now.current.source.selfName !== undefined)) return ids.text(value);
      ids.write(id, value);
      return id;
    };

    /** A line's words, in one or more message boxes. Returns the ids of the lines */
    const say = (id: string, boxes: string[]): string[] => {
      const { writing: line, draftId: empty } = now.current;
      const isDraft = id === empty && !!line;
      edit((blocks, ids) => {
        if (isDraft) {
          const born = boxes.map((box, i): Block => ({ id: ids.block(), kind: 'line', speaker: line.speaker, emotion: line.emotion, text: ids.text(box), side: '', effects: [], ...(i === 0 && line.label ? { label: line.label } : {}) }));
          return insertAt(line.from ? updateBlock(blocks, line.from, (block) => ({ ...block, label: undefined })) : blocks, line.place, born);
        }
        const at = locate(blocks, id);
        const old = at?.items[at.index];
        if (!at || old?.kind !== 'line' || (boxes.length === 1 && now.current.source.text(old.text) === boxes[0])) return blocks;
        const textId = wordsInto(old.text, boxes[0], ids, blocks);
        if (boxes.length === 1) return textId === old.text ? blocks : updateBlock(blocks, id, () => ({ ...old, text: textId }));
        // what the line changes happens once it was said completely; its condition is about all of it
        const more = boxes.slice(1).map((box, i): Block => ({ ...old, id: ids.block(), label: undefined, text: ids.text(box), effects: i === boxes.length - 2 ? old.effects : [] }));
        return insertAt(updateBlock(blocks, id, () => ({ ...old, text: textId, effects: [] })), { list: at.list, after: id }, more);
      });
      if (isDraft) {
        setDraft({ ...line, id: empty });
        setChosen({ ids: [empty], anchor: empty });
      }
      let n = 0;
      return boxes.map((_, i) => (i === 0 && !isDraft ? id : nameOfId(n++)));
    };

    /** "# At the quay": names what follows and takes the line away. Without anything behind it, nobody has the name yet (no `from`) */
    const nameNext = (id: string, value: string): Draft | undefined => {
      const { shown: blocks, source: from, draftId: empty } = now.current;
      const at = locate(blocks, id);
      const line = at?.items[at.index];
      if (!at || line?.kind !== 'line') return undefined;
      const label = headingLabel(value.replace(/^#+/, ''), conversationLabels(from.conversation.blocks)) || undefined;
      if (id !== empty) edit((all) => removeBlocks(all, [id]));
      const next = at.items[at.index + 1];
      const named = label && next && !next.label ? next.id : undefined;
      if (named) update(named, (block) => ({ ...block, label }));
      return { place: { list: at.list, after: at.items[at.index - 1]?.id ?? null }, speaker: line.speaker, emotion: '', label, from: named };
    };
    const rename = (id: string, value: string) => {
      const { writing: line, draftId: empty, source: from } = now.current;
      const own = findBlock(from.conversation.blocks, line?.from ?? id)?.label;
      const label = headingLabel(value, conversationLabels(from.conversation.blocks).filter((other) => other !== own)) || undefined;
      if (line && id === empty) setDraft({ ...line, label });
      const target = line && id === empty ? line.from : id;
      if (!target || label === own) return;
      edit((blocks) => {
        let next = updateBlock(blocks, target, (block) => ({ ...block, label }));
        // what goes back to it still does
        if (own && label)
          walkConversationBlocks(blocks, (block) => {
            if (block.kind === 'jump' && block.target === own) next = updateBlock(next, block.id, (jump) => ({ ...jump, target: label }) as Block);
          });
        return next;
      });
    };

    /** An answer at a place: of the question next to it or around it, else of a new one */
    const answer = (place: Place, options: string[], replaced?: string) => {
      const { source: from, draftId: empty } = now.current;
      const { blocks } = from.conversation;
      const gone = replaced && replaced !== empty ? [replaced] : [];
      const items = (listAt(blocks, place.list) ?? []).filter(({ id }) => !gone.includes(id));
      const index = items.findIndex(({ id }) => id === place.after);
      const parent = place.list && findBlock(blocks, place.list.block);
      const add = (block: Block, at: number) => {
        edit((all, ids) =>
          updateBlock(removeBlocks(all, gone), block.id, (question) => {
            if (question.kind !== 'choice') return question;
            const more = { text: ids.text(''), effects: [], blocks: [] };
            return { ...question, options: [...question.options.slice(0, at), more, ...question.options.slice(at)], ...(question.cancel !== undefined && question.cancel >= at ? { cancel: question.cancel + 1 } : {}) };
          }),
        );
        setTabs((all) => ({ ...all, [block.id]: at }));
        focus(answerField(block.id, at));
      };
      setDraft(undefined);
      if (!items.length && place.list && parent?.kind === 'choice') return add(parent, place.list.path + 1);
      const [before, after] = [items[index], items[index + 1]];
      if (before?.kind === 'choice') return add(before, before.options.length);
      if (after?.kind === 'choice') return add(after, 0);
      const id = nameOfId(0);
      edit((all, ids) => insertAt(removeBlocks(all, gone), place, [{ id: ids.block(), kind: 'choice', options: options.map((option) => ({ text: ids.text(option), effects: [], blocks: [] })) }]));
      focus(answerField(id, 0), 'all');
      return undefined;
    };

    /** Where an empty line stands, seen from the scene without it */
    const placeOf = (id: string): Place | undefined => {
      const at = locate(now.current.shown, id);
      return at && { list: at.list, after: at.items[at.index - 1]?.id ?? null };
    };

    /** A step of the menu. `replaced`: the empty line it was asked for in; writing goes on behind the step then. `open`: show its settings below it */
    const insert = (place: Place, entry: Pick<MenuEntry, 'special' | 'make'>, replaced?: string, open = true) => {
      if (entry.special === 'line') return writeAt(place);
      if (entry.special === 'answer') return answer(place, ['Yes', 'No'], replaced);
      const { source: from, draftId: empty } = now.current;
      const { conversation: scene } = from;
      const gone = replaced && replaced !== empty ? [replaced] : [];
      if (entry.special === 'heading') {
        const items = (listAt(scene.blocks, place.list) ?? []).filter(({ id }) => !gone.includes(id));
        const next = items[items.findIndex(({ id }) => id === place.after) + 1];
        const label = headingLabel('new part', conversationLabels(scene.blocks));
        edit((all) => {
          const rest = removeBlocks(all, gone);
          return next && !next.label ? updateBlock(rest, next.id, (block) => ({ ...block, label })) : rest;
        });
        if (next && !next.label) setDraft(undefined);
        else setDraft({ place, speaker: speakerAt(place), emotion: '', label });
        return void (wish.current = { field: next && !next.label ? headingField(next.id) : headingField(DRAFT), caret: 'all' });
      }
      const make = entry.make;
      if (!make) return undefined;
      const speaker = speakerAt(place);
      // a new part begins when the one it was added to is over
      const inside = !!place.list && findBlock(scene.blocks, place.list.block)?.kind === 'together';
      const { after } = place;
      const placed = (list: Block[]) => (inside && after ? list.map((block) => ({ ...block, start: { at: 0, after } })) : list);
      // the same ids are handed out again when the scene changes
      const made = make(new ConversationIds(scene)).map(({ id }) => id);
      edit((all, ids) => insertAt(removeBlocks(all, gone), place, placed(make(ids))));
      choose({ ids: made, anchor: made[0], open });
      if (replaced) writeAt({ list: place.list, after: made[made.length - 1] }, { speaker });
      else {
        setDraft(undefined);
        focus(PAGE);
      }
      return undefined;
    };

    /** Text at a place: steps, written the way they are copied. `copied`: it was a bar of a timeline */
    const paste = (script: string, place: Place, replaced?: string, copied?: CopiedPart): string[] => {
      const { source: from, draftId: empty } = now.current;
      const { conversation: scene } = from;
      const gone = replaced && replaced !== empty ? [replaced] : [];
      const trial = readSteps(script, new ConversationIds(scene), from);
      if (!trial.blocks.length) return [];
      const around = place.list ? findBlock(scene.blocks, place.list.block) : undefined;
      let made = trial.blocks.map(({ id }) => id);
      if (around?.kind === 'together' && place.list) {
        // into a timeline (H5.4.1)
        const outside = locate(scene.blocks, around.id)?.list ?? null;
        const into = (added: Block[]) => asParts(added, around, place.after, copied, scene.dbSymbol);
        edit((all, ids) => {
          const { parts, behind } = into(readSteps(script, ids, from).blocks);
          return insertAt(insertAt(removeBlocks(all, gone), { list: outside, after: around.id }, behind), place, parts);
        });
        const { parts, behind } = into(trial.blocks);
        made = (parts.length ? parts.slice(0, 1) : behind).map(({ id }) => id);
      } else edit((all, ids) => insertAt(removeBlocks(all, gone), place, readSteps(script, ids, from).blocks.map(alone)));
      setUnread(trial.problems);
      choose({ ids: made, anchor: made[0] });
      setDraft(undefined);
      focus(PAGE);
      return made;
    };

    const setSpeaker = (id: string, speaker: StudioConversationSpeaker) => {
      const { writing: line, draftId: empty } = now.current;
      const keeps = speaker.type === 'character';
      if (id === empty && line) setDraft({ ...line, speaker, emotion: keeps ? line.emotion : '' });
      else update(id, (block) => (block.kind === 'line' ? { ...block, speaker, emotion: keeps ? block.emotion : '' } : block));
    };
    const removeAnswer = (block: string, path: number) => {
      update(block, (b) => {
        if (b.kind !== 'choice' || b.options.length < 2) return b;
        const cancel = b.cancel === undefined || b.cancel === path ? undefined : b.cancel > path ? b.cancel - 1 : b.cancel;
        return { ...b, options: b.options.filter((_, i) => i !== path), cancel };
      });
      setTabs((all) => ({ ...all, [block]: Math.max(0, path - 1) }));
      choose({ ids: [block], anchor: block });
      focus(PAGE);
    };

    const chosenBlocks = () => {
      const { chosen: which, source: from } = now.current;
      const at = which && locate(from.conversation.blocks, which.ids[0]);
      return at ? at.items.filter(({ id }) => which.ids.includes(id)) : [];
    };
    const flush = () => {
      if (!pending.current.size) return;
      const all = [...pending.current.values()];
      flushSync(() => all.forEach((write) => write()));
    };

    return {
      edit,
      update,
      focus,
      choose,
      /** the cursor is in this line; its settings stay open if they were */
      chooseLine: (id: string) => setChosen((which) => (which?.ids.length === 1 && which.ids[0] === id && which.path === undefined ? which : { ids: [id], anchor: id })),
      writeAt,
      say,
      rename,
      insert,
      paste,
      placeOf,
      flush,
      pending: pending.current,
      /** the words of a line or answer as they are typed */
      write: (id: string, value: string) => void (value.trim() || id !== now.current.draftId ? say(id, [value]) : undefined),
      writeAnswer: (id: string, path: number, value: string) =>
        edit((blocks, ids) =>
          updateBlock(blocks, id, (block) => {
            if (block.kind !== 'choice' || !block.options[path]) return block;
            const textId = wordsInto(block.options[path].text, value, ids, blocks);
            return textId === block.options[path].text ? block : { ...block, options: block.options.map((option, i) => (i === path ? { ...option, text: textId } : option)) };
          }),
        ),
      /** what is said about a Pokémon that cannot be chosen (P1.3) */
      writeRefusal: (id: string, value: string) =>
        edit((blocks, ids) =>
          updateBlock(blocks, id, (block) => {
            if (block.kind !== 'choose_pokemon') return block;
            const textId = block.refuse === null ? ids.text(value) : wordsInto(block.refuse, value, ids, blocks);
            return textId === block.refuse ? block : { ...block, refuse: textId };
          }),
        ),
      /** the cursor left a line */
      leave: (id: string, value: string, changed: boolean) => {
        const { writing: line, draftId: empty } = now.current;
        if (/^#+\s*\S/.test(value) && (changed || id === empty)) {
          const named = nameNext(id, value);
          setDraft(undefined);
          // at the very end an empty line keeps the name
          if (named?.label && !named.from) edit((blocks, ids) => insertAt(blocks, named.place, [{ id: ids.block(), kind: 'line', speaker: named.speaker, emotion: '', text: ids.text(''), side: '', effects: [], label: named.label }]));
        } else if (id === empty && line && !value.trim()) {
          if (line.label && !line.from) return void say(id, ['']);
          // with the mouse down, a row that goes away would move what is being clicked
          const drop = () => setDraft((current) => (current === line ? undefined : current));
          if (pressed.current) window.addEventListener('pointerup', () => setTimeout(drop), { once: true });
          else drop();
        } else if (changed || id === empty) say(id, boxesOf(value));
      },
      enter: (id: string, value: string, start: number, end: number) => {
        const { shown: blocks, draftId: empty } = now.current;
        const at = locate(blocks, id);
        const line = at?.items[at.index];
        if (!at || line?.kind !== 'line') return;
        const { speaker } = line;
        if (at.list && findBlock(blocks, at.list.block)?.kind === 'together') return void say(id, [value]);
        if (!value.trim()) {
          // an empty line at the end of a path: out of it
          if (!at.list || at.index < at.items.length - 1) return;
          const parent = locate(blocks, at.list.block);
          if (id !== empty) edit((all) => removeBlocks(all, [id]));
          if (parent) writeAt({ list: parent.list, after: at.list.block }, { speaker });
          return;
        }
        if (value.startsWith('#')) {
          setDraft(nameNext(id, value));
          focus(DRAFT);
          return;
        }
        if (looksLikeCommand(value.trim())) {
          const place = placeOf(id);
          const made = place && paste(value, place, id);
          if (place && made?.length) writeAt({ list: place.list, after: made[made.length - 1] }, { speaker });
          return;
        }
        if (!start && !end) {
          say(id, [value]);
          writeAt({ list: at.list, after: at.items[at.index - 1]?.id ?? null }, { speaker });
          return;
        }
        const [before, after] = [value.slice(0, start).trimEnd(), value.slice(end).trimStart()];
        if (after) {
          const lines = say(id, [...boxesOf(before), after]);
          focus(lines[lines.length - 1], 'start');
          return;
        }
        const lines = say(id, boxesOf(before));
        writeAt({ list: at.list, after: lines[lines.length - 1] }, { speaker });
      },
      /** Backspace at the start of a line: behind the line before, when the same person says both */
      join: (id: string, value: string) => {
        const { source: from } = now.current;
        const at = locate(from.conversation.blocks, id);
        const [before, line] = at ? [at.items[at.index - 1], at.items[at.index]] : [];
        if (before?.kind !== 'line' || line?.kind !== 'line' || line.label || line.condition || before.condition || before.effects.length || speakerKeyOf(before.speaker) !== speakerKeyOf(line.speaker)) return;
        const first = from.text(before.text);
        edit((blocks, ids) => {
          const textId = wordsInto(before.text, `${first}${first && value ? ' ' : ''}${value}`, ids, blocks);
          return removeBlocks(updateBlock(blocks, before.id, (block) => ({ ...block, text: textId, effects: line.effects }) as Block), [id]);
        });
        focus(before.id, first.length + (first && value ? 1 : 0));
      },
      drop: (id: string) => {
        if (id === now.current.draftId) setDraft(undefined);
        else edit((blocks) => removeBlocks(blocks, [id]));
      },
      answerHere: (id: string) => {
        const place = placeOf(id);
        if (place) answer(place, [''], id);
      },
      addAnswer: (block: string, option?: (ids: ConversationIds) => Extract<Block, { kind: 'choice' }>['options'][number]) => {
        const question = findBlock(now.current.source.conversation.blocks, block);
        if (question?.kind !== 'choice') return;
        const path = question.options.length;
        update(block, (b, ids) => (b.kind === 'choice' ? { ...b, options: [...b.options, option ? option(ids) : { text: ids.text(''), effects: [], blocks: [] }] } : b));
        setTabs((all) => ({ ...all, [block]: path }));
        focus(answerField(block, path));
      },
      removeAnswer,
      setSpeaker,
      /** someone the scene does not know: a new character, or only a name */
      introduce: (id: string, name: string, asCharacter: boolean) => {
        const { source: from, writing: line, draftId: empty, cast: people } = now.current;
        const known = people.find((one) => one.speaker.type === 'name' && one.name === name)?.speaker;
        if (asCharacter) return setSpeaker(id, { type: 'character', character: from.createCharacter(name) });
        if (known) return setSpeaker(id, known);
        const nameText = from.conversation.nextTextId;
        if (id === empty && line) {
          // the name needs a text before the line exists
          edit((blocks, ids) => (ids.text(name), blocks));
          setDraft({ ...line, speaker: { type: 'name', nameText }, emotion: '' });
        } else update(id, (block, ids) => (block.kind === 'line' ? { ...block, speaker: { type: 'name', nameText: ids.text(name) }, emotion: '' } : block));
        return undefined;
      },
      /** the next one of the scene speaks */
      turn: (id: string, by: number) => {
        const { shown: blocks, cast: people } = now.current;
        const line = findBlock(blocks, id);
        if (line?.kind !== 'line') return;
        const at = people.findIndex(({ key }) => key === speakerKeyOf(line.speaker));
        setSpeaker(id, people[(at + by + people.length) % people.length].speaker);
      },
      /** who is meant by a typed name */
      someone: (name: string): StudioConversationSpeaker | undefined => {
        const { cast: people, source: from } = now.current;
        const wanted = name.trim().toLowerCase();
        const inScene = people.find((one) => one.name.toLowerCase() === wanted || one.key === wanted || one.key === `c:${wanted}`);
        if (inScene) return inScene.speaker;
        const character = Object.values(from.characters).find((one) => one.dbSymbol === wanted || from.displayName(one).toLowerCase() === wanted);
        if (character) return { type: 'character', character: character.dbSymbol };
        // one of the player's own with a name in the story (P2)
        const own = ownPeople(from.data).find(({ key }) => ownName(key, from.data).toLowerCase() === wanted);
        return own && ownSpeaker(own.key);
      },
      extend: (to: string) => {
        const { chosen: which, source: from } = now.current;
        const anchor = which?.anchor ?? to;
        const ids = stepsBetween(from.conversation.blocks, anchor, to);
        // where there is no room at the side the settings of several open too: they have the button “At the same time”
        if (ids.length) choose({ ids, anchor, open: ids.length > 1 || which?.open });
        focus(PAGE);
      },
      move: (by: -1 | 1, stay?: FocusWish) => {
        const { chosen: which, source: from } = now.current;
        if (!which) return;
        const ids = wholeSteps(from.conversation.blocks, which.ids);
        edit((blocks) => moveSteps(blocks, ids, by));
        wish.current = stay ?? { field: PAGE };
      },
      moveTo: (ids: string[], place: Place) => {
        edit((blocks) => moveBlocksTo(blocks, ids, place));
        choose({ ids, anchor: ids[0] });
        focus(PAGE);
      },
      /** The chosen steps at the same time, or some with the one they are dropped on (H5.4). Nothing happens when one of them cannot be */
      together: (ids: string[], onto?: string) => {
        flush();
        const { source: from } = now.current;
        const trial = joinSteps(from.conversation.blocks, ids, () => nameOfId(0), onto);
        if (!trial) return;
        edit((blocks, all) => joinSteps(blocks, ids, () => all.block(), onto)?.blocks ?? blocks);
        choose({ ids: [trial.id], anchor: trial.id, open: true });
        focus(PAGE);
      },
      split: (id: string) => {
        const { source: from } = now.current;
        const block = findBlock(from.conversation.blocks, id);
        edit((blocks) => splitTogether(blocks, id));
        if (block?.kind === 'together' && block.blocks[0]) choose({ ids: block.blocks.map((part) => part.id), anchor: block.blocks[0].id });
        focus(PAGE);
      },
      /** A part of “at the same time” as a step of its own behind it */
      takeOut: (id: string) => {
        const { source: from } = now.current;
        const list = locate(from.conversation.blocks, id)?.list;
        const around = list && locate(from.conversation.blocks, list.block);
        if (!around) return;
        edit((blocks) => moveBlocksTo(blocks, [id], { list: around.list, after: around.items[around.index].id }));
        choose({ ids: [id], anchor: id, open: true });
        focus(PAGE);
      },
      removeChosen: () => {
        const { chosen: which, source: from } = now.current;
        if (!which) return;
        if (which.path !== undefined) return void removeAnswer(which.ids[0], which.path);
        const ids = wholeSteps(from.conversation.blocks, which.ids);
        const at = locate(from.conversation.blocks, ids[0]);
        const near = at && (at.items[at.index - 1] ?? at.items.find(({ id }) => !ids.includes(id)));
        edit((blocks) => removeBlocks(blocks, ids));
        // of “at the same time” that is open: it stays open
        const inside = at?.list && findBlock(from.conversation.blocks, at.list.block)?.kind === 'together' ? at.list.block : undefined;
        choose(inside ? { ids: [inside], anchor: inside, open: true } : near && { ids: wholeSteps(from.conversation.blocks, [near.id]), anchor: near.id });
        focus(PAGE);
      },
      chosenStep: () => now.current.chosen?.ids[0],
      /** the chosen steps, or everything, as text */
      copied: (all = false) => {
        flush();
        const { source: from } = now.current;
        return writeSteps(all ? from.conversation.blocks : chosenBlocks(), from.text, from);
      },
      undo: () => {
        flush();
        now.current.source.history.undo();
        wish.current ??= { field: '' };
      },
      redo: () => {
        flush();
        setDraft(undefined);
        now.current.source.history.redo();
        wish.current ??= { field: '' };
      },
      fold: (key: string) => setFolded((all) => new Set(all.has(key) ? [...all].filter((other) => other !== key) : [...all, key])),
      tab: (block: string, path: number) => setTabs((all) => ({ ...all, [block]: path })),
      forgetUnread: () => setUnread([]),
      /** opens every path and part a step is in */
      reveal: (id: string) => {
        const { shown: blocks } = now.current;
        const open: string[] = [];
        const paths: Record<string, number> = {};
        for (let at = locate(blocks, id); at; at = at.list ? locate(blocks, at.list.block) : undefined) {
          for (let i = at.index; i >= 0; i--)
            if (at.items[i].label) {
              open.push(at.items[i].id);
              break;
            }
          if (at.list) {
            open.push(answerField(at.list.block, at.list.path));
            paths[at.list.block] = at.list.path;
          }
        }
        setTabs((all) => ({ ...all, ...paths }));
        setFolded((all) => (open.some((key) => all.has(key)) ? new Set([...all].filter((key) => !open.includes(key))) : all));
      },
    };
    // `act` never changes: it reads what is current from `now`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const down = () => void (pressed.current = true);
    const up = () => void (pressed.current = false);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, []);

  return { source, shown, draftId: writing && draftId, chosen, folded, tabs, unread, cast, words, wish, act };
};
export type SceneEditing = ReturnType<typeof useSceneEditing>;
export type SceneActions = SceneEditing['act'];

export const nameOf = (speaker: StudioConversationSpeaker, { characters, displayName, text, selfName, data }: Pick<SceneSource, 'characters' | 'displayName' | 'text' | 'selfName' | 'data'>): string => {
  switch (speaker.type) {
    case 'character': {
      const character = characters[speaker.character ?? ''];
      return character ? displayName(character) || character.dbSymbol : `${speaker.character || '?'} (missing)`;
    }
    case 'player':
      return 'Player';
    case 'narrator':
      return 'Narrator';
    case 'pokemon':
      return ownName(`pokemon:${speaker.pokemon ?? ''}`, data).replace(/^the/, 'The');
    case 'name':
      return speaker.nameText === 0 && selfName !== undefined ? selfName || 'This person' : text(speaker.nameText ?? 0) || '?';
  }
};
