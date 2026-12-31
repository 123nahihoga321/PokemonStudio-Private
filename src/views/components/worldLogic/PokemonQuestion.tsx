import React, { createContext, useContext } from 'react';
import {
  canBeNot, COMPARE_OPS, LIVED_KINDS, MET_STATES, MET_WAYS, POKEMON_COUNTS, POKEMON_WHO, STORY_KINDS, type StudioLivedKind, type StudioPokemonAsk, type StudioPokemonAskKind, type StudioPokemonWho,
} from '@modelEntities/pokemonAsk';
import { isBandOp, NO_ENTRY } from '@modelEntities/worldLogic';
import { COUNT_LABELS, HEALTH_LABELS, LIVED_LABELS, MET_LABELS, MET_STATE_LABELS, newAsk, questionOf, WHO_LABELS, type PokemonLeaf } from '@utils/memory/pokemonQuestions';
import { NumberField, StateValueInput } from './fields';
import { PersonSelect } from './FactFields';
import { PickSelect } from './PickSelect';
import { StatePicker } from './StatePicker';
import { freshValueQuestion, OpSelect } from './ValueQuestion';
import type { WorldLogicData } from './worldLogicData';

// "A Pokémon…" (P1.2), read as a sentence: "[one in the party] [is] [Magikarp] or what it evolves into, and [was] [barely alive] when it was caught".
// The same rows say what is true of a Pokémon in a checkpoint.

/** Where no Pokémon can have been chosen before (a situation, a checkpoint) "the chosen one" is not offered */
export const NobodyChosen = createContext(false);

const GROUPS: [string, StudioPokemonAskKind[]][] = [
  ['What it is', ['species', 'type', 'level', 'move', 'item']],
  ['How it is now', ['health', 'friendship']],
  ['How you met', ['met', 'met_at', 'met_from', 'met_state']],
  ['Its life with you', ['lived', 'used', 'days']],
  ['Kept for each Pokémon', ['state']],
];
const KIND_LABELS: Record<StudioPokemonAskKind, string> = {
  species: 'species', type: 'type', level: 'level', move: 'a move', item: 'what it holds', health: 'health', friendship: 'friendship', met: 'how you met', met_at: 'where you met', met_from: 'from whom it came',
  met_state: 'how hurt when caught', lived: 'what it lived through', used: 'how it was used', days: 'days with you', state: 'a value of its own',
};
/** Yes and no of a row, so that it reads as a sentence */
const VERBS: Partial<Record<StudioPokemonAskKind, [string, string]>> = {
  species: ['is', 'is not'], type: ['is', 'is not'], move: ['knows', 'does not know'], item: ['holds', 'does not hold'], health: ['is', 'is not'], met: ['was', 'was not'], met_at: ['joined at', 'did not join at'],
  met_from: ['came from', 'did not come from'], met_state: ['was', 'was not'], lived: ['lived through', 'did not live through'],
};

type RowProps = { value: StudioPokemonAsk; onChange: (ask: StudioPokemonAsk) => void; onRemove?: () => void; data: WorldLogicData; /** it says what is so, instead of asking */ story?: boolean };

const Choice = <T extends string>({ label, options, value, onChange }: { label: string; options: Record<T, string>; value: T; onChange: (value: T) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
    {(Object.entries(options) as [T, string][]).map(([id, words]) => (
      <option key={id} value={id}>
        {words}
      </option>
    ))}
  </select>
);
const pickFrom = <T extends string>(ids: readonly T[], labels: Record<T, string>) => Object.fromEntries(ids.map((id) => [id, labels[id]])) as Record<T, string>;

const KindSelect = ({ value, onChange, story, label = 'What is asked' }: { value: StudioPokemonAskKind | ''; onChange: (kind: StudioPokemonAskKind) => void; story?: boolean; label?: string }) => (
  <select aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value as StudioPokemonAskKind)}>
    {!value && <option value="">{story ? '＋ what is true of it…' : '＋ and it…'}</option>}
    {GROUPS.map(([title, kinds]) => {
      const shown = story ? kinds.filter((kind) => STORY_KINDS.includes(kind)) : kinds;
      return shown.length ? (
        <optgroup key={title} label={title}>
          {shown.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </optgroup>
      ) : null;
    })}
  </select>
);

/** One thing asked about (or said of) a Pokémon */
export const AskRow = ({ value, onChange, onRemove, data, story }: RowProps) => {
  const verbs = VERBS[value.ask];
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '2px 0' }} data-ask={value.ask}>
      <KindSelect value={value.ask} onChange={(kind) => onChange(story ? asStory(newAsk(kind)) : newAsk(kind))} story={story} />
      {verbs && !story && canBeNot(value) && (
        <select aria-label="Is it so" value={value.no ? 'no' : 'yes'} onChange={(e) => onChange({ ...value, no: e.target.value === 'no' || undefined })}>
          <option value="yes">{verbs[0]}</option>
          <option value="no">{verbs[1]}</option>
        </select>
      )}
      {verbs && story && <span className="muted">{verbs[0]}</span>}
      <AskFields value={value} onChange={onChange} data={data} story={story} />
      {onRemove && (
        <button type="button" className="danger" title={story ? 'Not said any more' : 'Do not ask this'} onClick={onRemove}>
          ✕
        </button>
      )}
    </div>
  );
};

/** What is said of a Pokémon is exactly so */
const asStory = (ask: StudioPokemonAsk): StudioPokemonAsk => ('op' in ask && ask.ask !== 'state' ? { ...ask, op: 'eq' } : ask);

const Compared = ({ value, onChange, label, story, max }: { value: Extract<StudioPokemonAsk, { ask: 'level' | 'friendship' | 'used' | 'days' }>; onChange: RowProps['onChange']; label: string; story?: boolean; max?: number }) => (
  <>
    {story ? <span className="muted">is</span> : <OpSelect value={value.op} ops={COMPARE_OPS} onChange={(op) => onChange({ ...value, op })} />}
    <NumberField label={label} value={value.value} min={0} max={max} onChange={(number) => onChange({ ...value, value: number ?? 0 })} />
  </>
);

const AskFields = ({ value, onChange, data, story }: Omit<RowProps, 'onRemove'>) => {
  switch (value.ask) {
    case 'species':
      return (
        <>
          <PickSelect label="Pokémon" required options={data.creatureOptions ?? []} value={value.pokemon} onChange={(pokemon) => onChange({ ...value, pokemon })} />
          <label title="Gyarados counts when Magikarp is asked for">
            <input type="checkbox" checked={!!value.family} onChange={(e) => onChange({ ask: 'species', pokemon: value.pokemon, no: value.no, family: e.target.checked || undefined })} /> or what it evolves into
          </label>
          {!value.family && (
            <label className="muted">
              form <NumberField label="Form (empty = any)" value={value.form} min={0} optional onChange={(form) => onChange({ ...value, form })} />
            </label>
          )}
        </>
      );
    case 'type':
      return (
        <>
          of the type <PickSelect label="Type" required options={data.typeOptions ?? []} value={value.type} onChange={(type) => onChange({ ...value, type })} />
        </>
      );
    case 'level':
      return <Compared value={value} onChange={onChange} label="Level" story={story} />;
    case 'move':
      return <PickSelect label="Move" required options={data.moveOptions ?? []} value={value.move} onChange={(move) => onChange({ ...value, move })} />;
    case 'item':
      return <PickSelect label="Held item" none="anything" options={data.itemOptions} value={value.item} onChange={(item) => onChange({ ...value, item })} />;
    case 'health':
      return <Choice label="Health" options={HEALTH_LABELS} value={value.is} onChange={(is) => onChange({ ...value, is })} />;
    case 'friendship':
      return (
        <>
          <Compared value={value} onChange={onChange} label="Friendship" story={story} max={255} />
          <span className="muted">of 255</span>
        </>
      );
    case 'met':
      return <Choice label="How you met" options={pickFrom(MET_WAYS, MET_LABELS)} value={value.how} onChange={(how) => onChange({ ...value, how })} />;
    case 'met_at':
      return <PickSelect label="Where you met" required options={data.zoneOptions ?? []} value={value.place} onChange={(place) => onChange({ ...value, place })} />;
    case 'met_from':
      return <PersonSelect label="From whom" none="pick who…" value={value.who} onChange={(who) => onChange({ ...value, who })} data={data} />;
    case 'met_state':
      return (
        <>
          <Choice label="How hurt" options={pickFrom(MET_STATES, MET_STATE_LABELS)} value={value.is} onChange={(is) => onChange({ ...value, is })} /> <span className="muted">when it was caught</span>
        </>
      );
    case 'lived':
      return <Lived value={value} onChange={onChange} data={data} />;
    case 'used':
      return (
        <>
          <Choice label="What is counted" options={pickFrom(POKEMON_COUNTS, COUNT_LABELS)} value={value.count} onChange={(count) => onChange({ ...value, count })} />
          <Compared value={value} onChange={onChange} label="How many" story={story} />
        </>
      );
    case 'days':
      return <Compared value={value} onChange={onChange} label="Days with you" story={story} />;
    case 'state':
      return <OwnValue value={value} onChange={onChange} data={data} story={story} />;
  }
};

/** A moment of the game's, or one of the author's */
const Lived = ({ value, onChange, data }: { value: Extract<StudioPokemonAsk, { ask: 'lived' }>; onChange: RowProps['onChange']; data: WorldLogicData }) => {
  const own = typeof value.moment === 'number';
  const fought = value.moment === 'beat' || value.moment === 'fell';
  return (
    <>
      <select
        aria-label="Which moment"
        value={own ? 'own' : value.moment}
        onChange={(e) => onChange({ ask: 'lived', no: value.no, moment: e.target.value === 'own' ? NO_ENTRY : (e.target.value as StudioLivedKind) })}
      >
        <optgroup label="Of your story">
          <option value="own">a moment of yours…</option>
        </optgroup>
        <optgroup label="What the game notes">
          {LIVED_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {LIVED_LABELS[kind]}
            </option>
          ))}
        </optgroup>
      </select>
      {own && <StatePicker rows={data.moments} types={['moment']} value={value.moment as number} onChange={(uid) => onChange({ ...value, moment: uid })} />}
      {fought && (
        <PickSelect
          label="Whom it fought"
          none="anybody who matters"
          options={[...data.speakers.filter(({ key }) => !key.startsWith('@')).map(({ key, name }) => ({ id: key, label: name })), ...data.trainerOptions.map(({ id, label }) => ({ id: `trainer:${id}`, label: `${label} (trainer)` }))]}
          value={value.who ?? ''}
          onChange={(who) => onChange({ ...value, who: who || undefined })}
        />
      )}
    </>
  );
};

/** Something of Memory that is kept for each Pokémon */
const OwnValue = ({ value, onChange, data, story }: { value: Extract<StudioPokemonAsk, { ask: 'state' }>; onChange: RowProps['onChange']; data: WorldLogicData; story?: boolean }) => {
  const row = data.row(value.uid);
  const fresh = (uid: number, entry = row?.entry) => {
    const { op, value: first } = freshValueQuestion(entry);
    return { ask: 'state' as const, uid, op: story && !isBandOp(op) && op !== 'is' ? ('eq' as const) : op, value: first };
  };
  return (
    <>
      <StatePicker rows={data.rows} kept="pokemon" value={value.uid} onChange={(uid, entry) => onChange(fresh(uid, entry))} />
      {row && !(story && !isBandOp(value.op)) && <OpSelect entry={row.entry} bands={data.bands(row.entry)} value={value.op} band={value.value} only={story ? ['band_is'] : undefined} onChange={(op, first) => onChange({ ...value, op, value: first ?? value.value })} onBand={(band) => onChange({ ...value, value: band })} />}
      {row && story && !isBandOp(value.op) && <span className="muted">is</span>}
      {row && !isBandOp(value.op) && <StateValueInput entry={row.entry} value={value.value} multiple={value.op === 'in'} onChange={(next) => onChange({ ...value, value: next })} />}
    </>
  );
};

/** Rows with their "＋" */
export const AskRows = ({ value, onChange, data, story }: { value: StudioPokemonAsk[]; onChange: (asks: StudioPokemonAsk[]) => void; data: WorldLogicData; story?: boolean }) => (
  <div>
    {value.map((ask, i) => (
      <div key={i} style={{ display: 'flex', gap: 6 }}>
        <span className="muted" style={{ width: 26, textAlign: 'right', paddingTop: 5 }}>
          {i ? 'and' : ''}
        </span>
        <AskRow value={ask} data={data} story={story} onChange={(next) => onChange(value.map((one, j) => (j === i ? next : one)))} onRemove={story || value.length > 1 ? () => onChange(value.filter((_, j) => j !== i)) : undefined} />
      </div>
    ))}
    <div style={{ paddingLeft: 32, paddingTop: 2 }}>
      <KindSelect label={story ? 'Say something of it' : 'Ask more about it'} value="" story={story} onChange={(kind) => onChange([...value, story ? asStory(newAsk(kind)) : newAsk(kind)])} />
    </div>
  </div>
);

/** The question in a When. Every row is about the same Pokémon */
export const PokemonQuestion = ({ value, onChange, data }: { value: PokemonLeaf; onChange: (value: PokemonLeaf) => void; data: WorldLogicData }) => {
  const nobody = useContext(NobodyChosen);
  const { who, asks } = questionOf(value);
  const set = (next: { who?: StudioPokemonWho; asks?: StudioPokemonAsk[] }) => onChange({ kind: 'pokemon', who, asks, ...next });
  return (
    <>
      <select aria-label="Which Pokémon" value={who} onChange={(e) => set({ who: e.target.value as StudioPokemonWho })}>
        {POKEMON_WHO.filter((one) => one !== 'chosen' || !nobody || who === 'chosen').map((one) => (
          <option key={one} value={one}>
            {WHO_LABELS[one]}
          </option>
        ))}
      </select>
      <span className="muted">
        {who === 'one' || who === 'first' ? 'becomes the chosen one: {chosen} in texts is its name' : who === 'chosen' ? 'the one a When found last' : 'eggs do not count'}
      </span>
      {/* below the first line, which ends with the ✕ of the whole question */}
      <div style={{ width: '100%', order: 1 }} aria-label="What is asked about it">
        <AskRows value={asks} onChange={(next) => set({ asks: next })} data={data} />
      </div>
    </>
  );
};
