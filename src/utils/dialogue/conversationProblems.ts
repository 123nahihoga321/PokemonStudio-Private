import { characterPortrait, type StudioCharacter } from '@modelEntities/character';
import { canBePart, EVERYONE, innerLists, partyCan, peopleIn, sendsChosenAway, walkConversationBlocks, type StudioConversation, type StudioConversationBlock, type StudioWalkTarget } from '@modelEntities/conversation';
import { isKnownOwn, isOwn, ownUid, OWN_PARTY } from '@modelEntities/ownPokemon';
import type { JobOf, StudioJob } from '@modelEntities/job';
import type { ProjectData } from '@src/GlobalStateProvider';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import { askProblems, asksForChosen, mayFind, saysChosen } from '@utils/memory/pokemonQuestions';
import { looksUnread } from './conversationScript';
import { sceneMoments } from './sceneMoments';
import { headingWords } from './sceneRows';

export const EMPTY_CONVERSATION = 'The scene is empty.';
export type ConversationProblem = { blockId?: string; text: string };

/** What a scene can name besides characters */
export type SceneSurroundings = Partial<Pick<ProjectData, 'conversations' | 'trainers' | 'pokemon' | 'maps' | 'mapLinks' | 'characterTypes' | 'eventPlacements' | 'events' | 'quests' | 'worldStates'>> & { /** how people are called; else by their symbol */ nameOf?: (who: string) => string };

/** Does playing `from` lead back to `scene`? */
const playsAgain = (scene: string, from: string, scenes: Record<string, StudioConversation>, seen = new Set<string>()): boolean => {
  if (from === scene) return true;
  if (seen.has(from) || !scenes[from]) return false;
  seen.add(from);
  let found = false;
  walkConversationBlocks(scenes[from].blocks, (block) => (found ||= block.kind === 'scene' && !!block.scene && playsAgain(scene, block.scene, scenes, seen)));
  return found;
};

/** Text ids a scene says */
const wordsOf = (blocks: StudioConversationBlock[]) => {
  const ids: number[] = [];
  walkConversationBlocks(blocks, (block) => {
    if (block.kind === 'line') ids.push(block.text);
    if (block.kind === 'choice') ids.push(...block.options.map((option) => option.text));
  });
  return ids;
};
/** Entries kept for each Pokémon (P1.2) */
const keptIn = (worldStates: SceneSurroundings['worldStates']) => {
  const kept = new Set(Object.values(worldStates ?? {}).flatMap(({ entries }) => entries.filter(({ scope }) => scope === 'pokemon').map(({ uid }) => uid)));
  return (uid: number) => kept.has(uid);
};
/** A scene of World › Scenes is about "the chosen one": does anything that plays it, or a question in it, find a Pokémon? A scene of a line is checked with its line */
const nobodyFindsOne = (scene: StudioConversation, text: (id: number) => string, characters: Record<string, StudioCharacter>, around: SceneSurroundings): boolean => {
  if (!asksForChosen(scene.blocks, keptIn(around.worldStates)) && !wordsOf(scene.blocks).some((id) => saysChosen(text(id)))) return false;
  if (mayFind(scene.blocks) || !around.conversations?.[scene.dbSymbol]) return false;
  const playsIt = new RegExp(`"(conversation|scene)":"${scene.dbSymbol}"`);
  const parts: unknown[] = [
    ...[...Object.values(characters), ...Object.values(around.characterTypes ?? {})].flatMap(({ lines }) => lines),
    ...Object.values(around.eventPlacements ?? {}).flatMap(({ placements }) => placements),
    ...Object.values(around.conversations),
    ...Object.values(around.events ?? {}),
    ...Object.values(around.worldStates ?? {}).flatMap(({ entries }) => entries),
  ];
  if (parts.some((part) => part !== scene && playsIt.test(JSON.stringify(part)) && mayFind(part))) return false;
  // a place to rest: whoever was chosen before the night is still the chosen one in the morning (P2)
  const jobs: StudioJob[] = [...Object.values(characters), ...Object.values(around.eventPlacements ?? {}).flatMap(({ placements }) => placements)].flatMap(({ behaviours }) => behaviours ?? []);
  return !jobs.some((job): job is JobOf<'rest'> => job.kind === 'rest' && job.after === scene.dbSymbol && mayFind(around.conversations?.[job.before]?.blocks));
};

/** What would not work or show oddly in the game (shown in the scene's Problems section) */
export const conversationProblems = (
  conversation: StudioConversation,
  characters: Record<string, StudioCharacter>,
  text: (id: number) => string,
  around: SceneSurroundings = {},
): ConversationProblem[] => {
  const problems: ConversationProblem[] = [];
  const labels = new Map<string, number>();
  walkConversationBlocks(conversation.blocks, (block) => {
    if (block.label) labels.set(block.label, (labels.get(block.label) ?? 0) + 1);
  });
  labels.forEach((count, label) => count > 1 && problems.push({ text: `The heading “${headingWords(label)}” (#${label}) is used ${count} times: “back to” goes to the first one.` }));
  if (!conversation.blocks.length) problems.push({ text: EMPTY_CONVERSATION });
  if (nobodyFindsOne(conversation, text, characters, around)) problems.push({ text: 'It is about the chosen Pokémon, but nothing that plays it asks for one: ask “A Pokémon… › one in the party” in the When of the line, or in an “if” of the scene.' });
  if (conversation.character && !characters[conversation.character]) problems.push({ text: `Main character ${conversation.character} does not exist.` });

  const unreachable = (list: StudioConversationBlock[]) => {
    const stop = list.findIndex((block) => block.kind === 'end' || block.kind === 'jump');
    list.slice(stop + 1).forEach((block) => {
      if (stop >= 0 && !block.label) problems.push({ blockId: block.id, text: 'Never reached: it comes after an end or a “back to” (a heading in front of it lets the scene go there).' });
    });
  };
  unreachable(conversation.blocks);

  const extras = conversation.cast ?? [];
  const nameOf = (who: string) => {
    if (who === 'player') return 'The player';
    if (who === 'this') return 'This person';
    if (who.startsWith('+')) return extras.find(({ key }) => `+${key}` === who)?.name ?? who.slice(1);
    return around.nameOf?.(who) ?? who;
  };
  /** A name in the story a step or a speaker is about (P2) */
  const namesExist = (who: string) => {
    const uid = ownUid(who);
    return uid === undefined || !around.worldStates || Object.values(around.worldStates).some(({ entries }) => entries.some((entry) => entry.uid === uid && entry.type === 'named'));
  };
  const exists = (who: string) => {
    if (who === 'this' || who === 'player' || who === EVERYONE || !who) return true;
    if (who.startsWith('+')) return extras.some(({ key }) => `+${key}` === who);
    if (isOwn(who)) return isKnownOwn(who) && namesExist(who);
    return who.startsWith('@') ? !around.characterTypes || !!around.characterTypes[who.slice(1)] : !!characters[who];
  };
  const place = (to: StudioWalkTarget | null, add: (problem: string) => void) => {
    if (to?.kind === 'place' && around.maps && !Object.values(around.maps).some((map) => map.id === to.at.map)) add('The place is on a map that does not exist.');
  };
  const used = new Set<string>();
  walkConversationBlocks(conversation.blocks, (block) => {
    const add = (problem: string) => problems.push({ blockId: block.id, text: problem });
    [...new Set(peopleIn(block))].forEach((who) => {
      used.add(who);
      if (isOwn(who) && !exists(who)) add('It is about a name in the story that does not exist: the game leaves the step out.');
      else if (block.kind !== 'bubble' && !exists(who)) add(who.startsWith('+') ? `“${who.slice(1)}” is not in this scene: pick somebody, or make them again.` : `${who} does not exist.`);
    });
    if (peopleIn(block).includes(OWN_PARTY) && !(partyCan(block) && 'who' in block && block.who === OWN_PARTY)) add('The whole party cannot do this at once: pick one of them, or use “The party gathers”.');
    switch (block.kind) {
      case 'line': {
        if (block.speaker.type === 'pokemon' && !namesExist(`pokemon:${block.speaker.pokemon ?? ''}`)) add('It is said by a name in the story that does not exist.');
        if (!text(block.text).trim()) add('A line has no text.');
        else if (looksUnread(text(block.text))) add('This looks like a command that could not be read: the game would say it like this.');
        if (block.speaker.type === 'character') {
          const character = characters[block.speaker.character ?? ''];
          if (!character) add(`Speaker ${block.speaker.character || '(none)'} is not in the Characters database.`);
          else if (character.portraits.length && !characterPortrait(character, block.emotion))
            add(`${block.speaker.character} has no "${block.emotion}" or neutral portrait: no portrait is shown.`);
          else if (block.emotion && !character.portraits.some((p) => p.emotion === block.emotion) && character.portraits.length)
            add(`${block.speaker.character} has no "${block.emotion}" portrait: the neutral one is shown.`);
        }
        // text 0 of a background type's file is its own name, which may be blank on purpose
        if (block.speaker.type === 'name' && block.speaker.nameText !== 0 && !text(block.speaker.nameText ?? 0).trim()) add('A speaker name is empty.');
        if (block.condition) conditionProblems(block.condition, 'line condition').forEach(add);
        effectProblems(block.effects).forEach(add);
        break;
      }
      case 'choice':
        if (!block.options.length) add('A question has no answer.');
        block.options.forEach((option, i) => {
          if (!text(option.text).trim()) add(`Answer ${i + 1} has no text.`);
          else if (looksUnread(text(option.text))) add(`Answer ${i + 1} has something in brackets that could not be read: the game would show it like this.`);
          if (option.condition) conditionProblems(option.condition, `answer ${i + 1} condition`).forEach(add);
          effectProblems(option.effects).forEach(add);
          unreachable(option.blocks);
        });
        if (block.cancel !== undefined && block.cancel >= block.options.length) add('The answer for the cancel key does not exist.');
        break;
      case 'branch':
        conditionProblems(block.condition, 'branch condition').forEach(add);
        unreachable(block.then);
        unreachable(block.else);
        break;
      case 'effects':
        effectProblems(block.effects).forEach(add);
        break;
      case 'jump':
        if (!block.target) add('Pick the heading it goes back to.');
        else if (!labels.has(block.target)) add(`Back to #${block.target}, which does not exist: the scene ends there.`);
        break;
      case 'sound':
        if (block.do === 'play' && !block.file) add('No file is chosen: nothing is heard.');
        if (block.do === 'cry' && !block.creature && !block.who) add('Pick whose cry it is.');
        if (block.do === 'cry' && block.who && !namesExist(block.who)) add('It is the cry of a name in the story that does not exist.');
        break;
      case 'picture':
        if (block.do === 'show' && !block.file) add('No picture is chosen: nothing is shown.');
        break;
      case 'bubble':
        if (!isOwn(block.who) && !exists(block.who))
          add(`The bubble is over ${block.who}, who does not exist.`);
        break;
      case 'go_to':
        if (!block.to) add('Choose where the player goes.');
        else if (around.maps && !Object.values(around.maps).some((map) => map.id === block.to?.map)) add('It goes to a map that does not exist.');
        break;
      case 'battle': {
        const [who, all, what] = block.with === 'trainer' ? ([block.trainer, around.trainers, 'trainer'] as const) : ([block.creature, around.pokemon, 'Pokémon'] as const);
        if (!who) add(`Pick the ${what} of the battle.`);
        else if (all && !(who in all)) add(`The ${what} ${who} does not exist: there is no battle.`);
        innerLists(block).forEach(unreachable);
        break;
      }
      case 'choose_pokemon':
        askProblems(block.asks).forEach((problem) => add(`which Pokémon: ${problem}`));
        if (block.refuse !== null && looksUnread(text(block.refuse))) add('What is said about one that does not fit has something in brackets that could not be read.');
        if (block.notLast === false && sendsChosenAway(conversation.blocks)) add('The scene sends the chosen one away, but it may be the last one that can fight: then it stays. Tick “not the last one that can fight”.');
        if (!block.canCancel && block.cancelled.length) add('What follows “changed their mind” never happens: the player has to choose.');
        innerLists(block).forEach(unreachable);
        break;
      case 'scene':
        if (!block.scene) add('Pick the scene it plays.');
        else if (around.conversations && !around.conversations[block.scene]) add(`It plays ${block.scene}, which does not exist.`);
        else if (around.conversations && playsAgain(conversation.dbSymbol, block.scene, around.conversations)) add(`${block.scene} leads back to this scene: the game stops the circle.`);
        break;
      case 'walk':
        if (!block.to) add('Choose where they walk to.');
        else if (block.to.kind === 'out' && block.who === 'player') add('The player cannot leave the picture: take them somewhere with “Go to”.');
        else if ('who' in block.to && block.to.who === block.who) add('They cannot walk to themselves.');
        place(block.to, add);
        break;
      case 'person':
        if (block.do === 'appear' && !block.to) add('Choose where they appear.');
        if (block.do === 'appear') place(block.to, add);
        break;
      case 'camera':
        if (block.do !== 'back' && !block.to) add(block.do === 'follow' ? 'Choose whom the camera follows.' : 'Choose what the camera looks at.');
        if (block.do !== 'back') place(block.to, add);
        break;
      case 'gather':
        if (!block.around) add('Choose where the party gathers.');
        else place(block.around, add);
        break;
      case 'elsewhere':
        if (block.do === 'back') break;
        if (!block.to) add('Choose which place is shown.');
        else if (around.maps && !Object.values(around.maps).some((map) => map.id === block.to?.map)) add('It shows a map that does not exist.');
        break;
      case 'pose':
        if (block.do === 'take' && !block.picture) add('No picture is chosen for the pose: the step is left out.');
        break;
      case 'together':
        if (!block.blocks.length) add('Nothing is in it yet: drop steps on it, or add some to its timeline.');
        block.blocks.forEach((part) => !canBePart(part) && problems.push({ blockId: part.id, text: 'This cannot happen at the same time as something else: the game leaves it out. Put it before or after “at the same time”.' }));
        break;
      case 'wait':
      case 'screen':
      case 'turn':
      case 'hop':
      case 'end':
        break;
    }
  });
  extras.forEach(({ key, name, look }) => {
    const missing = 'type' in look ? !look.type || (around.characterTypes && !around.characterTypes[look.type]) : 'creature' in look ? !look.creature || (around.pokemon && !(look.creature in around.pokemon)) : !look.picture;
    if (missing) problems.push({ text: `${name}, who is only in this scene, has no look yet.` });
    if (!used.has(`+${key}`)) problems.push({ text: `${name} is only in this scene, but in none of its steps.` });
  });
  sceneMoments(conversation, { ...around, characters }, nameOf).forEach(({ problem }, blockId) => problem && problems.push({ blockId, text: problem }));
  return problems;
};
