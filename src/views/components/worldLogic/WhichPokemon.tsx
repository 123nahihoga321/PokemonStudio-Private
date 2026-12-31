import React from 'react';
import { namedUid, namedWho, type StudioNamedWho } from '@modelEntities/pokemonAsk';
import { NO_ENTRY } from '@modelEntities/worldLogic';
import { StatePicker } from './StatePicker';
import type { WorldLogicData } from './worldLogicData';

type Props<T extends string> = {
  label: string;
  /** who can be meant besides one with a name, in this order */
  options: [T, string][];
  value: T | StudioNamedWho;
  onChange: (who: T | StudioNamedWho) => void;
  data: WorldLogicData;
};

/** Which Pokémon something is about: one of the party, the chosen one, or the one with a name in the story (P1.3), which can be made on the spot */
export const WhichPokemon = <T extends string>({ label, options, value, onChange, data }: Props<T>) => {
  const name = namedUid(value);
  return (
    <>
      <select aria-label={label} value={name === undefined ? value : 'named'} onChange={(e) => onChange(e.target.value === 'named' ? namedWho(data.named[0]?.entry.uid ?? NO_ENTRY) : (e.target.value as T))}>
        {options.map(([who, words]) => (
          <option key={who} value={who}>
            {words}
          </option>
        ))}
        <option value="named">the one called… in the story</option>
      </select>
      {name !== undefined && <StatePicker rows={data.named} types={['named']} value={name} onChange={(uid) => onChange(namedWho(uid))} />}
    </>
  );
};
