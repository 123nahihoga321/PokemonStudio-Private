import React from 'react';
import { namedUid, namedWho } from '@modelEntities/pokemonAsk';
import { FOR_EVERYBODY, NO_ENTRY, ONLY_NAMED, type StudioEffect, type StudioMomentFor, type StudioPokemonChange } from '@modelEntities/worldLogic';
import { WHO_LABELS } from '@utils/memory/pokemonQuestions';
import { NumberField } from './fields';
import { PickSelect } from './PickSelect';
import { StatePicker } from './StatePicker';
import { WhichPokemon } from './WhichPokemon';
import type { WorldLogicData } from './worldLogicData';
import { CommitInput } from './WorldShell';

// "Change a Pokémon" (P1.3), read as a sentence: "[the chosen one] [is hurt] by [40] % of its full health"

type Change = Extract<StudioEffect, { kind: 'change_pokemon' }>;
type Props = { value: Change; onChange: (value: StudioEffect) => void; data: WorldLogicData; /** nobody talks when it happens: nothing can be shown or asked */ silent?: boolean };

const GROUPS: [string, [StudioPokemonChange, string][]][] = [
  ['How it is', [['heal', 'is healed'], ['hurt', 'is hurt'], ['friendship', 'gains or loses friendship']]],
  ['What it can do', [['exp', 'gains experience or levels'], ['learn', 'learns a move'], ['forget', 'forgets a move']]],
  ['What it has', [['get_item', 'gets an item to hold'], ['give_item', 'gives you what it holds'], ['nickname', 'gets a nickname'], ['name', 'gets a name in the story']]],
  ['Leaving', [['away', 'goes away, and can come back'], ['back', 'comes back'], ['leave', 'leaves for good']]],
];
/** Fields a change begins with; those of another one are gone */
const fresh = (change: StudioPokemonChange): Partial<Change> =>
  ({ hurt: { percent: 25 }, friendship: { amount: 20 }, exp: { amount: 1, unit: 'level' as const }, learn: { move: '' }, forget: { move: '' }, get_item: { item: '' }, name: { name: NO_ENTRY } } as Partial<Record<StudioPokemonChange, Partial<Change>>>)[change] ?? {};
/** Everybody cannot learn or leave at once, and only one with a name can be away */
const whoFits = (who: StudioMomentFor, change: StudioPokemonChange, data: WorldLogicData): StudioMomentFor => {
  if (ONLY_NAMED.includes(change) && namedUid(who) === undefined) return namedWho(data.named[0]?.entry.uid ?? NO_ENTRY);
  return who === 'party' && !FOR_EVERYBODY.includes(change) ? 'chosen' : who;
};
const optionsFor = (change: StudioPokemonChange) => {
  const all: ['party' | 'first' | 'chosen', string][] = [['chosen', WHO_LABELS.chosen], ['party', WHO_LABELS.all], ['first', WHO_LABELS.first]];
  return ONLY_NAMED.includes(change) ? [] : FOR_EVERYBODY.includes(change) ? all : all.filter(([who]) => who !== 'party');
};

export const PokemonChange = ({ value, onChange, data, silent }: Props) => {
  const set = (patch: Partial<Change>) => onChange({ ...value, ...patch });
  return (
    <>
      <WhichPokemon label="Which Pokémon changes" options={optionsFor(value.do)} value={value.who} onChange={(who) => set({ who })} data={data} />
      <select
        aria-label="What happens to it"
        value={value.do}
        onChange={(e) => {
          const change = e.target.value as StudioPokemonChange;
          onChange({ kind: 'change_pokemon', who: whoFits(value.who, change, data), do: change, ...fresh(change) });
        }}
      >
        {GROUPS.map(([title, changes]) => (
          <optgroup key={title} label={title}>
            {changes.map(([change, words]) => (
              <option key={change} value={change}>
                {words}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <Fields value={value} set={set} data={data} silent={silent} />
    </>
  );
};

const Hint = ({ children }: { children: React.ReactNode }) => <span className="muted">{children}</span>;

const Fields = ({ value, set, data, silent }: { value: Change; set: (patch: Partial<Change>) => void; data: WorldLogicData; silent?: boolean }) => {
  switch (value.do) {
    case 'heal':
      return <Hint>health, state and moves, also one that has fallen</Hint>;
    case 'hurt':
      return (
        <>
          by <NumberField label="Percent of its health" value={value.percent ?? 25} min={1} max={100} onChange={(percent) => set({ percent: percent ?? 1 })} /> % of its full health
          <label className="muted" title="Off: 1 HP is always left. The last one that can fight never falls of it">
            <input type="checkbox" checked={!!value.fall} onChange={(e) => set({ fall: e.target.checked || undefined })} /> it may fall
          </label>
        </>
      );
    case 'friendship':
      return (
        <>
          <NumberField label="Friendship (negative takes)" value={value.amount ?? 0} min={-255} max={255} onChange={(amount) => set({ amount: amount ?? 0 })} />
          <Hint>it goes from 0 to 255; less than 0 takes some away</Hint>
        </>
      );
    case 'exp':
      return (
        <>
          <NumberField label="How much" value={value.amount ?? 1} min={1} max={2_000_000} onChange={(amount) => set({ amount: amount ?? 1 })} />
          <select aria-label="Experience or levels" value={value.unit ?? 'exp'} onChange={(e) => set({ unit: e.target.value === 'level' ? 'level' : undefined })}>
            <option value="level">levels</option>
            <option value="exp">experience</option>
          </select>
          <Hint>{silent ? 'without a message' : 'a new level is told in a box'}; it evolves the next time it would anyway</Hint>
        </>
      );
    case 'learn':
    case 'forget':
      return (
        <>
          <PickSelect label="Move" required options={data.moveOptions ?? []} value={value.move ?? ''} onChange={(move) => set({ move })} />
          <Hint>{value.do === 'forget' ? 'never its only one' : silent ? 'with four moves already it can be reminded of it' : 'with four moves already the game asks which one it forgets'}</Hint>
        </>
      );
    case 'get_item':
      return (
        <>
          <PickSelect label="Item" required options={data.itemOptions} value={value.item ?? ''} onChange={(item) => set({ item })} />
          <Hint>what it held goes to the bag</Hint>
        </>
      );
    case 'give_item':
      return <Hint>it goes to the bag; nothing happens if it holds nothing</Hint>;
    case 'nickname':
      return (
        <>
          <CommitInput ariaLabel="Its nickname" placeholder={silent ? 'write it here' : 'empty: the player types it'} value={value.text ?? ''} style={{ width: 170 }} onCommit={(text) => set({ text: text.trim() || undefined })} />
          {silent && !value.text && <Hint>nobody can ask the player here</Hint>}
        </>
      );
    case 'name':
      return (
        <>
          <StatePicker rows={data.named} types={['named']} value={value.name} onChange={(name) => set({ name })} />
          <Hint>every When and Then finds it by this from now on; whoever had the name loses it</Hint>
        </>
      );
    case 'away':
      return <Hint>out of the party or its box, not lost. The last one that can fight stays</Hint>;
    case 'back':
      return <Hint>as it left, also after it was gone; into a box when the party is full</Hint>;
    case 'leave':
      return <Hint>nothing is asked: let the scene ask first. The last one that can fight stays</Hint>;
  }
};
