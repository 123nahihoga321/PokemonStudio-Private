import {
  QUEST_DESIGN_VALIDATOR,
  QUEST_KEY_REGEX,
  QUEST_START_CSV_FILE_ID,
  type StudioQuest,
  type StudioQuestDesign,
  type StudioQuestObjective,
  type StudioQuestObjectiveDesign,
  type StudioQuestRule,
  type StudioQuestStage,
  type StudioQuestTarget,
  type StudioQuestTrack,
  type StudioQuestTrackKind,
} from '@modelEntities/quest';
import { cloneEntity } from '@utils/cloneEntity';

/** A quest that has its Verdia part, as the Stages tab edits it */
export type DesignedQuest = StudioQuest & { verdia: StudioQuestDesign };

export const DEFAULT_ENDING = 'finished';
export const questTextFile = (questId: number) => QUEST_START_CSV_FILE_ID + questId;

/** What a new quest starts with: one stage, one ending, rewards given automatically */
export const newQuestDesign = (questId: number, isPrimary: boolean): StudioQuestDesign =>
  QUEST_DESIGN_VALIDATOR.parse({
    category: isPrimary ? 'main' : 'side',
    textFile: questTextFile(questId),
    rewards: 'on_finish',
    stages: [newStage('stage_1', [{ when: null, end: DEFAULT_ENDING }])],
    endings: [{ key: DEFAULT_ENDING }],
  });

/** PSDK knows primary and secondary; the Verdia category is kept in step with it */
export const categoryFor = (isPrimary: boolean, category: StudioQuestDesign['category']): StudioQuestDesign['category'] =>
  isPrimary ? 'main' : category === 'main' ? 'side' : category;

export const newStage = (key: string, next: StudioQuestRule[] = []): StudioQuestStage => ({
  key,
  name: null,
  journal: null,
  effects: [],
  failWhen: null,
  timeLimit: null,
  failTo: null,
  next,
});

export const objectiveDesign = (key: string, stage: string, track?: StudioQuestTrack): StudioQuestObjectiveDesign => ({
  key,
  stage,
  text: null,
  optional: false,
  group: null,
  ...(track ? { track } : {}),
  effects: [],
});

export const newTrack = (kind: StudioQuestTrackKind): StudioQuestTrack => {
  switch (kind) {
    case 'talk_to':
      return { kind, character: '' };
    case 'defeat_trainer':
      return { kind, trainer: '', past: true };
    case 'reach_map':
      return { kind, map: 0 };
    case 'have_item':
      return { kind, item: '', count: 1 };
    case 'condition':
      return { kind, condition: { all: [] } };
    case 'signal':
      return { kind, signal: 'custom.', subject: '', count: 1 };
    case 'count':
      return { kind, count: 3 };
    case 'manual':
      return { kind };
  }
};

export const newStoryObjective = (kind: StudioQuestTrackKind, key: string, stage: string): StudioQuestObjective => ({
  objectiveMethodName: 'objective_verdia',
  objectiveMethodArgs: [key],
  textFormatMethodName: 'text_verdia',
  hiddenByDefault: false,
  verdia: objectiveDesign(key, stage, newTrack(kind)),
});

/** "Find the planks!" -> find_the_planks */
export const keyFromText = (text: string, fallback: string) => {
  const key = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/, '');
  return QUEST_KEY_REGEX.test(key) ? key : fallback;
};

/** A key no stage, objective or ending of the quest has or ever had */
export const uniqueQuestKey = (quest: StudioQuest, wanted: string) => {
  const taken = new Set<string>([
    ...(quest.verdia?.stages.map((s) => s.key) ?? []),
    ...(quest.verdia?.endings.map((e) => e.key) ?? []),
    ...(quest.verdia?.retiredKeys ?? []),
    ...quest.objectives.flatMap((o) => (o.verdia ? [o.verdia.key] : [])),
  ]);
  if (!taken.has(wanted)) return wanted;
  let n = 2;
  while (taken.has(`${wanted}_${n}`)) n++;
  return `${wanted}_${n}`;
};

/**
 * The quest as the Stages tab shows and edits it: an older quest becomes one stage with all its objectives (each gets a
 * key) that leads to one ending, which is how it already plays. Its rewards stay given by an event.
 */
export const ensureQuestDesign = (quest: StudioQuest): DesignedQuest => {
  const next = cloneEntity(quest) as DesignedQuest;
  if (!next.verdia) next.verdia = { ...newQuestDesign(quest.id, quest.isPrimary), rewards: 'by_event' };
  const design = next.verdia;
  if (!design.stages.length) design.stages = [newStage(uniqueQuestKey(next, 'stage_1'), [{ when: null, end: design.endings[0]?.key ?? DEFAULT_ENDING }])];
  if (!design.endings.length) design.endings = [{ key: DEFAULT_ENDING, journal: null, rewards: [] }];
  const first = design.stages[0].key;
  next.objectives.forEach((objective) => {
    if (!objective.verdia) {
      objective.verdia = objectiveDesign(uniqueQuestKey(next, objective.objectiveMethodName.replace('objective_', '')), first);
    } else if (!design.stages.some((stage) => stage.key === objective.verdia?.stage)) objective.verdia.stage = first;
  });
  return next;
};

/** Does opening the Stages tab show something the quest does not have yet? */
export const isClassicQuest = (quest: StudioQuest) => !quest.verdia?.stages.length;

export const stageObjectives = (quest: StudioQuest, stage: string) =>
  quest.objectives.map((objective, index) => ({ objective, index })).filter(({ objective }) => objective.verdia?.stage === stage);

export const targetKey = (target: StudioQuestTarget | null | undefined) =>
  !target ? undefined : target.to ? `stage:${target.to}` : target.fail ? 'fail' : target.end ? `ending:${target.end}` : undefined;

/** The target a graph node or a list choice stands for ("stage:deliver", "ending:kind", "fail") */
export const targetFromKey = (key: string): StudioQuestTarget => {
  const [kind, name] = key.split(':');
  return kind === 'stage' ? { to: name } : kind === 'ending' ? { end: name } : { fail: true };
};

/** A rule without a condition is the "otherwise" */
export const isOtherwise = (rule: StudioQuestRule) => !rule.when || ('all' in rule.when && !rule.when.all.length);

/** Adds a way out of a stage; it goes above the "otherwise", which is always tried last */
export const addRule = (stage: StudioQuestStage, target: StudioQuestTarget) => {
  const last = stage.next[stage.next.length - 1];
  const at = last && isOtherwise(last) ? stage.next.length - 1 : stage.next.length;
  stage.next.splice(at, 0, { when: null, ...target });
};

/** A last stage "talk to the turn-in character", put in front of the endings the quest reached without a condition */
export const addTurnInStage = (quest: DesignedQuest) => {
  const design = quest.verdia;
  const key = uniqueQuestKey(quest, 'turn_in');
  let ending: string | undefined;
  design.stages.forEach((stage) =>
    stage.next.forEach((rule, i) => {
      if (!rule.end || !isOtherwise(rule)) return;
      ending ??= rule.end;
      if (rule.end === ending) stage.next[i] = { when: null, to: key };
    }),
  );
  design.stages.push(newStage(key, [{ when: null, end: ending ?? design.endings[0].key }]));
  const objective = newStoryObjective('talk_to', uniqueQuestKey(quest, `talk_to_${design.turnIn}`), key);
  if (objective.verdia) objective.verdia.track = { kind: 'talk_to', character: design.turnIn };
  quest.objectives.push(objective);
};

const pointsTo = (target: StudioQuestTarget | null | undefined, key: string) => targetKey(target) === key;

/** Removes a stage with its objectives and every arrow that leads to it (the last stage stays) */
export const removeStage = (quest: DesignedQuest, key: string) => {
  const design = quest.verdia;
  if (design.stages.length <= 1) return;
  stageObjectives(quest, key).forEach(({ objective }) => objective.verdia && design.retiredKeys.push(objective.verdia.key));
  quest.objectives = quest.objectives.filter((objective) => objective.verdia?.stage !== key);
  design.stages = design.stages.filter((stage) => stage.key !== key);
  unlink(design, `stage:${key}`);
  design.retiredKeys.push(key);
};

export const removeEnding = (quest: DesignedQuest, key: string) => {
  const design = quest.verdia;
  if (design.endings.length <= 1) return;
  design.endings = design.endings.filter((ending) => ending.key !== key);
  unlink(design, `ending:${key}`);
  design.retiredKeys.push(key);
};

const unlink = (design: StudioQuestDesign, target: string) =>
  design.stages.forEach((stage) => {
    stage.next = stage.next.filter((rule) => !pointsTo(rule, target));
    if (pointsTo(stage.failTo, target)) stage.failTo = null;
  });

export const removeObjective = (quest: DesignedQuest, index: number) => {
  const [removed] = quest.objectives.splice(index, 1);
  if (removed?.verdia) quest.verdia.retiredKeys.push(removed.verdia.key);
};

/** Moves an objective up or down among those of its stage */
export const moveObjective = (quest: StudioQuest, index: number, by: number) => {
  const siblings = stageObjectives(quest, quest.objectives[index].verdia?.stage ?? '').map((o) => o.index);
  const other = siblings[siblings.indexOf(index) + by];
  if (other === undefined) return;
  [quest.objectives[index], quest.objectives[other]] = [quest.objectives[other], quest.objectives[index]];
};

// ---- graph ---------------------------------------------------------------------------------------------------------

export type QuestGraphEdge = { id: string; from: string; to: string; kind: 'start' | 'rule' | 'fail'; stage?: string; rule?: number };
export const START_NODE = 'start';
export const FAIL_NODE = 'fail';
const COLUMN = 330;
const ROW = 125;

export const questGraphEdges = (design: StudioQuestDesign): QuestGraphEdge[] => {
  const known = new Set([...design.stages.map((s) => `stage:${s.key}`), ...design.endings.map((e) => `ending:${e.key}`), FAIL_NODE]);
  const edges: QuestGraphEdge[] = [];
  if (design.stages[0]) edges.push({ id: 'start', from: START_NODE, to: `stage:${design.stages[0].key}`, kind: 'start' });
  design.stages.forEach((stage) => {
    const from = `stage:${stage.key}`;
    stage.next.forEach((rule, i) => {
      const to = targetKey(rule);
      if (to && known.has(to)) edges.push({ id: `${from}>${i}`, from, to, kind: 'rule', stage: stage.key, rule: i });
    });
    if (stage.failWhen || stage.timeLimit) {
      const to = targetKey(stage.failTo) ?? FAIL_NODE;
      if (known.has(to)) edges.push({ id: `${from}>fail`, from, to, kind: 'fail', stage: stage.key });
    }
  });
  return edges;
};

/** Deletes what was picked in the graph: arrows (by edge id), stages and endings (by node id). The last stage and ending stay */
export const removeFromGraph = (quest: DesignedQuest, nodes: string[], edges: string[]) => {
  // arrows first: their ids hold the position of the rule, which moves once a stage is gone
  const picked = questGraphEdges(quest.verdia).filter((edge) => edges.includes(edge.id));
  quest.verdia.stages.forEach((stage) => {
    const own = picked.filter((edge) => edge.stage === stage.key);
    stage.next = stage.next.filter((_, i) => !own.some((edge) => edge.rule === i));
    if (own.some((edge) => edge.kind === 'fail')) stage.failTo = null;
  });
  nodes.forEach((node) => {
    const [kind, key] = node.split(':');
    if (kind === 'stage') removeStage(quest, key);
    else if (kind === 'ending') removeEnding(quest, key);
  });
};

/** Points an arrow at another box. A rule keeps its condition; the start arrow makes that stage the first one */
export const moveArrow = (quest: DesignedQuest, edgeId: string, node: string) => {
  const design = quest.verdia;
  const edge = questGraphEdges(design).find(({ id }) => id === edgeId);
  if (!edge || edge.to === node) return;
  const target = targetFromKey(node);
  if (edge.kind === 'start') {
    const at = design.stages.findIndex((stage) => stage.key === target.to);
    if (at > 0) design.stages.unshift(...design.stages.splice(at, 1));
    return;
  }
  const stage = design.stages.find(({ key }) => key === edge.stage);
  if (!stage) return;
  if (edge.kind === 'fail') stage.failTo = target.fail ? null : target;
  else if (edge.rule !== undefined) stage.next[edge.rule] = { when: stage.next[edge.rule].when, ...target };
};

/** Left to right by distance from the start, endings and Fail on the right; a node the author dragged stays where it was put */
export const questGraphLayout = (design: StudioQuestDesign): Record<string, { x: number; y: number }> => {
  const edges = questGraphEdges(design);
  const depth: Record<string, number> = { [START_NODE]: 0 };
  const queue = [START_NODE];
  while (queue.length) {
    const from = queue.shift() as string;
    edges.filter((edge) => edge.from === from).forEach((edge) => {
      if (depth[edge.to] !== undefined) return;
      depth[edge.to] = depth[from] + 1;
      queue.push(edge.to);
    });
  }
  const stageNodes = design.stages.map((stage) => `stage:${stage.key}`);
  const deepest = Math.max(1, ...stageNodes.map((node) => depth[node] ?? 1));
  const rows: Record<number, number> = {};
  const place = (column: number) => {
    const row = rows[column] ?? 0;
    rows[column] = row + 1;
    return { x: column * COLUMN, y: row * ROW };
  };
  const layout: Record<string, { x: number; y: number }> = { [START_NODE]: place(0) };
  design.stages.forEach((stage) => {
    const node = `stage:${stage.key}`;
    const automatic = place(depth[node] ?? 1);
    layout[node] = stage.graph ?? automatic;
  });
  design.endings.forEach((ending) => {
    const automatic = place(deepest + 1);
    layout[`ending:${ending.key}`] = ending.graph ?? automatic;
  });
  layout[FAIL_NODE] = place(deepest + 1);
  return layout;
};

// ---- references by position ------------------------------------------------------------------------------------------

type Json = Record<string, unknown>;

/** Calls visit for every object inside a piece of project data */
export const walkJson = (node: unknown, visit: (node: Json) => void) => {
  if (Array.isArray(node)) return node.forEach((child) => walkJson(child, visit));
  if (!node || typeof node !== 'object') return undefined;
  visit(node as Json);
  return Object.values(node).forEach((child) => typeof child === 'object' && walkJson(child, visit));
};

/** Names objectives by key where conditions and effects still use their position. Returns undefined when nothing changes */
export const withObjectiveKeys = <T>(entity: T, quest: string, keys: (string | undefined)[]): T | undefined => {
  let found = false;
  const matches = (node: Json) =>
    node.quest === quest &&
    !node.key &&
    typeof node.index === 'number' &&
    !!keys[node.index] &&
    (node.kind === 'objective' || (node.kind === 'quest' && (node.action === 'objective' || node.action === 'reveal')));
  walkJson(entity, (node) => (found ||= matches(node)));
  if (!found) return undefined;
  const copy = cloneEntity(entity as object) as T;
  walkJson(copy, (node) => {
    if (!matches(node)) return;
    node.key = keys[node.index as number];
    delete node.index;
  });
  return copy;
};

/** Objectives copied from another quest: story objectives stay behind (their texts and keys belong to that quest) */
export const importableObjectives = (objectives: StudioQuestObjective[]) =>
  objectives
    .filter((objective) => objective.objectiveMethodName !== 'objective_verdia')
    .map((objective) => ({ ...objective, verdia: undefined }));
