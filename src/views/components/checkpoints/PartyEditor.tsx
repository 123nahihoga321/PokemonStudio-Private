import React, { useMemo, useState } from 'react';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import { CREATURE_NAME_TEXT_ID } from '@modelEntities/creature';
import { MOVE_NAME_TEXT_ID } from '@modelEntities/move';
import { newPartyMember, type StudioCheckpointMember } from '@modelEntities/checkpoint';
import { NO_ENTRY } from '@modelEntities/worldLogic';
import type { StudioExpandPokemonSetup } from '@modelEntities/groupEncounter';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect, type PickOption } from '@components/worldLogic/PickSelect';
import { AskRows } from '@components/worldLogic/PokemonQuestion';
import { StatePicker } from '@components/worldLogic/StatePicker';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { readText, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';

const PARTY_SIZE = 6;
const NONE = '__undef__' as DbSymbol;

const useNames = (key: 'pokemon' | 'moves', file: number): PickOption[] => {
  const [{ projectData, projectText, projectConfig }] = useGlobalState();
  const all = projectData[key];
  const language = projectConfig?.language_config?.defaultLanguage ?? 'en';
  return useMemo(
    () =>
      Object.values(all ?? {})
        .filter(({ dbSymbol }) => dbSymbol !== NONE)
        .map(({ id, dbSymbol }) => ({ id: dbSymbol as string, label: readText(projectText, language, file, id).trim() || dbSymbol }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [all, projectText, language, file],
  );
};

type Props = { party: StudioCheckpointMember[]; onChange: (party: StudioCheckpointMember[]) => void; data: WorldLogicData };

/** The player's Pokémon, in the form trainers have: what a trainer's page can say (nature, IVs…) is kept when copied from there */
export const PartyEditor = ({ party, onChange, data }: Props) => {
  const [{ projectData }] = useGlobalState();
  const creatures = useNames('pokemon', CREATURE_NAME_TEXT_ID);
  const moves = useNames('moves', MOVE_NAME_TEXT_ID);
  const change = (index: number, member: StudioCheckpointMember) => onChange(party.map((entry, i) => (i === index ? member : entry)));
  const trainers = data.trainerOptions.filter(({ id }) => projectData.trainers?.[id]?.party.length);
  return (
    <div aria-label="Party">
      {party.map((member, index) => (
        <Member key={index} member={member} creatures={creatures} moves={moves} data={data} onChange={(next) => change(index, next)} onRemove={() => onChange(party.filter((_, i) => i !== index))} />
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {party.length < PARTY_SIZE && <PickSelect label="Add a Pokémon" none="＋ Add a Pokémon…" options={creatures} value="" onChange={(specie) => specie && onChange([...party, newPartyMember(specie, levelOf(party[party.length - 1]) || 5)])} />}
        {trainers.length > 0 && (
          <PickSelect
            label="Copy a trainer's party"
            none="Copy a trainer's party…"
            options={trainers}
            value=""
            onChange={(id) => id && onChange(structuredClone(projectData.trainers[id].party.slice(0, PARTY_SIZE)))}
          />
        )}
      </div>
    </div>
  );
};

const levelOf = (member: StudioCheckpointMember | undefined) => (!member ? 0 : member.levelSetup.kind === 'fixed' ? member.levelSetup.level : member.levelSetup.level.minimumLevel);

type MemberProps = { member: StudioCheckpointMember; creatures: PickOption[]; moves: PickOption[]; data: WorldLogicData; onChange: (member: StudioCheckpointMember) => void; onRemove: () => void };

const Member = ({ member, creatures, moves, data, onChange, onRemove }: MemberProps) => {
  const setup = <T extends StudioExpandPokemonSetup['type']>(type: T) => member.expandPokemonSetup.find((entry): entry is Extract<StudioExpandPokemonSetup, { type: T }> => entry.type === type);
  const put = (type: StudioExpandPokemonSetup['type'], entry: StudioExpandPokemonSetup | undefined) => {
    const others = member.expandPokemonSetup.filter((other) => other.type !== type);
    onChange({ ...member, expandPokemonSetup: entry ? [...others, entry] : others });
  };
  const known = (setup('moves')?.value ?? []).filter((move) => move !== NONE);
  const setMoves = (list: DbSymbol[]) => put('moves', list.length ? { type: 'moves', value: [...list, NONE, NONE, NONE, NONE].slice(0, 4) } : undefined);
  const shiny = member.shinySetup.kind === 'rate' && member.shinySetup.rate >= 1;
  const held = setup('itemHeld')?.value;
  const [open, setOpen] = useState(!!member.story?.length || member.named !== undefined);
  return (
    <div style={{ borderBottom: '1px solid var(--line)', padding: '6px 0', marginBottom: 6 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <PickSelect label="Pokémon" required options={creatures} value={member.specie} onChange={(specie) => onChange({ ...member, specie: specie as DbSymbol })} />
        <label className="muted">
          level <NumberField label="Level" value={levelOf(member)} min={1} onChange={(level) => onChange({ ...member, levelSetup: { kind: 'fixed', level: level || 1 } })} />
        </label>
        <label className="muted">
          form <NumberField label="Form" value={Math.max(0, member.form)} min={0} onChange={(form) => onChange({ ...member, form: form ?? 0 })} />
        </label>
        <label className="muted">
          <input type="checkbox" aria-label="Shiny" checked={shiny} onChange={(e) => onChange({ ...member, shinySetup: e.target.checked ? { kind: 'rate', rate: 1 } : { kind: 'automatic', rate: -1 } })} /> shiny
        </label>
        <CommitInput ariaLabel="Nickname" placeholder="nickname" value={setup('givenName')?.value ?? ''} style={{ width: 110 }} onCommit={(name) => put('givenName', name.trim() ? { type: 'givenName', value: name.trim() } : undefined)} />
        <span style={{ flex: 1 }} />
        <button type="button" className="danger" title="Remove from the party" onClick={onRemove}>
          ✕
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 4 }}>
        <PickSelect label="Held item" none="holds nothing" options={data.itemOptions} value={held === NONE ? '' : held ?? ''} onChange={(item) => put('itemHeld', item ? { type: 'itemHeld', value: item as DbSymbol } : undefined)} />
        {known.map((move, i) => (
          <PickSelect key={`${move}${i}`} label={`Move ${i + 1}`} none="(forget)" options={moves} value={move} onChange={(next) => setMoves(next ? known.map((entry, at) => (at === i ? (next as DbSymbol) : entry)) : known.filter((_, at) => at !== i))} />
        ))}
        {known.length < 4 && <PickSelect label="Add a move" none={known.length ? '＋ move…' : 'moves of its level, or pick…'} options={moves} value="" onChange={(move) => move && setMoves([...known, move as DbSymbol])} />}
        {!open && (
          <button type="button" title="How the player met it, what it lived through, how hurt it is: what a line or scene can ask about it" onClick={() => setOpen(true)}>
            ＋ its story
          </button>
        )}
      </div>
      {open && (
        <div style={{ marginTop: 4 }} aria-label="Its story">
          <div className="muted">Its story. What is not said: it joined just now, is not hurt and lived through nothing.</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <label className="muted" title="By which every When and Then finds it (World › Memory › Pokémon)">
              <input type="checkbox" aria-label="It has a name in the story" checked={member.named !== undefined} onChange={(e) => onChange({ ...member, named: e.target.checked ? data.named[0]?.entry.uid ?? NO_ENTRY : undefined })} /> in the story it is
            </label>
            {member.named !== undefined ? <StatePicker rows={data.named} types={['named']} value={member.named} onChange={(named) => onChange({ ...member, named })} /> : <span className="muted">nobody in particular</span>}
          </div>
          <AskRows story value={member.story ?? []} data={data} onChange={(story) => onChange({ ...member, story: story.length ? story : undefined })} />
        </div>
      )}
    </div>
  );
};
