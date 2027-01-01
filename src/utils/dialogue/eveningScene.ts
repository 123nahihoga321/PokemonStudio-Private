import type { StudioConversationBlock } from '@modelEntities/conversation';
import { OWN_CHOSEN } from '@modelEntities/ownPokemon';
import type { StudioEffect } from '@modelEntities/worldLogic';
import type { ConversationIds } from './blockTree';

// “An evening at the fire” (P2): an example the author begins with. An ordinary scene made only of steps every scene has; all of it can be changed.

/** The number in Memory that says how many things there is still time for */
export const LEFT_TONIGHT = { name: 'Left to do tonight', key: 'left_to_do_tonight', folder: 'camp' };
const THINGS = 2;
const FIRE = 'the_fire';

/** @param left uid of the number */
export const eveningBlocks = (ids: ConversationIds, left: number): StudioConversationBlock[] => {
  const say = (words: string, effects: StudioEffect[] = [], label?: string): StudioConversationBlock => ({ id: ids.block(), kind: 'line', speaker: { type: 'narrator' }, emotion: '', text: ids.text(words), side: '', effects, ...(label && { label }) });
  const back = (): StudioConversationBlock => ({ id: ids.block(), kind: 'jump', target: FIRE });
  const time = { kind: 'state', uid: left, op: 'ge', value: 1 } as const;
  const spend: StudioEffect = { kind: 'add_state', uid: left, amount: -1 };
  return [
    { id: ids.block(), kind: 'effects', effects: [{ kind: 'set_state', uid: left, value: THINGS }] },
    { id: ids.block(), kind: 'gather', around: { kind: 'person', who: 'this', side: 'any' }, fallen: true },
    say('The fire crackles.', [], FIRE),
    {
      id: ids.block(),
      kind: 'choice',
      options: [
        {
          text: ids.text('Tend to one of them'),
          condition: time,
          effects: [],
          blocks: [
            {
              id: ids.block(), kind: 'choose_pokemon', asks: [], refuse: null, canCancel: true, fallen: true,
              chosen: [
                { id: ids.block(), kind: 'walk', who: OWN_CHOSEN, to: { kind: 'person', who: 'player', side: 'any' }, pace: 'walk', look: null, wait: true },
                { id: ids.block(), kind: 'bubble', who: OWN_CHOSEN, emotion: 'love', wait: true },
                { id: ids.block(), kind: 'effects', effects: [{ kind: 'change_pokemon', who: 'chosen', do: 'heal' }, spend] },
                back(),
              ],
              cancelled: [back()],
              nobody: [back()],
            },
          ],
        },
        { text: ids.text('Sit and listen'), condition: time, effects: [], blocks: [say('Nobody says anything for a while.', [spend]), back()] },
        { text: ids.text('Sleep'), effects: [], blocks: [say('Good night.')] },
      ],
      cancel: 2,
    },
  ];
};
