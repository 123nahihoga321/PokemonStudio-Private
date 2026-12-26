import React, { forwardRef, useMemo, useState } from 'react';
import { Editor } from '@components/editor';
import { EditorHandlingClose, useEditorHandlingClose } from '@components/editor/useHandleCloseEditor';
import type { StudioEventCommand } from '@modelEntities/event/command';
import type { StudioEvent } from '@modelEntities/event/event';
import type { CommandId } from '@modelEntities/event/globalCommand';
import { unknownRouteWords, ROUTE_WORDS } from '@modelEntities/event/worldCommands/worldCommands';
import { useGlobalState } from '@src/GlobalStateProvider';
import { WorldShell } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor } from '@components/worldLogic/EffectEditor';
import { NumberField, SymbolInput } from '@components/worldLogic/fields';
import { zoneSubject } from '@modelEntities/eventPlacements';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { LINE_KIND_LABELS } from '@components/lines/LineCard';
import { useCommandNode } from '../../hooks/useCommandNode';
import type { StudioEventCommandPlayConversation } from '@modelEntities/event/worldCommands/worldCommands';
import { conversationOutcomes } from '@modelEntities/conversation';
import { conversationOutputLabels, remapConversationConnections } from '@utils/dialogue/conversationOutputs';

type WorldCommandType =
  | 'condition'
  | 'effects'
  | 'once'
  | 'move_event'
  | 'teleport_player'
  | 'teleport_event'
  | 'change_screen_tone'
  | 'call_event'
  | 'emit_signal'
  | 'play_conversation'
  | 'say_line';
type Props = { commandId?: CommandId; event: StudioEvent; type: WorldCommandType };
type Command = Extract<StudioEventCommand, { type: WorldCommandType }>;

const TITLES: Record<WorldCommandType, string> = {
  condition: 'Condition',
  effects: 'Effects',
  once: 'Only once',
  move_event: 'Move an event',
  teleport_player: 'Teleport the player',
  teleport_event: 'Teleport an event',
  change_screen_tone: 'Change screen tone',
  call_event: 'Call an event',
  emit_signal: 'Send a signal',
  play_conversation: 'Conversation',
  say_line: 'Say a line',
};
const DIRECTIONS = [
  { value: 0, label: 'keep direction' },
  { value: 2, label: 'down' },
  { value: 4, label: 'left' },
  { value: 6, label: 'right' },
  { value: 8, label: 'up' },
];
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
    <span className="muted" style={{ width: 110 }}>
      {label}
    </span>
    {children}
  </label>
);

/** Target of a movement: this event, the player, or an alias of an event placed on the same map */
const TargetInput = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const [state] = useGlobalState();
  const aliases = useMemo(
    () =>
      [
        ...new Set([
          ...Object.values(state.projectData.eventPlacements ?? {}).flatMap((file) => file.placements.map((p) => p.alias).filter(Boolean)),
          // named characters are found by their own name (H2)
          ...Object.values(state.projectData.characters ?? {}).flatMap((character) => (character.places.length ? [character.dbSymbol as string] : [])),
        ]),
      ].sort(),
    [state.projectData.eventPlacements, state.projectData.characters],
  );
  return <SymbolInput label="Target" list={['this', 'player', ...aliases]} value={value} onChange={onChange} free />;
};

/** Editor of the Verdia nodes; changes are kept when the editor closes */
export const WorldCommandEditor = forwardRef<EditorHandlingClose, Props>(({ commandId, event, type }, ref) => {
  const id = commandId as CommandId;
  const { updateCommand } = useCommandNode<Command>(id);
  const [draft, setDraft] = useState<Command>(() => event.commands[id] as Command);
  const data = useWorldLogicData();
  const [state] = useGlobalState();
  const set = (patch: Partial<Command>) => setDraft((current) => ({ ...current, ...patch }) as Command);

  useEditorHandlingClose(
    ref,
    () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { connections, studioData, ...fields } = draft;
      if (draft.type === 'play_conversation') {
        // outputs follow the conversation's outcome words; wires stay on the output with the same word
        const before = event.commands[id] as StudioEventCommandPlayConversation;
        const outcomes = conversationOutcomes(state.projectData.conversations?.[draft.conversation]);
        const remapped = remapConversationConnections(id, before.connections, before.outcomes, outcomes);
        updateCommand({ ...fields, outcomes, connections: remapped.connections } as Partial<Command>);
        return;
      }
      updateCommand(fields as Partial<Command>);
    },
    () => true,
  );

  const spots = useMemo(
    () =>
      Object.values(state.projectData.eventPlacements ?? {})
        .flatMap((file) => file.spots.map((spot) => ({ id: zoneSubject(file.dbSymbol, spot.key), label: `${spot.name || spot.key} (${data.mapName(file.mapId)})` })))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [state.projectData.eventPlacements, data],
  );
  const maps = useMemo(
    () => Object.values(state.projectData.maps ?? {}).sort((a, b) => a.id - b.id).map((map) => ({ id: map.id, label: `${map.id} — ${map.dbSymbol}` })),
    [state.projectData.maps],
  );
  const events = useMemo(() => Object.keys(state.projectData.events ?? {}).sort(), [state.projectData.events]);

  const body = () => {
    switch (draft.type) {
      case 'condition':
        return (
          <>
            <div className="muted">The top output runs when this is true, the bottom one when it is false.</div>
            <ConditionEditor value={draft.condition} onChange={(condition) => set({ condition })} data={data} />
          </>
        );
      case 'effects':
        return <EffectEditor value={draft.effects} onChange={(effects) => set({ effects })} data={data} />;
      case 'once':
        return (
          <div className="muted">
            The top output runs the first time this node is reached, the bottom one every time after. Remembered per placed event and
            saved with the game.
          </div>
        );
      case 'move_event': {
        const unknown = unknownRouteWords(draft.route);
        return (
          <>
            <Row label="Who moves">
              <TargetInput value={draft.target} onChange={(target) => set({ target })} />
            </Row>
            <Row label="Steps">
              <input aria-label="Route" style={{ flex: 1 }} value={draft.route} placeholder="down 3, left, wait 10, face_player" onChange={(e) => set({ route: e.target.value })} />
            </Row>
            {unknown.length > 0 && <div className="warn">Unknown words: {unknown.join(', ')}</div>}
            <div className="muted" style={{ fontSize: 11 }}>
              Words: {ROUTE_WORDS.join(', ')}. A number after a word repeats it (wait and speed take it as a value).
            </div>
            <Row label="Repeat forever">
              <input type="checkbox" checked={draft.repeat} onChange={(e) => set({ repeat: e.target.checked })} />
            </Row>
            <Row label="Wait until done">
              <input type="checkbox" checked={draft.wait} disabled={draft.repeat} onChange={(e) => set({ wait: e.target.checked })} />
            </Row>
          </>
        );
      }
      case 'teleport_player':
        return (
          <>
            <Row label="To a spot">
              <PickSelect
                label="Spot"
                none="no: a map and a tile"
                options={spots}
                value={draft.spot}
                onChange={(spot) => {
                  const [map, key] = [spot.slice(0, spot.lastIndexOf('.')), spot.slice(spot.lastIndexOf('.') + 1)];
                  const at = state.projectData.eventPlacements?.[map]?.spots.find((s) => s.key === key);
                  set(at ? { spot, mapId: state.projectData.maps[map]?.id ?? draft.mapId, x: at.x, y: at.y } : { spot: '' });
                }}
              />
            </Row>
            {draft.spot && <div className="muted">The spot decides, also after it is moved on the map.</div>}
            <Row label="Map">
              <select aria-label="Map" disabled={!!draft.spot} value={draft.mapId} onChange={(e) => set({ mapId: Number(e.target.value) })}>
                {!maps.some((map) => map.id === draft.mapId) && <option value={draft.mapId}>{draft.mapId} — not in the project</option>}
                {maps.map((map) => (
                  <option key={map.id} value={map.id}>
                    {map.label}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Tile x, y">
              <NumberField label="X" value={draft.x} min={0} onChange={(x) => set({ x: x ?? 0 })} />
              <NumberField label="Y" value={draft.y} min={0} onChange={(y) => set({ y: y ?? 0 })} />
            </Row>
            <Row label="Facing">
              <DirectionSelect value={draft.direction} onChange={(direction) => set({ direction })} />
            </Row>
            <Row label="Fade">
              <input type="checkbox" checked={draft.fade} onChange={(e) => set({ fade: e.target.checked })} />
            </Row>
          </>
        );
      case 'teleport_event':
        return (
          <>
            <Row label="Which event">
              <TargetInput value={draft.target} onChange={(target) => set({ target })} />
            </Row>
            <Row label="Tile x, y">
              <NumberField label="X" value={draft.x} min={0} onChange={(x) => set({ x: x ?? 0 })} />
              <NumberField label="Y" value={draft.y} min={0} onChange={(y) => set({ y: y ?? 0 })} />
            </Row>
            <Row label="Facing">
              <DirectionSelect value={draft.direction} onChange={(direction) => set({ direction })} />
            </Row>
          </>
        );
      case 'change_screen_tone':
        return (
          <>
            {(['red', 'green', 'blue'] as const).map((channel) => (
              <Row key={channel} label={channel}>
                <input type="range" min={-255} max={255} value={draft[channel]} onChange={(e) => set({ [channel]: Number(e.target.value) })} />
                <span>{draft[channel]}</span>
              </Row>
            ))}
            <Row label="gray">
              <input type="range" min={0} max={255} value={draft.gray} onChange={(e) => set({ gray: Number(e.target.value) })} />
              <span>{draft.gray}</span>
            </Row>
            <Row label="Seconds">
              <input
                type="number"
                aria-label="Seconds"
                min={0}
                max={99}
                step={0.1}
                style={{ width: 80 }}
                value={draft.duration}
                onChange={(e) => set({ duration: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })}
              />
            </Row>
            <Row label="Wait until done">
              <input type="checkbox" checked={draft.wait} onChange={(e) => set({ wait: e.target.checked })} />
            </Row>
            <div
              style={{
                height: 24,
                borderRadius: 6,
                background: `rgb(${128 + draft.red / 2}, ${128 + draft.green / 2}, ${128 + draft.blue / 2})`,
                filter: `grayscale(${draft.gray / 255})`,
              }}
            />
          </>
        );
      case 'call_event':
        return (
          <>
            <Row label="Event">
              <SymbolInput label="Event" list={events.filter((symbol) => symbol !== event.dbSymbol)} value={draft.event} onChange={(value) => set({ event: value })} />
            </Row>
            <div className="muted">Runs the event's "called" start, then continues here.</div>
          </>
        );
      case 'play_conversation': {
        const conversation = state.projectData.conversations?.[draft.conversation];
        const labels = conversationOutputLabels(conversationOutcomes(conversation)) ?? ['(one output)'];
        return (
          <>
            <Row label="Conversation">
              <SymbolInput label="Conversation" list={Object.keys(state.projectData.conversations ?? {}).sort()} value={draft.conversation} onChange={(value) => set({ conversation: value })} />
            </Row>
            {draft.conversation && !conversation && <div className="warn">{draft.conversation} does not exist.</div>}
            <div className="muted">
              Plays the conversation here, then continues on the output named by the outcome its "end" gave. Outputs: {labels.join(', ')}.
            </div>
            <div className="muted">Lines and choices are written in World › Conversations.</div>
          </>
        );
      }
      case 'say_line': {
        const who = 'character' in event ? event.character || (event.characterType && `@${event.characterType}`) : '';
        const count = who ? data.lines(who).length : 0;
        return (
          <>
            <Row label="Kind of line">
              <select aria-label="Kind of line" value={draft.kind} onChange={(e) => set({ kind: e.target.value as typeof draft.kind })}>
                {Object.entries(LINE_KIND_LABELS).map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
            </Row>
            <div className="muted">
              Says the best line that fits, in a message box, then continues on “said”. When nothing fits it continues on “nothing to say”.
            </div>
            {who ? (
              <div className="muted">
                {data.speakerName(who)} has {count} line{count === 1 ? '' : 's'} (Database › Characters › Lines).
              </div>
            ) : (
              <div className="warn">This event is nobody: choose a character or a background type in its States panel.</div>
            )}
          </>
        );
      }
      case 'emit_signal':
        return (
          <>
            <Row label="Signal">
              <input aria-label="Signal" value={draft.signal} placeholder="custom.bell_rang" onChange={(e) => set({ signal: e.target.value.trim() })} />
            </Row>
            {!/^custom\.[a-z0-9_.]+$/.test(draft.signal) && <div className="warn">Your own signals start with custom. (lowercase, digits, _ and .)</div>}
            <Row label="Subject">
              <input aria-label="Subject" value={draft.subject} placeholder="optional, e.g. north_gate" onChange={(e) => set({ subject: e.target.value.trim() })} />
            </Row>
            <div className="muted">Events with an "on signal" start, and "memory" conditions, react to it.</div>
          </>
        );
    }
  };

  return (
    <Editor type="edit" title={TITLES[type]}>
      <WorldShell style={{ flexDirection: 'column', overflow: 'visible', minWidth: 460 }}>{body()}</WorldShell>
    </Editor>
  );
});
WorldCommandEditor.displayName = 'WorldCommandEditor';

const DirectionSelect = ({ value, onChange }: { value: 0 | 2 | 4 | 6 | 8; onChange: (v: 0 | 2 | 4 | 6 | 8) => void }) => (
  <select aria-label="Direction" value={value} onChange={(e) => onChange(Number(e.target.value) as 0 | 2 | 4 | 6 | 8)}>
    {DIRECTIONS.map((d) => (
      <option key={d.value} value={d.value}>
        {d.label}
      </option>
    ))}
  </select>
);
