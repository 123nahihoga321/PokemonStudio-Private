import { characterPortrait, type StudioCharacter } from '@modelEntities/character';
import { walkConversationBlocks, type StudioConversation, type StudioConversationBlock } from '@modelEntities/conversation';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';

export const EMPTY_CONVERSATION = 'The conversation is empty.';
export type ConversationProblem = { blockId?: string; text: string };

/** What would not work or show oddly in the game (shown in the conversation's Problems section) */
export const conversationProblems = (
  conversation: StudioConversation,
  characters: Record<string, StudioCharacter>,
  text: (id: number) => string,
): ConversationProblem[] => {
  const problems: ConversationProblem[] = [];
  const labels = new Map<string, number>();
  walkConversationBlocks(conversation.blocks, (block) => {
    if (block.label) labels.set(block.label, (labels.get(block.label) ?? 0) + 1);
  });
  labels.forEach((count, label) => count > 1 && problems.push({ text: `Label #${label} is used ${count} times; jumps go to the first one.` }));
  if (!conversation.blocks.length) problems.push({ text: EMPTY_CONVERSATION });
  if (conversation.character && !characters[conversation.character]) problems.push({ text: `Main character ${conversation.character} does not exist.` });

  const unreachable = (list: StudioConversationBlock[]) => {
    const stop = list.findIndex((block) => block.kind === 'end' || block.kind === 'jump');
    list.slice(stop + 1).forEach((block) => {
      if (stop >= 0 && !block.label) problems.push({ blockId: block.id, text: 'Never reached: it comes after an end or a jump (give it a label to jump to it).' });
    });
  };
  unreachable(conversation.blocks);
  walkConversationBlocks(conversation.blocks, (block) => {
    const add = (problem: string) => problems.push({ blockId: block.id, text: problem });
    switch (block.kind) {
      case 'line': {
        if (!text(block.text).trim()) add('A line has no text.');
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
        if (!block.options.length) add('A choice has no option.');
        block.options.forEach((option, i) => {
          if (!text(option.text).trim()) add(`Option ${i + 1} has no text.`);
          if (option.condition) conditionProblems(option.condition, `option ${i + 1} condition`).forEach(add);
          effectProblems(option.effects).forEach(add);
          unreachable(option.blocks);
        });
        if (block.cancel !== undefined && block.cancel >= block.options.length) add('The cancel option does not exist.');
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
        if (!block.target) add('A jump has no label.');
        else if (!labels.has(block.target)) add(`Jump to #${block.target}, which does not exist: the conversation ends there.`);
        break;
      case 'end':
        break;
    }
  });
  return problems;
};
