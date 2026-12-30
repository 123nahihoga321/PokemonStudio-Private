import React, { useState } from 'react';
import { LONGEST_STAY, newActivity, newPose, type StudioActivity, type StudioActivityPose, type StudioPace, type StudioRound, type StudioRoundStop } from '@modelEntities/activity';
import type { StudioEventStateMovement } from '@modelEntities/event/event';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { legsOf, stopTile } from '@utils/map/activities';
import { isDoer, type MapThing } from '@utils/map/mapThings';
import { changeStop, removeStop, reorderStop } from '@utils/map/mapEdits';
import { STILL, MovementDetails, MovementMore, wayOf, WAYS, type Way } from './cardParts';
import type { AreaTool } from './MapCanvas';
import { PoseParts } from './PoseParts';
import type { MapView } from './useMapView';

// "What they do here" (Habitat H3.1): on the card of a person, and of each place of a character.

const PACES: Record<StudioPace, string> = { slow: 'slowly', walk: 'walks', run: 'runs' };
const ORDERS: Record<StudioRound['order'], string> = { again: 'from the start again', back: 'back the same way', any: 'any stop next' };
const LOOKS: [StudioRoundStop['direction'], string][] = [[0, 'as they came'], [4, '← left'], [8, '↑ up'], [2, '↓ down'], [6, '→ right']];

const Pace = ({ value, onChange, paces }: { value: StudioPace; onChange: (pace: StudioPace) => void; paces: StudioPace[] }) => (
  <select aria-label="How fast" value={value} onChange={(e) => onChange(e.target.value as StudioPace)}>
    {paces.map((pace) => (
      <option key={pace} value={pace}>
        {PACES[pace]}
      </option>
    ))}
  </select>
);

/** "3", or "20 to 40" */
export const readStay = (text: string): [number, number] | undefined => {
  const numbers = (text.replace(/,/g, '.').match(/\d+(\.\d+)?/g) ?? []).slice(0, 2).map((number) => Math.min(LONGEST_STAY, Number(number)));
  if (!numbers.length) return undefined;
  const [from, to = from] = numbers;
  return [Math.min(from, to), Math.max(from, to)];
};
export const stayText = ([from, to]: [number, number]) => (from === to ? String(from) : `${from} to ${to}`);

const PoseFields = ({ value, onChange }: { value: StudioActivityPose; onChange: (pose: StudioActivityPose) => void }) => (
  <div style={{ margin: '4px 0' }}>
    <ProjectFileField label="Picture of the pose" folder="graphics/characters" extensions={['.png']} value={value.picture} onChange={(picture) => onChange({ ...value, picture })} />
    <PoseParts
      value={value}
      set={(change) => onChange({ ...value, ...change })}
      motions={['still', 'loop'] as const}
      time={
        <>
          <CommitInput ariaLabel="How long" value={String(value.seconds)} style={{ width: 46 }} onCommit={(text) => onChange({ ...value, seconds: Math.min(60, readStay(text)?.[0] ?? value.seconds) })} /> <span className="muted">s</span>
        </>
      }
    />
  </div>
);

type Props = {
  view: MapView;
  thing: MapThing;
  activity: StudioActivity | undefined;
  movement: StudioEventStateMovement | null;
  /** they run an event graph here, which says how they move unless something is chosen */
  graph: boolean;
  onChange: (change: { activity?: StudioActivity; movement?: StudioEventStateMovement | null }) => void;
  tool: AreaTool;
  setTool: (tool: AreaTool) => void;
};

export const WhatTheyDo = ({ view, thing, activity, movement, graph, onChange, tool, setTool }: Props) => {
  const areas = view.projectData.eventPlacements?.[view.map.dbSymbol]?.areas ?? [];
  const way = activity?.kind ?? (graph ? 'graph' : wayOf(movement));
  const choose = (next: string) => {
    if (next === 'stroll' || next === 'round' || next === 'pose') {
      // what they do now replaces an older way of moving, not how they look while they do it
      onChange({ activity: newActivity(next), ...(movement && { movement: { ...movement, moveType: 0, route: '' } }) });
      return setTool(next === 'round' ? { stopsOf: thing.id } : undefined);
    }
    setTool(undefined);
    const known = WAYS.find(([key]) => key === next);
    return onChange({ activity: undefined, ...(known && (movement || known[0] !== 'still') && { movement: { ...(movement ?? STILL), ...known[2] } }) });
  };
  const option = ([key, label]: readonly [string, string, ...unknown[]]) => (
    <option key={key} value={key}>
      {label}
    </option>
  );
  const older = WAYS.filter(([key]) => !['still', 'look'].includes(key));
  return (
    <div data-does={way}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select aria-label="What they do here" value={way} onChange={(e) => choose(e.target.value)}>
          {graph ? <option value="graph">what their event graph says</option> : WAYS.filter(([key]) => ['still', 'look'].includes(key)).map(option)}
          <option value="stroll">strolls</option>
          <option value="round">goes round</option>
          <option value="pose">holds a pose</option>
          {!graph && <optgroup label="older ways">{older.map(option)}</optgroup>}
        </select>
        {activity?.kind === 'stroll' && (
          <>
            <Pace value={activity.pace} paces={['slow', 'walk']} onChange={(pace) => onChange({ activity: { ...activity, pace } })} />
            <PickSelect label="Where they stroll" none="near their place" options={areas.map((area) => ({ id: area.key, label: `in “${area.name || area.key}”` }))} value={activity.area} onChange={(area) => onChange({ activity: { ...activity, area } })} />
            {!areas.some(({ key }) => key === activity.area) && (
              <span className="muted">
                within <NumberField label="Tiles from their place" value={activity.within} min={1} max={30} onChange={(within) => onChange({ activity: { ...activity, within: within ?? 4 } })} /> tiles
              </span>
            )}
          </>
        )}
        {activity?.kind === 'round' && (
          <>
            <Pace value={activity.pace} paces={['slow', 'walk', 'run']} onChange={(pace) => onChange({ activity: { ...activity, pace } })} />
            <span className="muted">then</span>
            <select aria-label="After the last stop" value={activity.order} onChange={(e) => onChange({ activity: { ...activity, order: e.target.value as StudioRound['order'] } })}>
              {Object.entries(ORDERS).map(option)}
            </select>
          </>
        )}
      </div>
      {activity?.kind === 'stroll' && <div className="muted">They never stop in front of a door or in a narrow passage, and make way for the player.</div>}
      {activity?.kind === 'pose' && <PoseFields value={activity.pose} onChange={(pose) => onChange({ activity: { ...activity, pose } })} />}
      {activity?.kind === 'round' && <Stops view={view} thing={thing} round={activity} tool={tool} setTool={setTool} />}
      {!activity && !graph && <MovementDetails way={way as Way} value={movement ?? STILL} onChange={(next) => onChange({ movement: next })} />}
      {!graph && <MovementMore value={movement ?? STILL} onChange={(next) => onChange({ movement: next })} />}
    </div>
  );
};

/** The stops of a round: made and moved on the map, everything else here */
const Stops = ({ view, thing, round, tool, setTool }: Pick<Props, 'view' | 'thing' | 'tool' | 'setTool'> & { round: StudioRound }) => {
  const [posing, setPosing] = useState<string | undefined>();
  const file = view.projectData.eventPlacements?.[view.map.dbSymbol];
  const adding = tool?.stopsOf === thing.id;
  const closed = new Set(legsOf(view.projectData, view.map, thing).filter(({ way }) => !way).map(({ to }) => round.stops[to || round.stops.length - 1].key));
  const set = (key: string, change: Partial<StudioRoundStop>) => view.change((draft) => changeStop(draft, thing.id, key, change));
  if (!isDoer(thing)) return null;
  return (
    <>
      {round.stops.map((stop, i) => {
        const at = stopTile(stop, thing, file);
        const spot = stop.spot ? file?.spots.find(({ key }) => key === stop.spot) : undefined;
        const name = stop.home ? 'here, their place' : spot ? spot.name || spot.key : `x ${at.x} y ${at.y}`;
        return (
          <div key={stop.key} data-stop-row={i + 1} style={{ background: 'var(--field)', borderRadius: 8, padding: '4px 6px', margin: '4px 0', outline: closed.has(stop.key) ? '1px solid var(--warning)' : undefined }}>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <strong style={{ width: 18 }}>{i + 1}</strong>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {name} {closed.has(stop.key) && <span className="warn">no way</span>}
              </span>
              {!stop.home && (
                <>
                  <button type="button" aria-label={`Stop ${i + 1}: earlier`} disabled={i < 2} onClick={() => view.change((draft) => reorderStop(draft, thing.id, stop.key, -1))}>
                    ↑
                  </button>
                  <button type="button" aria-label={`Stop ${i + 1}: later`} disabled={i === round.stops.length - 1} onClick={() => view.change((draft) => reorderStop(draft, thing.id, stop.key, 1))}>
                    ↓
                  </button>
                  <button type="button" aria-label={`Remove stop ${i + 1}`} onClick={() => view.change((draft) => removeStop(draft, thing.id, stop.key))}>
                    ✕
                  </button>
                </>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 3 }}>
              {!stop.home && (
                <label className="muted">
                  looks{' '}
                  <select aria-label={`Looks, stop ${i + 1}`} value={stop.direction} onChange={(e) => set(stop.key, { direction: Number(e.target.value) as StudioRoundStop['direction'] })}>
                    {LOOKS.map(([direction, label]) => (
                      <option key={direction} value={direction}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="muted">
                stays <CommitInput ariaLabel={`Stays, stop ${i + 1}`} title="Seconds: 3, or 20 to 40. 0: they only walk by" value={stayText(stop.stay)} style={{ width: 68 }} onCommit={(text) => set(stop.key, { stay: readStay(text) ?? stop.stay })} /> s
              </label>
              <button type="button" aria-expanded={posing === stop.key} aria-label={`Pose, stop ${i + 1}`} title="What they do while they stay" onClick={() => setPosing(posing === stop.key ? undefined : stop.key)}>
                {stop.pose ? stop.pose.picture.replace(/\.png$/i, '') || 'pose: pick a picture' : '＋ pose'}
              </button>
            </div>
            {posing === stop.key && (
              <>
                <PoseFields value={stop.pose ?? newPose()} onChange={(pose) => set(stop.key, { pose })} />
                {stop.pose && (
                  <button type="button" onClick={() => (set(stop.key, { pose: undefined }), setPosing(undefined))}>
                    No pose
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
      <button type="button" className={adding ? 'primary' : undefined} aria-pressed={adding} onClick={() => setTool(adding ? undefined : { stopsOf: thing.id })}>
        {adding ? 'Done' : '＋ Add stops on the map'}
      </button>
      <div className="muted" style={{ marginTop: 4 }}>{adding ? 'Each click on the map is the next stop. On a spot ⚑ it stays with the spot.' : 'Drag a numbered stop on the map to move it. When the player comes, they are at any one of the stops.'}</div>
    </>
  );
};
