import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudioCheckpoint, StudioCheckpointPlace } from '@modelEntities/checkpoint';
import { asksWho, type StudioCondition } from '@modelEntities/worldLogic';
import { FactControl } from '@components/lines/WhyPanel';
import { PartyEditor } from '@components/checkpoints/PartyEditor';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { ConditionEditor, conditionProblems } from '@components/worldLogic/ConditionEditor';
import { NobodyChosen } from '@components/worldLogic/PokemonQuestion';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { CommitInput, TextField, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { useWorldLogicData, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useCheckpoints, type Checkpoints } from '@hooks/useCheckpoints';
import { useGlobalState } from '@src/GlobalStateProvider';
import { canBeSet, checkpointTitle, describeFacts, factId, oneTime, situationOf, startOf } from '@utils/checkpoints/checkpointFacts';
import { checkpointProblems } from '@utils/checkpoints/checkpointProblems';
import { expandCondition } from '@utils/memory/situations';
import { conditionLeaves, withKnowledge, type Fact, type FactValue } from '@utils/lines/situation';

const FACING: [StudioCheckpointPlace['direction'], string][] = [[2, 'down'], [4, 'left'], [6, 'right'], [8, 'up']];
/** Facts with fields of their own on this page */
const OWN_FIELD = /^(time|weekday|weather|money|item:.*|badge:1:\d+)$/;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEATHER = ['rain', 'sun', 'sandstorm', 'hail', 'snow', 'fog', 'wind'];
const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '4px 0' };

/** World › Checkpoints: starts of the game with a name, for testing (Habitat H4.1) */
export const CheckpointsPage = () => {
  const checkpoints = useCheckpoints();
  const data = useWorldLogicData();
  const [open, setOpen] = useState('');
  const { list, chosen, choose, create, broken } = checkpoints;
  const current = list.find(({ dbSymbol }) => dbSymbol === open) ?? chosen ?? list[0];
  return (
    <WorldShell>
      <WorldBoundary title="Checkpoints">
        <div style={{ width: 270, padding: 12, overflowY: 'auto', background: 'var(--panel)' }} aria-label="Checkpoints">
          <h3>Checkpoints</h3>
          <div className="muted" style={{ marginBottom: 8 }}>
            Moments of the story to start the game at. In a game started in debug mode, F9 keeps the moment you are at: it appears here.
          </div>
          <button type="button" className="primary" onClick={() => setOpen(create({}).dbSymbol)}>
            ＋ New checkpoint
          </button>
          <div style={{ marginTop: 8 }}>
            {list.map((checkpoint) => (
              <div
                key={checkpoint.dbSymbol}
                role="button"
                data-checkpoint={checkpoint.dbSymbol}
                aria-current={checkpoint === current}
                style={{ padding: '6px 8px', borderRadius: 6, cursor: 'pointer', background: checkpoint === current ? 'var(--primary-soft)' : undefined }}
                onClick={() => setOpen(checkpoint.dbSymbol)}
              >
                {checkpointTitle(checkpoint, data)}
                <div className="muted" style={{ fontSize: 11 }}>
                  {[checkpoint.save && 'kept from the game', checkpoint === chosen && 'used by “As if” on the map'].filter(Boolean).join(' · ')}
                </div>
              </div>
            ))}
          </div>
          {broken > 0 && <div className="warn">{broken} file{broken > 1 ? 's' : ''} in Data/checkpoints cannot be read.</div>}
        </div>
        <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 12 }}>
          {current ? (
            <OneCheckpoint key={current.dbSymbol} checkpoint={current} checkpoints={checkpoints} data={data} onOpen={setOpen} onChoose={() => choose(current.dbSymbol)} />
          ) : (
            <div className="muted">Make one here, right-click a tile on the map view › New checkpoint here, or press F9 in the game.</div>
          )}
        </div>
      </WorldBoundary>
    </WorldShell>
  );
};

type OneProps = { checkpoint: StudioCheckpoint; checkpoints: Checkpoints; data: WorldLogicData; onOpen: (symbol: string) => void; onChoose: () => void };

const OneCheckpoint = ({ checkpoint, checkpoints, data, onOpen, onChoose }: OneProps) => {
  const [{ projectData }, setState] = useGlobalState();
  const navigate = useNavigate();
  const { write, remove, create, play, saves } = checkpoints;
  const { place, player, party, save, taken } = checkpoint;
  const facts = oneTime(checkpoint.facts, data.hours);
  const quests = projectData.quests ?? {};
  const change = (changes: Partial<StudioCheckpoint>) => write({ ...checkpoint, ...changes });
  const setFact = (id: string, value: FactValue | undefined) => {
    if (value !== undefined) return change({ facts: withKnowledge(facts, id, value) });
    return change({ facts: Object.fromEntries(Object.entries(facts).filter(([key]) => key !== id)) });
  };
  const problems = useMemo(() => checkpointProblems(checkpoint, projectData, data, saves), [checkpoint, projectData, data, saves]);
  /** what applies when nothing is said here */
  const asKept = save ? 'as in the kept moment' : '';
  const mapSymbol = (id: number | undefined) => Object.values(projectData.maps ?? {}).find((map) => map.id === id)?.dbSymbol;
  const others = describeFacts(Object.keys(facts).filter((id) => !OWN_FIELD.test(id)), data, quests);
  const items = Object.keys(facts).filter((id) => id.startsWith('item:'));

  const showOnMap = () => {
    onChoose();
    const map = mapSymbol(place?.map ?? taken?.place?.map);
    if (map) setState((state) => ({ ...state, selectedDataIdentifier: { ...state.selectedDataIdentifier, map } }));
    navigate('/world/view');
  };
  const duplicate = () => {
    const { dbSymbol: _, ...copy } = checkpoint;
    onOpen(create({ ...copy, name: `${checkpointTitle(checkpoint, data)} (copy)` }).dbSymbol);
  };
  const askRemove = async () => {
    if (await askConfirm(`Delete the checkpoint “${checkpointTitle(checkpoint, data)}”? This cannot be undone.`)) remove(checkpoint);
  };

  return (
    <div style={{ maxWidth: 860 }} data-editor={checkpoint.dbSymbol}>
      <div style={row}>
        <CommitInput ariaLabel="Name" placeholder={checkpointTitle({ ...checkpoint, name: '' }, data)} value={checkpoint.name} style={{ flex: 1, minWidth: 200, fontSize: 16 }} onCommit={(name) => change({ name: name.trim() })} />
        <button type="button" className="primary" title="Saves the project, then starts the game at this moment (debug mode, with saves of its own)" onClick={() => play(startOf(checkpoint))}>
          ▶ Play
        </button>
        <button type="button" title="Opens the map as it is at this moment; there, right-click a tile to move the start" onClick={showOnMap}>
          Show on the map
        </button>
        <button type="button" onClick={duplicate}>
          Duplicate
        </button>
        <button type="button" className="danger" onClick={() => void askRemove()}>
          Delete
        </button>
      </div>
      <TextField multiline ariaLabel="Notes" placeholder="Notes: what this moment is for" value={checkpoint.notes} onCommit={(notes) => change({ notes })} />
      {problems.length > 0 && (
        <div className="warn" aria-label="Problems" style={{ margin: '8px 0' }}>
          {problems.map((problem) => (
            <div key={problem}>⚠ {problem}</div>
          ))}
        </div>
      )}
      {save && taken && <Kept checkpoint={checkpoint} data={data} />}

      <WorldSection title="Where">
        <div style={row}>
          <PickSelect
            label="Map"
            none={save ? 'where it was kept' : 'the start of the project'}
            options={data.maps.map(({ id }) => ({ id: String(id), label: `${id} — ${data.mapName(id)}` }))}
            value={place ? String(place.map) : ''}
            onChange={(id) => change({ place: id ? { x: 0, y: 0, direction: 2, ...(taken?.place?.map === Number(id) && taken.place), ...(place?.map === Number(id) && place), map: Number(id) } : null })}
          />
          {place && (
            <>
              <label className="muted">
                x <NumberField label="x" value={place.x} min={0} onChange={(x) => change({ place: { ...place, x: x ?? 0 } })} />
              </label>
              <label className="muted">
                y <NumberField label="y" value={place.y} min={0} onChange={(y) => change({ place: { ...place, y: y ?? 0 } })} />
              </label>
              <label className="muted">
                looking{' '}
                <select aria-label="Looking" value={place.direction} onChange={(e) => change({ place: { ...place, direction: Number(e.target.value) as StudioCheckpointPlace['direction'] } })}>
                  {FACING.map(([direction, word]) => (
                    <option key={direction} value={direction}>
                      {word}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <span className="muted">Easier: Show on the map, then right-click a tile › Move here.</span>
        </div>
      </WorldSection>

      <WorldSection title="When">
        <div style={row}>
          <label className="muted">
            time <input type="time" aria-label="Time" value={String(facts.time ?? '')} onChange={(e) => setFact('time', e.target.value || undefined)} />
          </label>
          <PickSelect label="Day of the week" none={asKept || 'Monday'} options={WEEKDAYS.map((label, i) => ({ id: String(i), label }))} value={String(facts.weekday ?? '')} onChange={(day) => setFact('weekday', day || undefined)} />
          <PickSelect label="Weather" none={asKept || "the map's own weather"} options={[{ id: 'clear', label: 'clear' }, ...WEATHER.map((id) => ({ id, label: id }))]} value={facts.weather === '' ? 'clear' : String(facts.weather ?? '')} onChange={(word) => setFact('weather', word === 'clear' ? '' : word || undefined)} />
          {facts.time === undefined && <span className="muted">{save ? 'the time it was kept at' : 'noon'}</span>}
        </div>
      </WorldSection>

      <WorldSection title="Player">
        <div style={row}>
          <CommitInput ariaLabel="Player's name" placeholder={taken?.player || 'name'} value={player.name} style={{ width: 130 }} onCommit={(name) => change({ player: { ...player, name: name.trim() } })} />
          <PickSelect label="Boy or girl" none={asKept || 'boy'} options={[{ id: 'boy', label: 'boy' }, { id: 'girl', label: 'girl' }]} value={player.gender} onChange={(gender) => change({ player: { ...player, gender: gender as typeof player.gender } })} />
          <label className="muted">
            money <NumberField label="Money" value={facts.money === undefined ? undefined : Number(facts.money)} min={0} optional onChange={(money) => setFact('money', money)} />
          </label>
        </div>
        <div style={row}>
          <span className="muted" title="PSDK shows the player with a set of pictures: name_m_walk, name_m_run… A game's opening usually chooses it, and a checkpoint skips the opening">
            look
          </span>
          {player.look ? (
            <>
              <code>{player.look}</code>
              <button type="button" onClick={() => change({ player: { ...player, look: '' } })}>
                ✕
              </button>
            </>
          ) : (
            <>
              <ProjectFileField value="" folder="graphics/characters" extensions={['.png']} label="Walking picture of the player" onChange={(file) => file && change({ player: { ...player, look: file.replace(/_[mf]_[a-z_]+$/i, '') } })} />
              <span className="muted">{save ? 'as in the kept moment' : 'none: that of the first actor. Pick for example hero_m_walk'}</span>
            </>
          )}
        </div>
        <div style={row}>
          <span className="muted">badges</span>
          {Array.from({ length: 8 }, (_, i) => `badge:1:${i + 1}`).map((id, i) => (
            <label key={id}>
              <input type="checkbox" aria-label={`Badge ${i + 1}`} checked={!!(facts[id] ?? taken?.facts[id])} onChange={(e) => setFact(id, e.target.checked || (taken?.facts[id] ? false : undefined))} /> {i + 1}
            </label>
          ))}
        </div>
      </WorldSection>

      <WorldSection title="Party">
        {party === null && (
          <div style={row}>
            <span className="muted">{save ? `As in the kept moment: ${taken?.party.map(({ specie, level }) => `${specie} ${level}`).join(', ') || 'nobody'}.` : 'Nobody yet.'}</span>
            {save && (
              <button type="button" onClick={() => change({ party: [] })}>
                Another party…
              </button>
            )}
          </div>
        )}
        {(party !== null || !save) && <PartyEditor party={party ?? []} data={data} onChange={(next) => change({ party: next })} />}
        {party !== null && save && (
          <button type="button" style={{ marginTop: 6 }} onClick={() => change({ party: null })}>
            Back to the party of the kept moment
          </button>
        )}
      </WorldSection>

      <WorldSection title="Bag" hint={save ? 'What is said here replaces what was in the bag; everything else stays.' : undefined}>
        {items.map((id) => (
          <div key={id} style={row}>
            <span style={{ minWidth: 160 }}>{data.itemName(id.slice(5))}</span>
            <NumberField label={`How many: ${data.itemName(id.slice(5))}`} value={Number(facts[id])} min={0} onChange={(count) => setFact(id, count ?? 0)} />
            <button type="button" className="danger" title="Remove" onClick={() => setFact(id, undefined)}>
              ✕
            </button>
          </div>
        ))}
        <PickSelect label="Add an item" none="＋ Add an item…" options={data.itemOptions.filter(({ id }) => facts[`item:${id}`] === undefined)} value="" onChange={(item) => item && setFact(`item:${item}`, Number(taken?.facts[`item:${item}`] ?? 1))} />
      </WorldSection>

      <WorldSection title="What is true" hint={`${save ? 'On top of the kept moment. ' : 'Everything not said here is as in a new game. '}Setting something is not living through it: no Then runs, no reward is given.`}>
        {others.map((fact) => (
          <FactRow key={fact.id} fact={fact} value={facts[fact.id]} onChange={(value) => setFact(fact.id, value)} />
        ))}
        <AddFacts
          data={data}
          onAdd={(ids) => {
            const known = situationOf(checkpoint, data.hours);
            const added = describeFacts(ids.filter((id) => facts[id] === undefined), data, quests);
            change({ facts: added.reduce((all, fact) => withKnowledge(all, fact.id, known[fact.id] ?? likely(fact)), facts) });
          }}
        />
      </WorldSection>
    </div>
  );
};

/** Somebody who adds a fact wants it to be so */
const likely = (fact: Fact): FactValue => {
  const { control } = fact;
  if (control.type === 'yes_no') return typeof fact.start === 'number' ? 1 : !fact.start;
  if (control.type === 'pick') return control.options.find(([id]) => /^(stage:|heard$)/.test(id))?.[0] ?? fact.start;
  return fact.id.startsWith('memory:') ? 1 : fact.start;
};

const FactRow = ({ fact, value, onChange }: { fact: Fact; value: FactValue; onChange: (value: FactValue | undefined) => void }) => (
  <div style={row} data-fact={fact.id}>
    <span style={{ minWidth: 220, flex: '0 1 380px' }}>{fact.label}</span>
    <FactControl fact={fact} value={value} onChange={onChange} />
    {fact.unit && <span className="muted">{fact.unit}</span>}
    <button type="button" className="danger" title="Remove" onClick={() => onChange(undefined)}>
      ✕
    </button>
  </div>
);

/** Anything a condition can ask about, picked with the same editor */
const AddFacts = ({ data, onAdd }: { data: WorldLogicData; onAdd: (ids: string[]) => void }) => {
  const [draft, setDraft] = useState<StudioCondition | undefined>();
  if (!draft)
    return (
      <button type="button" onClick={() => setDraft({ all: [] })}>
        ＋ Add anything…
      </button>
    );
  // a situation is set by setting what it depends on
  const leaves = conditionLeaves(expandCondition(draft, data));
  const ids = leaves.map(factId);
  const missing = leaves.some((leaf) => (leaf.kind === 'fact' && asksWho(leaf.ask) && !leaf.who) || (leaf.kind === 'with_player' && !leaf.who) || (leaf.kind === 'state' && leaf.owner === undefined && (data.row(leaf.uid)?.entry.scope ?? 'global') !== 'global'));
  const fits = ids.filter(canBeSet);
  return (
    <div style={{ background: 'var(--field)', borderRadius: 8, padding: 8 }} aria-label="Add facts">
      <div className="muted">Pick what to set, as in a When. Its value is chosen afterwards.</div>
      <NobodyChosen.Provider value>
        <ConditionEditor value={draft} onChange={setDraft} data={data} unnamed />
      </NobodyChosen.Provider>
      {fits.length < ids.length && <div className="warn">Luck, scripts, the map and “the chosen one” can't be set.</div>}
      {missing && <div className="warn">Say whose value, or who: there is no “this” in a checkpoint.</div>}
      <div style={{ ...row, justifyContent: 'flex-end' }}>
        <button type="button" onClick={() => setDraft(undefined)}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!fits.length || missing || conditionProblems(draft).length > 0} onClick={() => (onAdd(fits), setDraft(undefined))}>
          Add
        </button>
      </div>
    </div>
  );
};

/** What the game wrote about a moment kept with F9 */
const Kept = ({ checkpoint, data }: { checkpoint: StudioCheckpoint; data: WorldLogicData }) => {
  const [{ projectData }] = useGlobalState();
  const [open, setOpen] = useState(false);
  const { taken } = checkpoint;
  const facts = useMemo(() => {
    if (!open || !taken) return [];
    const quests = projectData.quests ?? {};
    return describeFacts(Object.keys(taken.facts).filter((id) => canBeSet(id) && !id.includes('|')), data, quests).filter((fact) => taken.facts[fact.id] !== fact.start);
  }, [open, taken, data, projectData.quests]);
  if (!taken) return null;
  const say = ({ id, control }: Fact) => {
    const value = taken.facts[id];
    if (value === true) return '';
    return `: ${control.type === 'pick' ? control.options.find(([option]) => option === String(value))?.[1] ?? value : value}`;
  };
  return (
    <WorldSection title="Kept from the game" hint={`On ${taken.at}${taken.place ? `, in ${data.mapName(taken.place.map)}` : ''}, day ${taken.day + 1}. The complete game is kept; what you say below changes it.`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} What was true then
      </button>
      {open && (
        <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 6 }}>
          {facts.map((fact) => (
            <div key={fact.id}>
              {fact.label}
              {say(fact)}
            </div>
          ))}
        </div>
      )}
    </WorldSection>
  );
};
