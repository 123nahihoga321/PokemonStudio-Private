import type { ProjectData } from '@src/GlobalStateProvider';
import type { StudioSpeaker } from '@modelEntities/characterType';
import { walkJson } from './questDesign';

/** One place that reads or changes a quest */
export type QuestUsage = {
  source: 'event' | 'conversation' | 'character' | 'type' | 'map' | 'shop' | 'quest' | 'story';
  /** dbSymbol of the event, conversation, character, map, shop or quest; name of the Story event */
  name: string;
  /** changes: an effect; reads: a condition; starts: an event that begins on the quest's signal; is: giver or turn-in */
  kind: 'changes' | 'reads' | 'starts' | 'is';
  /** effect action, or condition state */
  what: string;
  /** objective key or position, stage or ending it names */
  target?: string | number;
};
export type QuestUsageIndex = {
  byQuest: Map<string, QuestUsage[]>;
  /** characters some event is (so the player can talk to them) */
  eventCharacters: Set<string>;
  /** custom signals something sends */
  signalsSent: Set<string>;
};
type UsageData = Pick<ProjectData, 'events' | 'conversations' | 'characters' | 'quests'> & Partial<Pick<ProjectData, 'characterTypes' | 'eventPlacements' | 'shops'>>;
type Json = Record<string, unknown>;
type Add = (quest: string, usage: Omit<QuestUsage, 'source' | 'name'>) => void;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const NODE_ACTIONS: Record<string, string> = { start_quest: 'start', complete_quest: 'finish', fail_quest: 'fail' };

const scan = (entity: unknown, add: Add, signals: Set<string>) =>
  walkJson(entity, (node: Json) => {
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
export const buildQuestUsage = ({ events, conversations, characters, characterTypes, quests, eventPlacements, shops }: UsageData, storyEvents?: string): QuestUsageIndex => {
  const index: QuestUsageIndex = { byQuest: new Map(), eventCharacters: new Set(), signalsSent: new Set() };
  const push = (quest: string, usage: QuestUsage) => {
    if (!quest) return;
    const list = index.byQuest.get(quest);
    if (!list) index.byQuest.set(quest, [usage]);
    else if (!list.some((u) => u.source === usage.source && u.name === usage.name && u.kind === usage.kind && u.what === usage.what && u.target === usage.target)) list.push(usage);
  };
  const add = (source: QuestUsage['source'], name: string): Add => (quest, usage) => push(quest, { source, name, ...usage });
  Object.values(events ?? {}).forEach((event) => {
    scan(event, add('event', event.dbSymbol), index.signalsSent);
    if ('character' in event && event.character) index.eventCharacters.add(event.character);
  });
  Object.values(conversations ?? {}).forEach((conversation) => scan(conversation, add('conversation', conversation.dbSymbol), index.signalsSent));
  const speaks = (source: 'character' | 'type', speaker: StudioSpeaker) => {
    scan(speaker, add(source, speaker.dbSymbol), index.signalsSent);
    speaker.lines.forEach(({ owner }) => {
      if (owner) push(owner.quest, { source, name: speaker.dbSymbol, kind: 'reads', what: 'line', target: 'stage' in owner ? owner.stage : owner.ending });
    });
  };
  Object.values(characters ?? {}).forEach((character) => speaks('character', character));
  Object.values(characterTypes ?? {}).forEach((type) => speaks('type', type));
  // who and what stands on maps: own lines, here when, doors, jobs (H2)
  Object.values(eventPlacements ?? {}).forEach((file) => scan(file.placements, add('map', file.dbSymbol), index.signalsSent));
  Object.values(shops ?? {}).forEach((shop) => scan(shop, add('shop', shop.dbSymbol), index.signalsSent));
  Object.values(quests ?? {}).forEach((quest) => {
    scan(quest, add('quest', quest.dbSymbol), index.signalsSent);
    (quest.requires ?? []).forEach((required) => push(required, { source: 'quest', name: quest.dbSymbol, kind: 'reads', what: 'requires' }));
    if (quest.verdia?.giver) push(quest.dbSymbol, { source: 'character', name: quest.verdia.giver, kind: 'is', what: 'giver' });
    if (quest.verdia?.turnIn) push(quest.dbSymbol, { source: 'character', name: quest.verdia.turnIn, kind: 'is', what: 'turn-in' });
  });
  scanStoryEvents(storyEvents, push, Object.keys(quests ?? {}));
  return index;
};

/** Story events (older system, until milestone 7): steps name quests in "id" (steps) or "name" (conditions) */
const scanStoryEvents = (json: string | undefined, push: (quest: string, usage: QuestUsage) => void, symbols: string[]) => {
  if (!json?.trim()) return;
  let doc: { events?: Json; npcs?: Json };
  try {
    doc = JSON.parse(json);
  } catch {
    return;
  }
  const known = new Set(symbols);
  Object.entries(doc.events ?? {}).forEach(([name, steps]) =>
    walkJson(steps, (step) => {
      const n = step.n === '' || step.n === undefined ? undefined : Number(step.n);
      if (step.t === 'quest' && known.has(text(step.id)))
        push(text(step.id), { source: 'story', name, kind: 'changes', what: text(step.action), target: ['objective', 'reveal'].includes(text(step.action)) ? n : undefined });
      else if (step.t === 'objective' && known.has(text(step.id))) push(text(step.id), { source: 'story', name, kind: 'changes', what: 'objective', target: n });
      else if (typeof step.kind === 'string' && (step.kind.startsWith('quest') || step.kind === 'objective') && known.has(text(step.name)))
        push(text(step.name), { source: 'story', name, kind: 'reads', what: step.kind === 'objective' ? 'objective' : text(step.state) || step.kind, target: step.kind === 'objective' ? n : undefined });
    }),
  );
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
