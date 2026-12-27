import { QUEST_DESIGN_VALIDATOR, type StudioQuest } from '@modelEntities/quest';
import type { StudioEffect } from '@modelEntities/worldLogic';
import type { WorldStateRow } from '@utils/worldState/worldStateUtils';
import { cloneEntity } from '@utils/cloneEntity';
import { questTextFile } from './questDesign';

type StoryStep = Record<string, unknown>;
const slug = (text: string) => text.trim().toLowerCase().replace(/\W+/g, '_');

/** The world effect of a Story events outcome step; a string says why there is none */
const toEffect = (step: StoryStep, valueIds: Record<string, unknown>, rows: WorldStateRow[]): StudioEffect | string => {
  const n = Math.round(Number(step.n)) || 0;
  const number = (name: string): number | string => {
    const id = valueIds[name];
    return rows.find((row) => row.entry.variableId !== undefined && row.entry.variableId === id)?.entry.uid ?? `the value "${name}" is not in Memory`;
  };
  const change = (name: string, set = false): StudioEffect | string => {
    const uid = number(name);
    if (typeof uid === 'string') return uid;
    return set ? { kind: 'set_state', uid, value: n } : { kind: 'add_state', uid, amount: n };
  };
  switch (step.t) {
    case 'flag': {
      const id = valueIds[String(step.name)];
      const uid = rows.find((row) => row.entry.switchId !== undefined && row.entry.switchId === id)?.entry.uid;
      return uid ? { kind: 'set_state', uid, value: step.on !== 'off' } : `the flag "${step.name}" is not in Memory`;
    }
    case 'value':
      return change(String(step.name), String(step.mode ?? '1') === '0');
    case 'relate':
      return change(`rel_${slug(String(step.who))}_${step.attr}`);
    case 'faction':
      return change(`fac_${slug(String(step.who))}`);
    case 'item':
      return { kind: 'give_item', item: String(step.id), count: Math.max(1, n) };
    case 'takeitem':
      return { kind: 'take_item', item: String(step.id), count: Math.max(1, n) };
    case 'money':
      return { kind: 'money', amount: n };
    case 'heal':
      return { kind: 'heal_party' };
    default:
      return `"${step.t}" cannot be a quest effect`;
  }
};

/**
 * Copies Story events' quest outcomes (Data/story_events.json) into the quests. The game uses a quest's own effects
 * instead of the Story events ones as soon as it has any, so a quest is copied whole or not at all.
 */
export const importStoryOutcomes = (json: string, quests: Record<string, StudioQuest>, rows: WorldStateRow[]) => {
  const changed: Record<string, StudioQuest> = {};
  const problems: string[] = [];
  let doc: { values?: Record<string, unknown>; quests?: Record<string, Record<string, StoryStep[]>> } = {};
  try {
    doc = json.trim() ? JSON.parse(json) : {};
  } catch {
    problems.push('Data/story_events.json cannot be read.');
  }
  Object.entries(doc.quests ?? {}).forEach(([symbol, phases]) => {
    const steps = ['start', 'finish', 'fail'].map((phase) => phases?.[phase] ?? []);
    if (!steps.some((list) => list.length)) return;
    const quest = quests[symbol];
    if (!quest) return void problems.push(`${symbol}: this quest no longer exists.`);
    const outcomes = quest.verdia?.outcomes;
    if (outcomes && (outcomes.start.length || outcomes.finish.length || outcomes.fail.length)) return void problems.push(`${symbol}: it already has effects of its own, left as it is.`);
    const converted = steps.map((list) => list.map((step) => toEffect(step, doc.values ?? {}, rows)));
    const reasons = converted.flat().filter((effect): effect is string => typeof effect === 'string');
    if (reasons.length) return void problems.push(`${symbol}: not copied, ${reasons[0]}. Run Import in World › Memory (Problems, Details) first.`);
    const [start, finish, fail] = converted as StudioEffect[][];
    const next = cloneEntity(quest);
    next.verdia ??= QUEST_DESIGN_VALIDATOR.parse({ category: quest.isPrimary ? 'main' : 'side', textFile: questTextFile(quest.id) });
    next.verdia.outcomes = { start, finish: finish.map((effect) => ({ effect, show: false, label: null })), fail };
    changed[symbol] = next;
    return undefined;
  });
  return { changed, problems };
};
