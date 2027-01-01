import type { ProjectData } from '@src/GlobalStateProvider';
import type { StudioSpeaker } from '@modelEntities/characterType';
import type { StudioConditionLeaf, StudioEffect, StudioMemoryKey, StudioMemoryQuestion } from '@modelEntities/worldLogic';
import { walkConversationBlocks, withInnerLists } from '@modelEntities/conversation';
import { namedUid, type StudioPokemonAsk } from '@modelEntities/pokemonAsk';
import { ownUid } from '@modelEntities/ownPokemon';
import { memoryKey, splitMeterSubject } from '@utils/memory/memoryThings';
import { walkJson } from './questDesign';

// Who reads and changes what, for the whole project, from one walk through its data: quests (milestone 4) and Memory (H4.2).

/** One place that reads or changes a quest */
export type QuestUsage = {
  source: 'event' | 'conversation' | 'character' | 'type' | 'map' | 'shop' | 'quest' | 'memory' | 'group';
  /** dbSymbol of the event, conversation, character, map, shop or quest; name of the entry of Memory */
  name: string;
  /** changes: an effect; reads: a condition; starts: an event that begins on the quest's signal; is: giver or turn-in */
  kind: 'changes' | 'reads' | 'starts' | 'is';
  /** effect action, or condition state */
  what: string;
  /** objective key or position, stage or ending it names */
  target?: string | number;
};
/** Where in the character, quest or map: a line, a stage or ending (node of the graph), someone or something on the map, an entry of Memory, a step of a scene */
export type UsagePart = { line?: number; node?: string; thing?: number; uid?: number; block?: string; /** key of an area whose crowd asks (H3.4) */ zone?: string };
/** One question about, or change of, something in Memory */
export type MemoryUse = UsagePart & {
  source: QuestUsage['source'];
  name: string;
  kind: 'changes' | 'reads';
  /** the question or change itself; absent for an encounter group's switch, for who plays a scene, and for a step that shows a Pokémon (P2: `shown`) */
  what?: StudioConditionLeaf | StudioEffect;
  /** a step of a scene shows the Pokémon with this name, or lets it speak */
  shown?: boolean;
};
export type QuestUsageIndex = {
  byQuest: Map<string, QuestUsage[]>;
  /** uid of a value, meter, situation or fact -> who uses it */
  byUid: Map<number, MemoryUse[]>;
  /** what the game records by itself (memoryKey) -> who asks about it */
  byMemory: Map<string, MemoryUse[]>;
  /** scene -> who plays it: lines, other scenes, situations, events (H4.4) */
  byScene: Map<string, MemoryUse[]>;
  /** Ruby code in conditions and effects: it may name anything */
  scripts: string[];
  /** characters some event is (so the player can talk to them) */
  eventCharacters: Set<string>;
  /** custom signals something sends */
  signalsSent: Set<string>;
};
type UsageData = Pick<ProjectData, 'events' | 'conversations' | 'characters' | 'quests'> & Partial<Pick<ProjectData, 'characterTypes' | 'eventPlacements' | 'shops' | 'worldStates' | 'groups'>>;
type Json = Record<string, unknown>;
type Add = (quest: string, usage: Omit<QuestUsage, 'source' | 'name'>) => void;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const NODE_ACTIONS: Record<string, string> = { start_quest: 'start', complete_quest: 'finish', fail_quest: 'fail' };

type AddMemory = (key: number | string, kind: MemoryUse['kind'] | 'shown', what: MemoryUse['what']) => void;
const CHANGES = ['set_state', 'add_state', 'toggle_state'];
const scanMemory = (node: Json, add: AddMemory, scripts: string[]) => {
  // who a question or change is about: a Pokémon with a name in the story (P1.3)
  [node.who, node.owner].forEach((who) => {
    const name = namedUid(who);
    if (name !== undefined) add(name, node.kind === 'pokemon' ? 'reads' : 'changes', node as unknown as StudioConditionLeaf | StudioEffect);
  });
  // ... or shown in a scene, or saying something (P2)
  const shown = ownUid(node.who) ?? (node.type === 'pokemon' ? namedUid(node.pokemon) : undefined);
  if (shown !== undefined) add(shown, 'shown', undefined);
  if (node.kind === 'pokemon' && Array.isArray(node.asks)) {
    (node.asks as StudioPokemonAsk[]).forEach((ask) => {
      if (ask.ask === 'lived' && typeof ask.moment === 'number') add(ask.moment, 'reads', node as unknown as StudioConditionLeaf);
      if (ask.ask === 'state') add(ask.uid, 'reads', { kind: 'state', uid: ask.uid, op: ask.op, value: ask.value });
    });
  } else if (node.kind === 'state' || node.kind === 'situation') add(Number(node.uid), 'reads', node as unknown as StudioConditionLeaf);
  else if (node.kind === 'fact') add(Number(node.uid), 'do' in node ? 'changes' : 'reads', node as unknown as StudioConditionLeaf | StudioEffect);
  else if (node.kind === 'moment') add(Number(node.uid), 'changes', node as unknown as StudioEffect);
  else if (node.kind === 'give_pokemon' || node.kind === 'change_pokemon') [...(Array.isArray(node.past) ? node.past : []), ...(typeof node.name === 'number' ? [node.name] : [])].forEach((uid) => add(Number(uid), 'changes', node as unknown as StudioEffect));
  else if (CHANGES.includes(text(node.kind))) add(Number(node.uid), 'changes', node as unknown as StudioEffect);
  else if (node.kind === 'happened' && text(node.signal)) {
    const question = node as unknown as StudioMemoryQuestion;
    const since = question.window && 'since' in question.window ? [question.window.since] : [];
    [question, ...since].forEach((key: StudioMemoryKey) => {
      add(memoryKey(key), 'reads', question);
      if (/^(meter\.band|fact\.)/.test(key.signal) && key.subject) add(splitMeterSubject(key.subject)[0], 'reads', question);
    });
  } else if (node.kind === 'script' && text(node.code)) scripts.push(text(node.code));
};

/** The scene a node plays: the block "Play a scene", the scene of a line, a situation, the event node "Conversation" */
const playedScene = (node: Json) => {
  if (node.kind === 'scene' || node.type === 'situation') return text(node.scene);
  if (node.type === 'play_conversation' || (typeof node.conversation === 'string' && !node.kind && !node.type)) return text(node.conversation);
  return '';
};

const scan = (entity: unknown, add: Add, signals: Set<string>, memory?: { add: AddMemory; scene: (name: string) => void; scripts: string[] }) =>
  walkJson(entity, (node: Json) => {
    if (memory) {
      scanMemory(node, memory.add, memory.scripts);
      if (node.scene || node.conversation) {
        const scene = playedScene(node);
        if (scene) memory.scene(scene);
      }
      if (node.kind === 'rest') [text(node.before), text(node.after)].filter(Boolean).forEach(memory.scene); // H3.2a
    }
    const quest = text(node.quest);
    if (node.kind === 'quest' && quest) {
      if (typeof node.action === 'string') {
        const target = node.action === 'stage' ? node.stage : node.action === 'finish' ? node.ending : ['objective', 'reveal', 'count'].includes(node.action) ? node.key ?? node.index : undefined;
        add(quest, { kind: 'changes', what: node.action, target: target as string | number | undefined });
      } else if (typeof node.is === 'string') {
        const target = node.is === 'at_stage' ? node.stage : node.is === 'ended_with' ? node.ending : undefined;
        add(quest, { kind: 'reads', what: node.is, target: target as string | undefined });
      }
    } else if (node.kind === 'objective' && quest) add(quest, { kind: 'reads', what: 'objective', target: (node.key ?? node.index) as string | number });
    else if (node.kind === 'happened' && text(node.signal).startsWith('quest.') && text(node.subject)) add(text(node.subject), { kind: 'reads', what: text(node.signal) });
    if (node.kind === 'emit' || node.type === 'emit_signal') signals.add(text(node.signal));
    if (typeof node.type === 'string' && NODE_ACTIONS[node.type] && Array.isArray(node.quests))
      node.quests.forEach((symbol) => add(text(symbol), { kind: 'changes', what: NODE_ACTIONS[node.type as string] }));
    if (node.type === 'start' && node.trigger === 'signal' && text(node.signal).startsWith('quest.') && text(node.subject))
      add(text(node.subject), { kind: 'starts', what: text(node.signal), target: text(node.detail) || undefined });
  });

/** Quests one event, conversation… reads or changes */
export const questsUsedBy = (entity: unknown) => {
  const found = new Map<string, Omit<QuestUsage, 'source' | 'name'>[]>();
  scan(entity, (quest, usage) => found.set(quest, [...(found.get(quest) ?? []), usage]), new Set());
  return found;
};

/** Who reads and changes every quest of the project, built once from the open data (then kept until that data changes) */
export const buildQuestUsage = ({ events, conversations, characters, characterTypes, quests, eventPlacements, shops, worldStates, groups }: UsageData): QuestUsageIndex => {
  const index: QuestUsageIndex = { byQuest: new Map(), byUid: new Map(), byMemory: new Map(), byScene: new Map(), scripts: [], eventCharacters: new Set(), signalsSent: new Set() };
  const keep = <K,>(map: Map<K, MemoryUse[]>, key: K, use: MemoryUse) => {
    const list = map.get(key);
    if (list) list.push(use);
    else map.set(key, [use]);
  };
  /** what goes to Memory from one part of something */
  const memory = (source: MemoryUse['source'], name: string, part: UsagePart = {}) => ({
    scripts: index.scripts,
    add: ((key, kind, what) => {
      const use: MemoryUse = { source, name, ...(kind === 'shown' ? { kind: 'reads', shown: true } : { kind, what }), ...part };
      if (typeof key === 'number') keep(index.byUid, key, use);
      else keep(index.byMemory, key, use);
    }) as AddMemory,
    scene: (scene: string) => {
      // the same place playing it twice is one use
      const use: MemoryUse = { source, name, kind: 'reads', ...part };
      if (!index.byScene.get(scene)?.some((other) => other.source === source && other.name === name && other.line === part.line && other.thing === part.thing && other.uid === part.uid)) keep(index.byScene, scene, use);
    },
  });
  const push = (quest: string, usage: QuestUsage) => {
    if (!quest) return;
    const list = index.byQuest.get(quest);
    if (!list) index.byQuest.set(quest, [usage]);
    else if (!list.some((u) => u.source === usage.source && u.name === usage.name && u.kind === usage.kind && u.what === usage.what && u.target === usage.target)) list.push(usage);
  };
  const add = (source: QuestUsage['source'], name: string): Add => (quest, usage) => push(quest, { source, name, ...usage });
  Object.values(events ?? {}).forEach((event) => {
    scan(event, add('event', event.dbSymbol), index.signalsSent, memory('event', event.dbSymbol));
    if ('character' in event && event.character) index.eventCharacters.add(event.character);
  });
  Object.values(conversations ?? {}).forEach(({ dbSymbol, blocks }) =>
    walkConversationBlocks(blocks, (block) => scan(withInnerLists(block, () => []), add('conversation', dbSymbol), index.signalsSent, memory('conversation', dbSymbol, { block: block.id }))),
  );
  const speaks = (source: 'character' | 'type', speaker: StudioSpeaker) => {
    scan({ ...speaker, lines: [] }, add(source, speaker.dbSymbol), index.signalsSent, memory(source, speaker.dbSymbol));
    speaker.lines.forEach((line) => {
      scan(line, add(source, speaker.dbSymbol), index.signalsSent, memory(source, speaker.dbSymbol, { line: line.key }));
      const { owner } = line;
      if (owner) push(owner.quest, { source, name: speaker.dbSymbol, kind: 'reads', what: 'line', target: 'stage' in owner ? owner.stage : owner.ending });
    });
  };
  Object.values(characters ?? {}).forEach((character) => speaks('character', character));
  Object.values(characterTypes ?? {}).forEach((type) => speaks('type', type));
  // who and what stands on maps: own lines, here when, doors, jobs (H2)
  Object.values(eventPlacements ?? {}).forEach((file) => {
    file.placements.forEach((placement) => scan(placement, add('map', file.dbSymbol), index.signalsSent, memory('map', file.dbSymbol, { thing: placement.uid })));
    // how many people are in a crowd (H3.4)
    file.areas?.forEach((area) => area.crowd && scan(area.crowd, add('map', file.dbSymbol), index.signalsSent, memory('map', file.dbSymbol, { zone: area.key })));
  });
  Object.values(shops ?? {}).forEach((shop) => scan(shop, add('shop', shop.dbSymbol), index.signalsSent, memory('shop', shop.dbSymbol)));
  Object.values(worldStates ?? {}).forEach((group) =>
    group.entries.forEach((entry) => {
      if (entry.meter || entry.when || entry.fact) scan(entry, add('memory', entry.label || entry.key), index.signalsSent, memory('memory', entry.label || entry.key, { uid: entry.uid }));
    }),
  );
  // encounter groups know switches by number
  const switches = new Map(Object.values(worldStates ?? {}).flatMap((group) => group.entries.flatMap((entry): [number, number][] => (entry.switchId === undefined ? [] : [[entry.switchId, entry.uid]]))));
  Object.values(groups ?? {}).forEach((group) =>
    group.customConditions?.forEach(({ type, value }) => {
      const uid = type === 'enabledSwitch' ? switches.get(value) : undefined;
      if (uid !== undefined) memory('group', group.dbSymbol).add(uid, 'reads', undefined);
    }),
  );
  Object.values(quests ?? {}).forEach((quest) => {
    const { verdia, objectives, ...rest } = quest;
    const part = (entity: unknown, node?: string) => scan(entity, add('quest', quest.dbSymbol), index.signalsSent, memory('quest', quest.dbSymbol, node ? { node } : {}));
    part({ ...rest, verdia: verdia && { ...verdia, stages: [], endings: [] } });
    (objectives ?? []).forEach((objective) => part(objective, objective.verdia?.stage && `stage:${objective.verdia.stage}`));
    verdia?.stages.forEach((stage) => part(stage, `stage:${stage.key}`));
    verdia?.endings.forEach((ending) => part(ending, `ending:${ending.key}`));
    (quest.requires ?? []).forEach((required) => push(required, { source: 'quest', name: quest.dbSymbol, kind: 'reads', what: 'requires' }));
    if (quest.verdia?.giver) push(quest.dbSymbol, { source: 'character', name: quest.verdia.giver, kind: 'is', what: 'giver' });
    if (quest.verdia?.turnIn) push(quest.dbSymbol, { source: 'character', name: quest.verdia.turnIn, kind: 'is', what: 'turn-in' });
  });
  return index;
};

const ACTION_WORDS: Record<string, string> = {
  start: 'starts it',
  restart: 'starts it again',
  stage: 'moves it to a stage',
  objective: 'completes an objective',
  count: 'adds to a counter',
  reveal: 'reveals an objective',
  finish: 'finishes it',
  fail: 'fails it',
  reward: 'gives its rewards',
};
const READ_WORDS: Record<string, string> = {
  objective: 'asks if an objective is done',
  line: 'has lines for it',
  at_stage: 'asks if it is at a stage',
  ended_with: 'asks how it ended',
  requires: 'needs it finished first',
};

/** One line for the "Used by" list */
export const describeUsage = (usage: Omit<QuestUsage, 'source' | 'name'>) => {
  const target = usage.target === undefined || usage.target === '' ? '' : `: ${typeof usage.target === 'number' ? `objective ${usage.target + 1}` : usage.target}`;
  if (usage.kind === 'is') return `is its ${usage.what}`;
  if (usage.kind === 'starts') return `starts on ${usage.what}${target}`;
  if (usage.kind === 'changes') return `${ACTION_WORDS[usage.what] ?? usage.what}${target}`;
  return `${READ_WORDS[usage.what] ?? `asks if it is ${usage.what.replace(/_/g, ' ')}`}${target}`;
};
