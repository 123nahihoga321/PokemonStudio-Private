import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useNavigate } from 'react-router-dom';
import type { StudioEvent, StudioEventState, StudioEventStateMovement } from '@modelEntities/event/event';
import type { StudioEventPlacement, StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import { INTERACTION_TRIGGERS } from '@modelEntities/event/startCommands/start';
import { unknownRouteWords } from '@modelEntities/event/worldCommands/worldCommands';
import { createEventState } from '@utils/entityCreation';
import { withBarkLines } from '@utils/lines/lineEdits';
import { worldEventProblems } from '@utils/events/worldEventProblems';
import { describeUsage, questsUsedBy } from '@utils/quests/questUsage';
import { useEventPlacements } from '@hooks/useEventPlacements';
import { useGlobalState } from '@src/GlobalStateProvider';
import { CommitInput, WorldShell } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { useEventActions } from '../common/EventContext';
import { describeCondition } from '../commands/world/worldCommandSummary';

type Tab = 'states' | 'placements' | 'problems';
const MOVE_TYPES = ['stand still', 'wander', 'walk toward the player', 'follow a route'];
const DIRECTIONS: [number, string][] = [
  [2, 'down'],
  [4, 'left'],
  [6, 'right'],
  [8, 'up'],
];

/** Side panel of the event editor: states (what the event is), placements (where), problems (what would not work in game) */
export const EventWorldPanel = ({ event }: { event: StudioEvent }) => {
  const [tab, setTab] = useState<Tab>('states');
  const [state] = useGlobalState();
  const { files, maps } = useEventPlacements();
  const data = useWorldLogicData();
  const problems = useMemo(
    () =>
      worldEventProblems(
        event,
        Object.keys(state.projectData.events ?? {}),
        Object.values(maps).map((map) => map.id),
        { characters: state.projectData.characters ?? {}, conversations: state.projectData.conversations ?? {}, quests: state.projectData.quests ?? {}, characterTypes: state.projectData.characterTypes ?? {}, data },
      ),
    [event, data, state.projectData.characterTypes, state.projectData.events, maps, state.projectData.characters, state.projectData.conversations, state.projectData.quests],
  );
  const placementCount = useMemo(
    () => Object.values(files).reduce((count, file) => count + file.placements.filter((p) => p.event === event.dbSymbol).length, 0),
    [files, event.dbSymbol],
  );
  return (
    <WorldShell style={{ width: 380, flex: 'none', flexDirection: 'column', borderRight: '1px solid var(--line)', background: 'var(--card)' }}>
      <div style={{ display: 'flex', gap: 2, padding: 6, borderBottom: '1px solid var(--line)' }}>
        <button className="tab" disabled={tab === 'states'} onClick={() => setTab('states')}>
          States ({event.states?.length ?? 0})
        </button>
        <button className="tab" disabled={tab === 'placements'} onClick={() => setTab('placements')}>
          Placed ({placementCount})
        </button>
        <button className="tab" disabled={tab === 'problems'} onClick={() => setTab('problems')}>
          {problems.length ? `⚠ Problems (${problems.length})` : 'Problems'}
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
        {tab === 'states' && <StatesTab event={event} />}
        {tab === 'placements' && <PlacementsTab event={event} />}
        {tab === 'problems' && <ProblemsTab problems={problems} />}
      </div>
    </WorldShell>
  );
};

/** "This event is" a character or a background type: default sprite, voice and lines; "this character" in conditions and effects */
const CharacterPicker = ({ event }: { event: StudioEvent }) => {
  const { updateEvent } = useEventActions();
  const [state, setState] = useGlobalState();
  const navigate = useNavigate();
  const { characters, characterTypes } = state.projectData;
  const data = useWorldLogicData();
  const isCustom = 'character' in event;
  const who = !isCustom ? '' : event.character || (event.characterType && `@${event.characterType}`);
  const speaker = who.startsWith('@') ? characterTypes?.[who.slice(1)] : characters?.[who];
  const name = who ? data.speakerName(who) : '';
  const lines = speaker ? withBarkLines(speaker).lines : [];
  const spoken = lines.filter((line) => line.kind !== 'bark').length;
  const ownTalk = Object.values(event.commands).some((command) => command?.type === 'start' && INTERACTION_TRIGGERS.includes(command.trigger));
  const pick = (value: string) =>
    updateEvent((value.startsWith('@') ? { character: '', characterType: value.slice(1) } : { character: value, characterType: '' }) as Partial<StudioEvent>);
  const openLines = () => {
    setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, character: who } }));
    navigate('/database/characters');
  };
  return (
    <div style={{ background: 'var(--panel)', borderRadius: 8, padding: 8, marginBottom: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span>This event is</span>
        <PickSelect
          label="This event is"
          none="nobody in particular"
          options={data.speakers.map((entry) => ({ id: entry.key, label: entry.key.startsWith('@') ? `${entry.name} (background)` : entry.name }))}
          value={who}
          onChange={pick}
          style={{ flex: 1 }}
        />
      </div>
      <div className="muted" style={{ marginTop: 4 }}>
        {!who
          ? 'Pick a character or a background type from Database › Characters to give this event their sprite, voice and lines.'
          : who.startsWith('@')
            ? `States without a sprite show one of the sprites of ${name}, and it speaks with their lines.`
            : `States without a sprite show ${name}'s sprite, new messages are spoken by ${name}, and "this character" in conditions and effects means ${name}.`}
      </div>
      {speaker && (
        <div style={{ marginTop: 6 }}>
          {!spoken
            ? 'They have nothing to say yet. '
            : ownTalk
              ? `${name} has ${spoken} line${spoken === 1 ? '' : 's'}. A state with a talk or touch start runs its graph instead; use the "Say a line" node there. `
              : `Talking to them says the best of their ${spoken} line${spoken === 1 ? '' : 's'}: no graph is needed. `}
          <button type="button" onClick={openLines}>
            {spoken ? 'Open their lines' : 'Write lines'}
          </button>
        </div>
      )}
    </div>
  );
};

/** Quests this event starts, moves or asks about, conversations it plays included (milestone 4) */
const QuestsOfEvent = ({ event }: { event: StudioEvent }) => {
  const [state] = useGlobalState();
  const conversations = state.projectData.conversations;
  const uses = useMemo(() => {
    const played = Object.values(event.commands).flatMap((command) =>
      command?.type === 'play_conversation' && conversations?.[command.conversation] ? [conversations[command.conversation]] : [],
    );
    return [...questsUsedBy([event, ...played])];
  }, [event, conversations]);
  if (!uses.length) return null;
  return (
    <div style={{ background: 'var(--panel)', borderRadius: 8, padding: 8, marginTop: 8 }}>
      <h3>Quests of this event</h3>
      {uses.map(([quest, list]) => (
        <div key={quest} className="muted">
          <code>{quest}</code> {[...new Set(list.map(describeUsage))].join(', ')}
        </div>
      ))}
    </div>
  );
};

const StatesTab = ({ event }: { event: StudioEvent }) => {
  const { updateEvent } = useEventActions();
  const data = useWorldLogicData();
  const [open, setOpen] = useState<string | undefined>(event.states?.[0]?.id);
  const states = event.states ?? [];
  const setStates = (next: StudioEventState[]) => updateEvent({ states: next });
  const patch = (id: string, change: Partial<StudioEventState>) => setStates(states.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const move = (index: number, by: number) => {
    const list = [...states];
    const [item] = list.splice(index, 1);
    list.splice(index + by, 0, item);
    setStates(list);
  };
  const add = () => {
    let n = states.length + 1;
    while (states.some((s) => s.id === `state_${n}`)) n++;
    const fresh = createEventState(`state_${n}`, `State ${n}`);
    if (states[0]) fresh.appearance = { ...states[0].appearance };
    setStates([fresh, ...states]);
    setOpen(fresh.id);
  };
  return (
    <>
      <CharacterPicker event={event} />
      <div className="muted" style={{ marginBottom: 6 }}>
        The first state from the top whose condition holds is the active one. Start nodes belong to a state, or to every state.
      </div>
      <button className="primary" onClick={add}>
        ＋ State at the top
      </button>
      {states.map((s, index) => (
        <div key={s.id} style={{ background: 'var(--panel)', borderRadius: 8, padding: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="muted">{index + 1}.</span>
            <CommitInput ariaLabel="State name" value={s.name} style={{ flex: 1 }} onCommit={(name) => patch(s.id, { name: name.trim() || s.name })} />
            <button title="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
              ↑
            </button>
            <button title="Move down" disabled={index === states.length - 1} onClick={() => move(index, 1)}>
              ↓
            </button>
            <button onClick={() => setOpen(open === s.id ? undefined : s.id)}>{open === s.id ? 'Close' : 'Edit'}</button>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            When: {describeCondition(s.condition, data)}
            {s.appearance.appearance.isFromTileset ? '' : ` · sprite ${s.appearance.appearance.characterName || '(none)'}`}
          </div>
          {open === s.id && (
            <StateEditor
              state={s}
              data={data}
              onChange={(change) => patch(s.id, change)}
              onDelete={() => {
                void askConfirm(`Delete state "${s.name}"? Start nodes of this state stop running.`).then((ok) => ok && setStates(states.filter((x) => x.id !== s.id)));
              }}
            />
          )}
        </div>
      ))}
      <QuestsOfEvent event={event} />
    </>
  );
};

type StateEditorProps = {
  state: StudioEventState;
  data: ReturnType<typeof useWorldLogicData>;
  onChange: (change: Partial<StudioEventState>) => void;
  onDelete: () => void;
};

const StateEditor = ({ state, data, onChange, onDelete }: StateEditorProps) => {
  const look = state.appearance;
  const sprite = look.appearance;
  const movement = state.movement;
  const setMovement = (change: Partial<StudioEventStateMovement>) => onChange({ movement: { ...movement, ...change } });
  const unknown = unknownRouteWords(movement.route);
  return (
    <div style={{ marginTop: 8 }}>
      <h3>Active when</h3>
      <ConditionEditor value={state.condition} onChange={(condition) => onChange({ condition })} data={data} />
      <h3 style={{ marginTop: 10 }}>Looks</h3>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span className="muted">Sprite</span>
        <CommitInput
          ariaLabel="Character sprite"
          placeholder="file in graphics/characters"
          value={sprite.isFromTileset ? '' : sprite.characterName}
          style={{ flex: 1 }}
          onCommit={(characterName) => onChange({ appearance: { ...look, appearance: { isFromTileset: false, characterName: characterName.trim(), pattern: 0 } } })}
        />
      </label>
      <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
        <label>
          <input type="checkbox" checked={look.hasShadow} onChange={(e) => onChange({ appearance: { ...look, hasShadow: e.target.checked } })} /> shadow
        </label>
        <label>
          <input type="checkbox" checked={look.hasReflection} onChange={(e) => onChange({ appearance: { ...look, hasReflection: e.target.checked } })} /> reflection
        </label>
        <label className="muted">
          opacity{' '}
          <NumberField label="Opacity" value={look.opacity} min={0} max={255} onChange={(opacity) => onChange({ appearance: { ...look, opacity: opacity ?? 255 } })} />
        </label>
      </div>
      <h3 style={{ marginTop: 10 }}>Moves</h3>
      <select aria-label="Movement" value={movement.moveType} onChange={(e) => setMovement({ moveType: Number(e.target.value) })}>
        {MOVE_TYPES.map((label, i) => (
          <option key={label} value={i}>
            {label}
          </option>
        ))}
      </select>
      {movement.moveType === 3 && (
        <>
          <CommitInput ariaLabel="Route" placeholder="left 2, wait 30, right 2" value={movement.route} style={{ width: '100%', marginTop: 4 }} onCommit={(route) => setMovement({ route })} />
          {unknown.length > 0 && <div className="warn">Unknown words: {unknown.join(', ')}</div>}
        </>
      )}
      <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
        <label className="muted">
          speed <NumberField label="Speed" value={movement.moveSpeed} min={1} max={6} onChange={(moveSpeed) => setMovement({ moveSpeed: moveSpeed ?? 3 })} />
        </label>
        <label className="muted">
          how often <NumberField label="Frequency" value={movement.moveFrequency} min={1} max={6} onChange={(f) => setMovement({ moveFrequency: f ?? 3 })} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
        {(
          [
            ['walkAnime', 'walking animation'],
            ['stepAnime', 'animates standing'],
            ['directionFix', 'keeps its direction'],
            ['through', 'walk through'],
            ['alwaysOnTop', 'always on top'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input type="checkbox" checked={movement[key]} onChange={(e) => setMovement({ [key]: e.target.checked })} /> {label}
          </label>
        ))}
      </div>
      <button className="danger" style={{ marginTop: 10 }} onClick={onDelete}>
        Delete state
      </button>
    </div>
  );
};

/** Placement file of a map (created when the first event is placed there) */
const fileForMap = (files: Record<string, StudioEventPlacements>, map: { id: number; dbSymbol: string }): StudioEventPlacements =>
  files[map.dbSymbol] ?? { klass: 'EventPlacements', id: map.id, dbSymbol: map.dbSymbol as DbSymbol, mapId: map.id, nextUid: 1, placements: [] };

const PlacementsTab = ({ event }: { event: StudioEvent }) => {
  const { files, maps, update } = useEventPlacements();
  const mapList = useMemo(() => Object.values(maps).sort((a, b) => a.id - b.id), [maps]);
  const placed = Object.values(files).flatMap((file) => file.placements.filter((p) => p.event === event.dbSymbol).map((placement) => ({ file, placement })));

  const change = (file: StudioEventPlacements, uid: number, patch: Partial<StudioEventPlacement>) =>
    update({ [file.dbSymbol]: { ...file, placements: file.placements.map((p) => (p.uid === uid ? { ...p, ...patch } : p)) } });
  const remove = (file: StudioEventPlacements, uid: number) => update({ [file.dbSymbol]: { ...file, placements: file.placements.filter((p) => p.uid !== uid) } });
  const add = (map: { id: number; dbSymbol: string }, from?: StudioEventPlacement) => {
    const file = fileForMap(files, map);
    const placement: StudioEventPlacement = {
      uid: file.nextUid,
      event: event.dbSymbol,
      x: from?.x ?? 0,
      y: from?.y ?? 0,
      z: 0,
      direction: from?.direction ?? 2,
      alias: from?.alias ?? '',
      appearance: null,
    };
    return { ...file, nextUid: file.nextUid + 1, placements: [...file.placements, placement] };
  };
  const moveToMap = (file: StudioEventPlacements, placement: StudioEventPlacement, mapSymbol: string) => {
    const map = maps[mapSymbol];
    if (!map || map.dbSymbol === file.dbSymbol) return;
    // a new uid on the new map: its saved data ("once", erased) belongs to the old place
    update({ [file.dbSymbol]: { ...file, placements: file.placements.filter((p) => p.uid !== placement.uid) }, [map.dbSymbol]: add(map, placement) });
  };

  if (!mapList.length) return <div className="muted">The project has no map yet.</div>;
  return (
    <>
      <div className="muted" style={{ marginBottom: 6 }}>
        Type the tile coordinates (as in Tiled). One event can be placed many times; each placement keeps its own "once" and saved data.
      </div>
      <button className="primary" onClick={() => update({ [mapList[0].dbSymbol]: add(mapList[0]) })}>
        ＋ Place on a map
      </button>
      {placed.map(({ file, placement }) => (
        <div key={`${file.dbSymbol}:${placement.uid}`} style={{ background: 'var(--panel)', borderRadius: 8, padding: 8, marginTop: 8 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="muted" style={{ width: 40 }}>
              Map
            </span>
            <select aria-label="Map" value={file.dbSymbol} style={{ flex: 1 }} onChange={(e) => moveToMap(file, placement, e.target.value)}>
              {mapList.map((map) => (
                <option key={map.dbSymbol} value={map.dbSymbol}>
                  {map.id} — {map.dbSymbol}
                </option>
              ))}
            </select>
          </label>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
            <span className="muted">x</span>
            <NumberField label="X" value={placement.x} min={0} onChange={(x) => change(file, placement.uid, { x: x ?? 0 })} />
            <span className="muted">y</span>
            <NumberField label="Y" value={placement.y} min={0} onChange={(y) => change(file, placement.uid, { y: y ?? 0 })} />
            <select aria-label="Facing" value={placement.direction} onChange={(e) => change(file, placement.uid, { direction: Number(e.target.value) as 2 | 4 | 6 | 8 })}>
              {DIRECTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  faces {label}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
            <span className="muted">alias</span>
            <CommitInput
              ariaLabel="Alias"
              placeholder="name for move/teleport nodes"
              value={placement.alias}
              style={{ flex: 1 }}
              onCommit={(text) => change(file, placement.uid, { alias: text.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') })}
            />
            <button className="danger" title="Remove this placement" onClick={() => remove(file, placement.uid)}>
              ✕
            </button>
          </div>
        </div>
      ))}
      {!placed.length && (
        <div className="muted" style={{ marginTop: 8 }}>
          Not placed anywhere yet: the event only runs when called by another event.
        </div>
      )}
    </>
  );
};

const ProblemsTab = ({ problems }: { problems: ReturnType<typeof worldEventProblems> }) => {
  const { setCurrentEditedNode } = useEventActions();
  if (!problems.length) return <div className="muted">Nothing to fix: everything here runs in the game.</div>;
  return (
    <>
      {problems.map((problem, i) => (
        <div
          key={i}
          className="warn"
          style={{ padding: '4px 0', cursor: problem.nodeId ? 'pointer' : undefined, borderBottom: '1px solid var(--line)' }}
          title={problem.nodeId ? 'Select the node' : undefined}
          onClick={() => problem.nodeId && setCurrentEditedNode(problem.nodeId)}
        >
          ⚠ {problem.text}
        </div>
      ))}
    </>
  );
};
