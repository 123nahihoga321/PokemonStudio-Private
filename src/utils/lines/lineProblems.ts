import { characterPortrait, type StudioCharacter } from '@modelEntities/character';
import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import type { StudioConversation } from '@modelEntities/conversation';
import type { StudioLine, StudioLineKind } from '@modelEntities/line';
import type { StudioQuest } from '@modelEntities/quest';
import { isBandOp, NO_ENTRY, type StudioCondition, type StudioConditionLeaf, type StudioMemoryKey } from '@modelEntities/worldLogic';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { conversationProblems, EMPTY_CONVERSATION, type SceneSurroundings } from '@utils/dialogue/conversationProblems';
import { memoryThing, splitLineSubject } from '@utils/memory/memoryThings';
import { walkJson } from '@utils/quests/questDesign';
import { questReferenceProblems } from '@utils/quests/questProblems';
import { missingOwner } from './lineUsage';
import { isPlayable, lineFacts } from './chooseLine';
import { expandWhen } from '@utils/memory/situations';
import { sceneAsConversation } from './lineEdits';

export type LineProblem = {
  /** absent: about the speaker as a whole */
  key?: number;
  text: string;
  /** info: works, but the author may want to know */
  level: 'warning' | 'info';
  /** the quest, stage or ending the line belongs to is gone */
  orphan?: boolean;
};
export type LineProblemContext = {
  data: WorldLogicData;
  quests: Record<string, StudioQuest>;
  characters: Record<string, StudioCharacter>;
  conversations: Record<string, StudioConversation>;
  text: (id: number) => string;
  /** what scenes written in lines can name */
  around?: SceneSurroundings;
};

const speakerSets = new WeakMap<object, Set<string>>();
const speakerSet = ({ speakers }: WorldLogicData) => {
  const known = speakerSets.get(speakers) ?? new Set(speakers.map(({ key }) => key));
  speakerSets.set(speakers, known);
  return known;
};

/** Memory questions about people, lines, maps… that do not exist. Works on anything with conditions in it */
export const memoryReferenceProblems = (entity: unknown, data: WorldLogicData): string[] => {
  const problems = new Set<string>();
  const speakers = speakerSet(data);
  const lists: Partial<Record<string, string[]>> = { trainer: data.trainers, item: data.items, creature: data.creatures, quest: data.quests };
  const missing = (what: string) => problems.add(`Asks about ${what}, which does not exist.`);
  const check = ({ signal, subject, detail }: StudioMemoryKey) => {
    const kind = memoryThing(signal)?.subject;
    if (!kind || !subject) return;
    if (kind === 'character' && !speakers.has(subject)) missing(`character ${subject}`);
    else if (kind === 'type' && !speakers.has(`@${subject}`)) missing(`background type ${subject}`);
    else if (kind === 'speaker' && !speakers.has(subject)) missing(subject);
    else if (kind === 'map' && !data.maps.some((map) => String(map.id) === subject)) missing(`map ${subject}`);
    else if (kind === 'place' && !data.places.some((place) => place.id === subject)) missing(`the spot or area ${subject}`);
    else if (kind === 'line') {
      const [speaker, key] = splitLineSubject(subject);
      if (!speakers.has(speaker) || (key && !data.lines(speaker).some((line) => String(line.key) === key))) missing(`line ${key} of ${speaker}`);
    } else if (kind === 'scene') {
      if (!data.options(subject).length) missing(`a choice in ${subject}`);
      else if (detail && !data.options(subject).some((option) => option.id === detail)) missing(`option ${detail} of ${subject}`);
    } else if (kind === 'fact' && !data.row(Number(subject))) missing('a fact');
    else if (lists[kind] && !lists[kind]?.includes(subject)) missing(`${kind === 'creature' ? 'Pokémon' : kind} ${subject}`);
  };
  walkJson(entity, (node) => {
    if (node.kind === 'situation' && !data.row(Number(node.uid))) problems.add('Asks about a situation that does not exist: it is false.');
    if (node.kind === 'fact') {
      if (Number(node.uid) !== NO_ENTRY && !data.row(Number(node.uid))) problems.add(`${'do' in node ? 'Changes' : 'Asks about'} a fact that does not exist: ${'do' in node ? 'nothing happens' : 'it is false'}.`);
      if (typeof node.who === 'string' && node.who !== 'this' && !speakers.has(node.who)) problems.add(`A fact is about ${node.who}, who does not exist.`);
    }
    if (node.kind === 'inside' && typeof node.place === 'string' && node.place && !data.places.some(({ id }) => id === node.place)) missing(`the spot or area ${node.place}`);
    if (node.kind === 'whereabouts') {
      if (typeof node.who === 'string' && node.who !== 'this' && !speakers.has(node.who)) problems.add(`Asks where ${node.who} is, who does not exist.`);
      if (node.at === 'place' && typeof node.place === 'string' && node.place && !data.places.some(({ id }) => id === node.place)) missing(`the spot or area ${node.place}`);
      if (node.at === 'map' && typeof node.map === 'number' && !data.maps.some(({ id }) => id === node.map)) missing(`map ${node.map}`);
    }
    if ((node.kind === 'with_player' || node.kind === 'companion') && typeof node.who === 'string' && node.who !== 'this' && !speakers.has(node.who))
      problems.add(`${node.kind === 'companion' ? 'Lets' : 'Asks whether'} ${node.who} ${node.kind === 'companion' ? 'come along or stay behind' : 'is with the player'}, who does not exist.`);
    if (node.kind === 'state' && typeof node.op === 'string' && isBandOp(node.op)) {
      const row = data.row(Number(node.uid));
      if (!row || !data.bands(row.entry).some(({ key }) => key === node.value)) problems.add(`Asks about a band of ${row?.name ?? 'a meter'} that does not exist: it is false.`);
    }
    if (node.kind !== 'happened' || typeof node.signal !== 'string') return;
    check(node as unknown as StudioMemoryKey);
    const since = (node.window as { since?: StudioMemoryKey } | undefined)?.since;
    if (since) check(since);
  });
  return [...problems];
};

/** Questions that must all hold */
const required = (condition: StudioCondition | null): StudioConditionLeaf[] =>
  !condition || 'any' in condition || 'not' in condition ? [] : 'all' in condition ? condition.all.flatMap(required) : [condition];

/** A When that can never hold together with the stage or ending the line belongs to */
const contradictsOwner = (line: StudioLine) => {
  const { owner } = line;
  if (!owner) return false;
  return required(line.when).some((leaf) => {
    if (leaf.kind !== 'quest' || leaf.quest !== owner.quest) return false;
    if ('stage' in owner) return leaf.is === 'at_stage' ? leaf.stage !== owner.stage : leaf.is !== 'active';
    return leaf.is === 'ended_with' ? leaf.ending !== owner.ending : !['finished', 'rewarded', 'unrewarded'].includes(leaf.is);
  });
};

/** Always possible, however often it was said */
const alwaysThere = (line: StudioLine, data: WorldLogicData) => isPlayable(line) && line.repeat === 'always' && !line.owner && lineFacts(line, data) === 0 && !required(line.when).length && !(line.when && ('any' in line.when || 'not' in line.when));

const KIND_NAMES: Record<StudioLineKind, string> = { talk: 'talk line', greeting: 'greeting', bark: 'bark' };

/** What would not work, or would never be heard, explained for the author */
export const lineProblems = (speaker: StudioSpeaker, context: LineProblemContext): LineProblem[] => {
  const { data, quests, characters, conversations, text } = context;
  const problems: LineProblem[] = [];
  /** per kind, an "always first" line said every time and always fitting (nothing else is ever said), and one taking turns that always fits ("only if nothing else fits" is never said) */
  const blocker = new Map<StudioLineKind, StudioLine>();
  const turnAlways = new Map<StudioLineKind, StudioLine>();
  speaker.lines.filter((line) => alwaysThere(line, data)).forEach((line) => {
    if (line.priority === 'first' && !blocker.has(line.kind)) blocker.set(line.kind, line);
    if (line.priority === 'turns' && !turnAlways.has(line.kind)) turnAlways.set(line.kind, line);
  });
  const quote = (line: StudioLine) => `“${line.text === null ? '(scene)' : text(line.text).split('\n')[0].slice(0, 30)}”`;
  speaker.lines.forEach((line) => {
    const add = (problem: string, level: LineProblem['level'] = 'warning', orphan?: boolean) => problems.push({ key: line.key, text: problem, level, orphan });
    const words = line.text === null ? '' : text(line.text).trim();
    if (!words && (!line.scene || !isPlayable({ ...line, text: null }))) add('Nothing is said: write its text, or a scene.');
    const gone = missingOwner(line.owner, quests);
    if (gone) add(`It belongs to ${gone}, which does not exist, so it is never said.`, 'warning', true);
    else if (contradictsOwner({ ...line, when: expandWhen(line.when, data) })) add('Its When can never be true during the quest stage or ending it belongs to.');
    const first = blocker.get(line.kind);
    if (first && first !== line) add(`Never said: ${quote(first)} is always first, always fits and can be said every time.`);
    else if (line.priority === 'last' && turnAlways.has(line.kind)) add(`Never said: ${quote(turnAlways.get(line.kind) as StudioLine)} always fits, so there is always something else.`);
    if (line.wasNews) add('It was “News” without a When. It still comes before what was heard already, but no longer before other new lines. Before everything else, once: “Always first” and “only once, ever”.', 'info');
    line.wordings.forEach((wording, i) => !text(wording.text).trim() && add(`Wording ${i + 2} has no text: they would say nothing that time.`));
    if (line.when) conditionProblems(line.when, 'when').forEach((problem) => add(problem));
    effectProblems(line.then).forEach((problem) => add(problem));
    [...questReferenceProblems([line.when, line.then, line.scene], quests), ...memoryReferenceProblems([line.when, line.then, line.scene], data)].forEach((problem) => add(problem));
    if (speaker.klass === 'Character' && line.kind !== 'bark' && speaker.portraits.length)
      new Set([line.emotion, ...line.wordings.map(({ emotion }) => emotion)]).forEach((emotion) => {
        if (emotion && characterPortrait(speaker, emotion)?.emotion !== emotion) add(`No "${emotion}" portrait: ${characterPortrait(speaker, emotion) ? 'the neutral one is shown' : 'none is shown'}.`, 'info');
      });
    if (line.scene && 'conversation' in line.scene) {
      if (!line.scene.conversation) add('Pick the scene it plays.');
      else if (!conversations[line.scene.conversation]) add(`It plays ${line.scene.conversation}, which does not exist.`);
    } else if (line.scene) {
      conversationProblems(sceneAsConversation(speaker, line), characters, text, context.around ?? { conversations })
        .filter((problem) => problem.text !== EMPTY_CONVERSATION)
        .forEach((problem) => add(`Scene: ${problem.text}`));
      if (!line.scene.blocks.length) add('Its scene is empty.', words ? 'info' : 'warning');
    }
  });
  const talks = speaker.lines.filter((line) => line.kind === 'talk');
  if (talks.length && !talks.some((line) => alwaysThere(line, data))) problems.push({ text: `Sometimes nothing is said: no ${KIND_NAMES.talk} is always possible (no When, not from a quest, repeated).`, level: 'info' });
  if (speaker.lines.length && speaker.klass === 'CharacterType' && !speaker.sprites.length) problems.push({ text: `${speakerKey(speaker)} has no sprite: events of this type need one in their states.`, level: 'info' });
  return problems;
};
