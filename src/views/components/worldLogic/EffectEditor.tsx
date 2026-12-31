import React from 'react';
import { EFFECT_VALIDATOR, newEffect, NO_ENTRY, QUEST_EFFECT_ACTIONS, type StudioEffect, type StudioEffectKind } from '@modelEntities/worldLogic';
import { namedUid } from '@modelEntities/pokemonAsk';
import { bandIndex, type StudioWorldStateEntry } from '@modelEntities/worldState';
import type { WorldLogicData } from './worldLogicData';
import { CharacterSelect, FactChange } from './FactFields';
import { GivePokemon, MomentChange } from './MomentFields';
import { PickSelect } from './PickSelect';
import { PokemonChange } from './PokemonChange';
import { StatePicker } from './StatePicker';
import { NumberField, ObjectiveSelect, OwnerInput, QuestWordSelect, StateValueInput, SymbolInput, zodProblems } from './fields';
import { firstObjective } from './ConditionEditor';

export const EFFECT_KIND_LABELS: Record<StudioEffectKind, string> = {
  set_state: 'Set a yes / no, number, meter…',
  add_state: 'Add to a number or meter',
  toggle_state: 'Switch a yes / no',
  fact: 'A fact: hear, confirm, tell',
  give_item: 'Give item',
  take_item: 'Take item',
  money: 'Give / take money',
  give_pokemon: 'Give Pokémon',
  moment: 'Pokémon: it will remember this',
  change_pokemon: 'Pokémon: something happens to it',
  quest: 'Quest',
  companion: 'Somebody comes along / stays behind',
  heal_party: 'Heal the party',
  time: 'It is … now (moves the time)',
  clock: 'Time stands still / goes on',
  badge: 'Give a badge',
  pokedex: 'Give the Pokédex',
  emit: 'Send a custom signal',
  script: 'Ruby script',
};
const QUEST_ACTION_LABELS: Record<string, string> = {
  start: 'start',
  stage: 'go to stage',
  objective: 'complete objective',
  count: 'add to a counter',
  reveal: 'reveal objective',
  finish: 'finish now',
  fail: 'fail',
  reward: 'give rewards',
  restart: 'start again',
};

const freshValue = (entry: StudioWorldStateEntry | undefined) => (entry?.type === 'text' ? '' : entry?.type === 'choice' ? entry.choices?.[0] ?? '' : entry?.type === 'number' || entry?.type === 'reference' ? 0 : true);
/** A new effect on the first thing in Memory it fits */
const freshEffect = (kind: StudioEffectKind, data: WorldLogicData): StudioEffect => {
  if (kind === 'fact' || kind === 'moment') return newEffect(kind, NO_ENTRY);
  const wanted = kind === 'add_state' ? 'number' : kind === 'toggle_state' ? 'flag' : undefined;
  const entry = data.rows.find((row) => !wanted || row.entry.type === wanted)?.entry;
  return kind === 'set_state' ? { kind, uid: entry?.uid ?? 1, value: freshValue(entry) } : newEffect(kind, entry?.uid ?? 1);
};

type Props = { value: StudioEffect[]; onChange: (value: StudioEffect[]) => void; data: WorldLogicData; /** nobody is talking when these run (a meter, a situation): gifts are always silent */ silent?: boolean };

/** Problems of each effect, numbered like the list */
export const effectProblems = (effects: StudioEffect[]): string[] =>
  effects.flatMap((effect, i) => {
    const label = `effect ${i + 1} (${EFFECT_KIND_LABELS[effect.kind] ?? effect.kind})`;
    const problems = zodProblems(EFFECT_VALIDATOR.safeParse(effect)).map((problem) => `${label}: ${problem}`);
    if ((effect.kind === 'give_item' || effect.kind === 'take_item') && !effect.item) problems.push(`${label}: pick an item`);
    if (effect.kind === 'give_pokemon' && !effect.pokemon) problems.push(`${label}: pick a Pokémon`);
    if (effect.kind === 'fact' && effect.uid === NO_ENTRY) problems.push(`${label}: pick a fact`);
    if (effect.kind === 'moment' && effect.uid === NO_ENTRY) problems.push(`${label}: pick a moment`);
    const names = [
      effect.kind === 'moment' || effect.kind === 'change_pokemon' ? namedUid(effect.who) : 'owner' in effect ? namedUid(effect.owner) : undefined,
      effect.kind === 'give_pokemon' ? effect.name : effect.kind === 'change_pokemon' && effect.do === 'name' ? effect.name ?? NO_ENTRY : undefined,
    ];
    if (names.includes(NO_ENTRY)) problems.push(`${label}: pick a name in the story`);
    if (effect.kind === 'change_pokemon') {
      if ((effect.do === 'learn' || effect.do === 'forget') && !effect.move) problems.push(`${label}: pick a move`);
      if (effect.do === 'get_item' && !effect.item) problems.push(`${label}: pick an item`);
    }
    if (effect.kind === 'quest' && !effect.quest) problems.push(`${label}: pick a quest`);
    if (effect.kind === 'quest' && effect.quest && effect.action === 'stage' && !effect.stage) problems.push(`${label}: pick a stage`);
    return problems;
  });

/** How a gift is given: with the game's jingle and message, or silently */
const Announce = ({ value, onChange }: { value: boolean; onChange: (announce: boolean) => void }) => (
  <label className="muted" title="The jingle and “obtained” message; when the bag is full the line stays available. In a quest's own changes it is always silent.">
    <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /> with jingle and message
  </label>
);

/** One effect: its kind and the fields of that kind */
export const EffectRow = ({ value, onChange, data, silent }: { value: StudioEffect; onChange: (value: StudioEffect) => void; data: WorldLogicData; silent?: boolean }) => (
  <>
    <select aria-label="Effect kind" value={value.kind} onChange={(e) => onChange(freshEffect(e.target.value as StudioEffectKind, data))}>
      {Object.entries(EFFECT_KIND_LABELS).map(([kind, label]) => (
        <option key={kind} value={kind}>
          {label}
        </option>
      ))}
    </select>
    <EffectFields value={value} onChange={onChange} data={data} silent={silent} />
  </>
);

/** An ordered list of changes to the world (state, items, money, Pokémon, quests, signals) */
export const EffectEditor = ({ value, onChange, data, silent }: Props) => {
  const set = (i: number, effect: StudioEffect) => onChange(value.map((e, j) => (j === i ? effect : e)));
  const move = (i: number, by: number) => {
    const list = [...value];
    const [effect] = list.splice(i, 1);
    list.splice(i + by, 0, effect);
    onChange(list);
  };
  const problems = effectProblems(value);
  return (
    <div>
      {!value.length && <div className="muted">No effect yet.</div>}
      {value.map((effect, i) => (
        <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '3px 0', borderBottom: '1px solid var(--line)' }}>
          <span className="muted">{i + 1}.</span>
          <EffectRow value={effect} onChange={(next) => set(i, next)} data={data} silent={silent} />
          <span style={{ marginLeft: 'auto' }}>
            <button type="button" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" title="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
              ↓
            </button>
            <button type="button" className="danger" title="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              ✕
            </button>
          </span>
        </div>
      ))}
      <select
        aria-label="Add effect"
        value=""
        style={{ marginTop: 6 }}
        onChange={(e) => e.target.value && onChange([...value, freshEffect(e.target.value as StudioEffectKind, data)])}
      >
        <option value="">＋ Add effect…</option>
        {Object.entries(EFFECT_KIND_LABELS).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
      {problems.length > 0 && (
        <div className="warn" style={{ marginTop: 6 }}>
          {problems.slice(0, 5).map((problem) => (
            <div key={problem}>⚠ {problem}</div>
          ))}
        </div>
      )}
    </div>
  );
};

/** A quest effect with only the fields its action uses */
const questEffect = (data: WorldLogicData, quest: string, action: (typeof QUEST_EFFECT_ACTIONS)[number]): StudioEffect => {
  const base = { kind: 'quest' as const, quest, action };
  if (action === 'objective' || action === 'reveal') return { ...base, ...firstObjective(data, quest) };
  if (action === 'count') return { ...base, key: data.questInfo[quest]?.objectives.find((o) => o.counter)?.key ?? '', amount: 1 };
  return base;
};

const TIME_WORDS: [string, string][] = [
  ['morning', 'morning'], ['day', 'day'], ['evening', 'evening'], ['night', 'night'], ['next_morning', 'the next morning'],
];
/** "It is … now" (H3.2a) */
const TimeChange = ({ value, onChange }: { value: string; onChange: (to: string) => void }) => {
  const hour = value.includes(':');
  return (
    <>
      it is{' '}
      <select aria-label="What time it is" value={hour ? 'hour' : value} onChange={(e) => onChange(e.target.value === 'hour' ? '18:00' : e.target.value)}>
        {TIME_WORDS.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
        <option value="hour">at …</option>
      </select>
      {hour && <input aria-label="Hour" type="time" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />} now
      <span className="muted">{value === 'next_morning' ? 'also when it is morning already' : hour ? 'tomorrow, if that is over today' : 'nothing happens if it is that already'}; days that pass count</span>
    </>
  );
};

const EffectFields = ({ value, onChange, data, silent }: { value: StudioEffect; onChange: (v: StudioEffect) => void; data: WorldLogicData; silent?: boolean }) => {
  switch (value.kind) {
    case 'set_state': {
      const row = data.row(value.uid);
      const bands = row ? data.bands(row.entry) : [];
      return (
        <>
          <StatePicker rows={data.rows} value={value.uid} onChange={(uid, entry) => onChange({ kind: 'set_state', uid, value: freshValue(entry) })} />
          to
          {bands.length > 0 && typeof value.value === 'number' && (
            <select aria-label="Band" title="Sets the number at which the band begins" value={bands[bandIndex(bands, value.value)].key} onChange={(e) => onChange({ ...value, value: bands.find(({ key }) => key === e.target.value)?.from ?? 0 })}>
              {bands.map((band) => (
                <option key={band.key} value={band.key}>
                  {band.name}
                </option>
              ))}
            </select>
          )}
          {row && <StateValueInput entry={row.entry} value={value.value} onChange={(v) => !Array.isArray(v) && onChange({ ...value, value: v })} />}
          {row && row.entry.scope !== 'global' && <OwnerInput data={data} scope={row.entry.scope} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
        </>
      );
    }
    case 'add_state': {
      const row = data.row(value.uid);
      return (
        <>
          <StatePicker rows={data.rows} types={['number']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
          <NumberField label="Amount (negative removes)" value={value.amount} onChange={(amount) => onChange({ ...value, amount: amount ?? 0 })} />
          {row && row.entry.scope !== 'global' && <OwnerInput data={data} scope={row.entry.scope} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
          {row && (row.entry.min !== undefined || row.entry.max !== undefined) && (
            <span className="muted">
              kept between {row.entry.min ?? '…'} and {row.entry.max ?? '…'}
            </span>
          )}
        </>
      );
    }
    case 'toggle_state': {
      const row = data.row(value.uid);
      return (
        <>
          <StatePicker rows={data.rows} types={['flag']} value={value.uid} onChange={(uid) => onChange({ ...value, uid })} />
          {row && row.entry.scope !== 'global' && <OwnerInput data={data} scope={row.entry.scope} value={value.owner} onChange={(owner) => onChange({ ...value, owner })} />}
        </>
      );
    }
    case 'fact':
      return <FactChange value={value} onChange={onChange} data={data} />;
    case 'give_item':
    case 'take_item':
      return (
        <>
          <PickSelect label="Item" required options={data.itemOptions} value={value.item} onChange={(item) => onChange({ ...value, item })} /> ×
          <NumberField label="Count" value={value.count} min={1} onChange={(count) => onChange({ ...value, count: count ?? 1 })} />
          {value.kind === 'give_item' && silent && <span className="muted">without a message</span>}
          {value.kind === 'give_item' && !silent && <Announce value={!!value.announce} onChange={(announce) => onChange({ ...value, announce })} />}
        </>
      );
    case 'money':
      return <NumberField label="Amount (negative takes)" value={value.amount} onChange={(amount) => onChange({ ...value, amount: amount ?? 0 })} />;
    case 'give_pokemon':
      return <GivePokemon value={value} onChange={onChange} data={data} />;
    case 'moment':
      return <MomentChange value={value} onChange={onChange} data={data} />;
    case 'change_pokemon':
      return <PokemonChange value={value} onChange={onChange} data={data} silent={silent} />;
    case 'quest':
      return (
        <>
          <select aria-label="Quest action" value={value.action} onChange={(e) => onChange(questEffect(data, value.quest, e.target.value as typeof value.action))}>
            {QUEST_EFFECT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {QUEST_ACTION_LABELS[action]}
              </option>
            ))}
          </select>
          <SymbolInput label="Quest" list={data.quests} value={value.quest} onChange={(quest) => onChange(questEffect(data, quest, value.action))} />
          {(value.action === 'objective' || value.action === 'reveal') && (
            <ObjectiveSelect objectives={data.questInfo[value.quest]?.objectives ?? []} value={value} onChange={(ref) => onChange({ ...value, ...ref })} />
          )}
          {value.action === 'count' && (
            <>
              <ObjectiveSelect objectives={(data.questInfo[value.quest]?.objectives ?? []).filter((o) => o.counter)} value={{ key: value.key ?? '' }} onChange={(ref) => onChange({ ...value, ...ref })} />
              add <NumberField label="Amount" value={value.amount ?? 1} onChange={(amount) => onChange({ ...value, amount: amount ?? 1 })} />
            </>
          )}
          {value.action === 'stage' && (
            <QuestWordSelect label="Stage" list={data.questInfo[value.quest]?.stages ?? []} value={value.stage} onChange={(stage) => onChange({ ...value, stage })} />
          )}
          {value.action === 'finish' && (data.questInfo[value.quest]?.endings.length ?? 0) > 0 && (
            <QuestWordSelect
              label="Ending"
              list={data.questInfo[value.quest]?.endings ?? []}
              value={value.ending}
              none="no particular ending"
              onChange={(ending) => onChange({ ...value, ending: ending || undefined })}
            />
          )}
        </>
      );
    case 'badge':
      return (
        <>
          number <NumberField label="Badge" value={value.badge} min={1} max={8} onChange={(badge) => onChange({ ...value, badge: badge ?? 1 })} />
          of region <NumberField label="Region" value={value.region ?? 1} min={1} max={6} onChange={(region) => onChange({ ...value, region: region && region > 1 ? region : undefined })} />
          <label title="The player loses it instead">
            <input type="checkbox" checked={!!value.take} onChange={(e) => onChange({ ...value, take: e.target.checked || undefined })} /> take it away
          </label>
        </>
      );
    case 'companion':
      return (
        <>
          <CharacterSelect value={value.who} onChange={(who) => onChange({ kind: 'companion', do: value.do, who })} data={data} />
          <select aria-label="Comes along or stays" value={value.do} onChange={(e) => onChange({ ...value, do: e.target.value as typeof value.do })}>
            <option value="join">comes along with the player</option>
            <option value="leave">stays behind</option>
          </select>
          <span className="muted">{value.do === 'join' ? 'on every map, with their own lines, until they stay behind' : 'here until nobody looks, then where their places say'}</span>
        </>
      );
    case 'pokedex':
      return <span className="muted">its button appears in the game’s menu</span>;
    case 'heal_party':
      return <span className="muted">HP, status and PP of every party Pokémon</span>;
    case 'time':
      return <TimeChange value={value.to} onChange={(to) => onChange({ kind: 'time', to })} />;
    case 'clock':
      return (
        <>
          <select aria-label="Stands still or goes on" value={value.do} onChange={(e) => onChange({ kind: 'clock', do: e.target.value as typeof value.do })}>
            <option value="stop">time stands still</option>
            <option value="go">time goes on</option>
          </select>
          <span className="muted">{value.do === 'stop' ? 'until a change lets it go on; nobody can rest meanwhile' : 'as usual again'}</span>
        </>
      );
    case 'emit':
      return (
        <>
          <input aria-label="Signal" placeholder="custom.bell_rang" value={value.signal} onChange={(e) => onChange({ ...value, signal: e.target.value.trim() })} />
          <input aria-label="Subject" placeholder="subject (optional)" value={value.subject ?? ''} onChange={(e) => onChange({ ...value, subject: e.target.value || undefined })} />
        </>
      );
    case 'script':
      return <textarea aria-label="Ruby code" rows={2} placeholder="Ruby code, runs inside the event" value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value })} />;
  }
};
