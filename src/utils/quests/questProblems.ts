import type { StudioQuest, StudioQuestReward } from '@modelEntities/quest';
import type { StudioEffect } from '@modelEntities/worldLogic';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import { asksForChosen } from '@utils/memory/pokemonQuestions';
import { isOtherwise, questGraphEdges, stageObjectives, targetKey, walkJson } from './questDesign';
import type { StudioSpeaker } from '@modelEntities/characterType';
import { linesOfQuest, missingOwner } from '@utils/lines/lineUsage';
import type { QuestUsage, QuestUsageIndex } from './questUsage';

export type QuestProblem = {
  text: string;
  /** info: works, but the author may want to know */
  level: 'warning' | 'info';
  /** graph node to open: stage:x, ending:x, start, fail */
  node?: string;
};
export type QuestProblemContext = {
  quests: Record<string, StudioQuest>;
  usage: QuestUsageIndex;
  characters: Record<string, StudioSpeaker>;
  characterTypes?: Record<string, StudioSpeaker>;
  trainers: Record<string, unknown>;
  items: Record<string, unknown>;
  creatures: Record<string, unknown>;
  mapIds: number[];
};

/** Conditions and effects that name a quest, stage, objective or ending that does not exist */
export const questReferenceProblems = (entity: unknown, quests: Record<string, StudioQuest>): string[] => {
  const problems = new Set<string>();
  walkJson(entity, (node) => {
    if ((node.kind !== 'quest' && node.kind !== 'objective') || typeof node.quest !== 'string' || !node.quest) return;
    const quest = quests[node.quest];
    if (!quest) return void problems.add(`Uses quest ${node.quest}, which does not exist.`);
    const design = quest.verdia;
    if ((node.is === 'at_stage' || node.action === 'stage') && node.stage && !design?.stages.some((s) => s.key === node.stage))
      problems.add(`Uses stage "${node.stage}" of ${node.quest}, which does not exist.`);
    if ((node.is === 'ended_with' || node.action === 'finish') && node.ending && !design?.endings.some((e) => e.key === node.ending))
      problems.add(`Uses ending "${node.ending}" of ${node.quest}, which does not exist.`);
    if (node.kind === 'objective' || ['objective', 'reveal', 'count'].includes(String(node.action))) {
      if (typeof node.key === 'string' && node.key) {
        if (!quest.objectives.some((o) => o.verdia?.key === node.key)) problems.add(`Uses objective "${node.key}" of ${node.quest}, which does not exist.`);
      } else if (!quest.objectives[Number(node.index ?? 0)]) problems.add(`Uses objective ${Number(node.index ?? 0) + 1} of ${node.quest}, which does not exist.`);
    }
    return undefined;
  });
  return [...problems];
};

/** Goals only an event or a script completes in PSDK */
const NEEDS_EVENT = ['objective_speak_to', 'objective_beat_npc', 'objective_custom'];
/** Effects the journal can describe by itself */
const SELF_DESCRIBED: StudioEffect['kind'][] = ['set_state', 'add_state', 'toggle_state', 'give_item', 'take_item', 'money', 'give_pokemon'];

/** What would not work in the game, explained for the author (Problems tab, and the count on the quest graph) */
export const questProblems = (quest: StudioQuest, context: QuestProblemContext): QuestProblem[] => {
  const problems: QuestProblem[] = [];
  const add = (text: string, node?: string, level: QuestProblem['level'] = 'warning') => problems.push({ text, node, level });
  const uses = context.usage.byQuest.get(quest.dbSymbol) ?? [];
  const design = quest.verdia;

  checkStart(quest, uses, add);
  if (!quest.objectives.length && (!design || design.stages.length <= 1) && !uses.some((u) => u.kind === 'changes' && u.what !== 'start'))
    add('It has no objective: only an event can finish it.', design?.stages[0] && `stage:${design.stages[0].key}`);
  quest.objectives.forEach((objective, index) => checkObjective(quest, index, uses, context, add));
  (quest.requires ?? []).filter((symbol) => !context.quests[symbol]).forEach((symbol) => add(`It requires ${symbol}, which does not exist.`, 'start'));
  if (!design) return problems;

  if (asksForChosen([design, quest.objectives], () => false)) add('It asks for, or changes, the chosen Pokémon, but in a quest none is ever chosen: say “one in the party”, or put the change into a line or scene.', 'start');
  if (design.giver && !context.characters[design.giver]) add(`Its giver ${design.giver} is not in the Characters database.`, 'start');
  if (design.turnIn && !context.characters[design.turnIn]) add(`Its turn-in character ${design.turnIn} is not in the Characters database.`, 'start');
  if (design.availableWhen) conditionProblems(design.availableWhen, 'availability').forEach((p) => add(p, 'start'));
  effectProblems(design.outcomes.start).forEach((p) => add(`When it starts, ${p}`, 'start'));
  effectProblems(design.outcomes.fail).forEach((p) => add(`When it fails, ${p}`, 'fail'));
  checkRewards(design.outcomes.finish, 'Common rewards', 'start', add);
  if (design.failWhen) conditionProblems(design.failWhen, 'fail condition').forEach((p) => add(p, 'fail'));
  if (design.rewards === 'by_event' && (quest.earnings.length || design.endings.some((e) => e.rewards.length)) && !uses.some((u) => u.kind === 'changes' && u.what === 'reward'))
    add('Its rewards wait for an event, and no event gives them (or choose "automatically" in its setup).', 'start');
  checkStages(quest, uses, context, add);
  const speakers = [...Object.values(context.characters), ...Object.values(context.characterTypes ?? {})];
  linesOfQuest(quest.dbSymbol, speakers).forEach(({ speaker, lines }) => {
    const lost = lines.filter((line) => missingOwner(line.owner, context.quests)).length;
    if (lost) add(`${lost} line${lost > 1 ? 's' : ''} of ${speaker.dbSymbol} belong${lost > 1 ? '' : 's'} to a deleted stage or ending, so nobody hears ${lost > 1 ? 'them' : 'it'} (fix below).`);
  });
  const timed = design.timeLimit || design.stages.some((s) => s.timeLimit);
  if (timed) add('Days only pass while the game clock runs (it stops while switch 8 is on).', undefined, 'info');
  if (timed && !design.outcomes.fail.length && !design.stages.some((s) => s.timeLimit && s.failTo)) add('Nothing changes in the world when it runs out of time.', 'fail', 'info');
  questReferenceProblems(design, context.quests).forEach((p) => add(p));
  return problems;
};

type Add = (text: string, node?: string, level?: QuestProblem['level']) => void;

const checkStart = (quest: StudioQuest, uses: QuestUsage[], add: Add) => {
  if (quest.verdia?.start === 'when_available') {
    if (!quest.requires?.length && !quest.verdia.availableWhen) add('It starts by itself and asks for nothing: it starts with the game.', 'start', 'info');
  } else if (!uses.some((u) => u.kind === 'changes' && (u.what === 'start' || u.what === 'restart'))) add('Nothing starts it: no event, scene or quest has a "start" effect for it.', 'start');
};

const checkRewards = (rewards: StudioQuestReward[], label: string, node: string, add: Add) => {
  effectProblems(rewards.map((r) => r.effect)).forEach((p) => add(`${label}, ${p}`, node));
  rewards.forEach((reward, i) => {
    if (reward.show && reward.label === null && !SELF_DESCRIBED.includes(reward.effect.kind)) add(`${label}: reward ${i + 1} is shown but has no text to show.`, node);
  });
};

const checkObjective = (quest: StudioQuest, index: number, uses: QuestUsage[], context: QuestProblemContext, add: Add) => {
  const objective = quest.objectives[index];
  const design = objective.verdia;
  const name = design ? `Objective "${design.key}"` : `Objective ${index + 1}`;
  const node = design?.stage ? `stage:${design.stage}` : undefined;
  const byEvent = (what: string) => uses.some((u) => u.kind === 'changes' && u.what === what && (u.target === index || (design && u.target === design.key)));
  if (NEEDS_EVENT.includes(objective.objectiveMethodName) && !byEvent('objective')) add(`${name}: nothing completes it (PSDK does not track this kind; an event must).`, node);
  if (JSON.stringify(objective.objectiveMethodArgs).includes('"__undef__"')) add(`${name}: what it asks for is not chosen.`, node);
  if (!design) return;
  effectProblems(design.effects).forEach((p) => add(`${name}, ${p}`, node));
  if (design.group && design.optional) add(`${name} is optional and an alternative: optional wins.`, node, 'info');
  if (design.group && quest.objectives.filter((o) => o.verdia?.stage === design.stage && o.verdia.group === design.group).length < 2)
    add(`${name} is in "or" group ${design.group} alone.`, node, 'info');
  const track = design.track;
  if (!track) return;
  if (byEvent('objective')) return; // an event completes it, whatever it tracks
  switch (track.kind) {
    case 'talk_to':
      if (!track.character) add(`${name}: pick who to talk to.`, node);
      else if (!context.characters[track.character]) add(`${name}: ${track.character} is not in the Characters database.`, node);
      else if (!context.usage.eventCharacters.has(track.character)) add(`${name}: no event is ${track.character}, so nobody can talk to them ("This event is" in World › Events).`, node);
      break;
    case 'defeat_trainer':
      if (!context.trainers[track.trainer]) add(track.trainer ? `${name}: trainer ${track.trainer} does not exist.` : `${name}: pick a trainer.`, node);
      break;
    case 'have_item':
      if (!context.items[track.item]) add(track.item ? `${name}: item ${track.item} does not exist.` : `${name}: pick an item.`, node);
      break;
    case 'reach_map':
      if (!context.mapIds.includes(track.map)) add(track.map ? `${name}: map ${track.map} does not exist.` : `${name}: pick a map.`, node);
      break;
    case 'condition':
      if (isOtherwise({ when: track.condition })) add(`${name}: its condition is empty, so it is done at once.`, node);
      conditionProblems(track.condition, name).forEach((p) => add(p, node));
      break;
    case 'signal':
      if (!track.signal || track.signal === 'custom.') add(`${name}: pick a signal.`, node);
      else if (track.signal.startsWith('custom.') && !context.usage.signalsSent.has(track.signal)) add(`${name}: nothing sends the signal ${track.signal}.`, node);
      break;
    case 'count':
      if (!byEvent('count')) add(`${name}: nothing adds to its counter (effect "Quest › add to a counter").`, node);
      break;
    case 'manual':
      add(`${name}: nothing completes it (effect "Quest › complete objective").`, node);
      break;
  }
};

const checkStages = (quest: StudioQuest, uses: QuestUsage[], context: QuestProblemContext, add: Add) => {
  const design = quest.verdia;
  if (!design?.stages.length) return;
  const moves = uses.filter((u) => u.kind === 'changes' && u.what === 'stage').map((u) => u.target);
  const finishes = uses.filter((u) => u.kind === 'changes' && (u.what === 'finish' || u.what === 'fail'));
  const edges = questGraphEdges(design);
  const reached = new Set<string>(['start', ...moves.map((stage) => `stage:${stage}`), ...finishes.map((u) => `ending:${u.target}`)]);
  for (let size = -1; size !== reached.size; ) {
    size = reached.size;
    edges.forEach((edge) => reached.has(edge.from) && reached.add(edge.to));
  }
  design.stages.forEach((stage) => {
    const node = `stage:${stage.key}`;
    const name = `Stage "${stage.key}"`;
    if (!reached.has(node)) add(`${name}: nothing leads to it.`, node);
    effectProblems(stage.effects).forEach((p) => add(`${name}, ${p}`, node));
    if (stage.failWhen) conditionProblems(stage.failWhen, `${name} fail condition`).forEach((p) => add(p, node));
    if (stage.failTo && !stage.failWhen && !stage.timeLimit) add(`${name} says where to go when it fails, but nothing makes it fail.`, node, 'info');
    const needed = stageObjectives(quest, stage.key).filter(({ objective }) => !objective.verdia?.optional);
    const leaves = moves.some((target) => target !== stage.key) || finishes.length > 0;
    if (!stage.next.length) {
      if (!leaves) add(`${name} leads nowhere: the quest stays there forever.`, node);
      return;
    }
    const otherwise = stage.next.findIndex(isOtherwise);
    if (otherwise >= 0 && otherwise < stage.next.length - 1) add(`${name}: rules below the one without a condition are never used.`, node);
    if (otherwise < 0) add(`${name}: when none of its conditions holds, the quest waits there until one does (add a rule without a condition for "otherwise").`, node, needed.length ? 'warning' : 'info');
    if (!needed.length && otherwise === 0 && !leaves) add(`${name} has no objective to complete: only an event can move the quest on.`, node);
    stage.next.forEach((rule, i) => {
      const target = targetKey(rule);
      if (!target || (target !== 'fail' && !edges.some((edge) => edge.stage === stage.key && edge.rule === i))) add(`${name}: rule ${i + 1} leads nowhere.`, node);
      if (rule.when) conditionProblems(rule.when, `${name} rule ${i + 1}`).forEach((p) => add(p, node));
    });
  });
  design.endings.forEach((ending) => {
    const node = `ending:${ending.key}`;
    checkRewards(ending.rewards, `Ending "${ending.key}"`, node, add);
    if (!reached.has(node)) add(`Ending "${ending.key}": nothing leads to it.`, node);
    else if (design.endings.length > 1 && !uses.some((u) => u.target === ending.key && u.what !== 'finish'))
      add(`Ending "${ending.key}": no event or condition asks for it yet.`, node, 'info');
  });
};
