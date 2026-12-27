import { characterPortrait, type StudioCharacter } from '@modelEntities/character';
import { innerLists, walkConversationBlocks, type StudioConversation, type StudioConversationBlock } from '@modelEntities/conversation';
import type { ProjectData } from '@src/GlobalStateProvider';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import { looksUnread } from './conversationScript';
import { headingWords } from './sceneRows';

export const EMPTY_CONVERSATION = 'The scene is empty.';
export type ConversationProblem = { blockId?: string; text: string };

/** What a scene can name besides characters */
export type SceneSurroundings = Partial<Pick<ProjectData, 'conversations' | 'trainers' | 'pokemon' | 'maps' | 'characterTypes'>>;

/** Does playing `from` lead back to `scene`? */
const playsAgain = (scene: string, from: string, scenes: Record<string, StudioConversation>, seen = new Set<string>()): boolean => {
  if (from === scene) return true;
  if (seen.has(from) || !scenes[from]) return false;
  seen.add(from);
  let found = false;
  walkConversationBlocks(scenes[from].blocks, (block) => (found ||= block.kind === 'scene' && !!block.scene && playsAgain(scene, block.scene, scenes, seen)));
  return found;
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
  if (conversation.character && !characters[conversation.character]) problems.push({ text: `Main character ${conversation.character} does not exist.` });

  const unreachable = (list: StudioConversationBlock[]) => {
    const stop = list.findIndex((block) => block.kind === 'end' || block.kind === 'jump');
    list.slice(stop + 1).forEach((block) => {
      if (stop >= 0 && !block.label) problems.push({ blockId: block.id, text: 'Never reached: it comes after an end or a “back to” (a heading in front of it lets the scene go there).' });
    });
  };
  unreachable(conversation.blocks);
  walkConversationBlocks(conversation.blocks, (block) => {
    const add = (problem: string) => problems.push({ blockId: block.id, text: problem });
    switch (block.kind) {
      case 'line': {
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
        if (block.do === 'cry' && !block.creature) add('Pick whose cry it is.');
        break;
      case 'picture':
        if (block.do === 'show' && !block.file) add('No picture is chosen: nothing is shown.');
        break;
      case 'bubble':
        if (block.who.startsWith('@') ? around.characterTypes && !around.characterTypes[block.who.slice(1)] : block.who !== 'this' && block.who !== 'player' && !characters[block.who])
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
      case 'scene':
        if (!block.scene) add('Pick the scene it plays.');
        else if (around.conversations && !around.conversations[block.scene]) add(`It plays ${block.scene}, which does not exist.`);
        else if (around.conversations && playsAgain(conversation.dbSymbol, block.scene, around.conversations)) add(`${block.scene} leads back to this scene: the game stops the circle.`);
        break;
      case 'wait':
      case 'screen':
      case 'end':
        break;
    }
  });
  return problems;
};
