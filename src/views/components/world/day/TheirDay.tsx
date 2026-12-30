import React, { useMemo, useState } from 'react';
import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCharacterPlace } from '@modelEntities/characterPlace';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { addHours, blockAt, DAY, dayOf, hoursOfWhen, hoursText, placeName, setHours, timeText, minutesOf, type DayBlock, type DaySource, type Hours, type PlacesEdit } from '@utils/map/dayStrip';
import { DayStrip, HourMarks, type EditPlaces } from './DayStrip';

type Where = Pick<StudioCharacterPlace, 'map' | 'x' | 'y'> & Partial<StudioCharacterPlace>;
type Props = {
  character: StudioCharacter;
  source: DaySource;
  /** the time shown on the map */
  minute?: number;
  onEdit: EditPlaces;
  /** a place for some hours: like onEdit, and whoever shows the map can show it there */
  onAdd: (edit: (character: StudioCharacter) => PlacesEdit & { key: string }, hours: Hours) => void;
  /** the card of a place */
  onShow: (place: StudioCharacterPlace) => void;
  /** takes a place out of the list */
  onRemove: (place: StudioCharacterPlace) => void;
  /** the place whose card is open */
  open?: string;
  /** a tile is clicked on the map (only where there is one) */
  onPickTile?: (say: string, use: (tile: Where) => void) => void;
};

const TimeField = ({ label, value, onChange }: { label: string; value: number; onChange: (minutes: number) => void }) => (
  <input type="time" aria-label={label} value={timeText(value)} style={{ width: 92 }} onChange={(e) => e.target.value && onChange(minutesOf(e.target.value))} />
);
const LINE: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '6px 0' };

/** The strip of one person with what can be done to it (Habitat H3.2b) */
export const TheirDay = ({ character, source, minute, onEdit, onAdd, onShow, onRemove, open, onPickTile }: Props) => {
  const { data } = source;
  const [chosen, setChosen] = useState<number | undefined>();
  const day = useMemo(() => dayOf(character, source), [character, source]);
  const block = chosen === undefined || day.along ? undefined : blockAt(day, chosen);
  if (!character.places.length) return <div className="muted">Not on any map yet. On the map view, click a tile and choose Person.</div>;
  return (
    <div aria-label="Their day">
      <DayStrip character={character} source={source} minute={minute} onEdit={onEdit} chosen={block && chosen} onChoose={({ from }) => setChosen(block?.from === from ? undefined : from)} />
      <HourMarks />
      {day.along && <div className="muted">They come along with the player: their places do not count meanwhile.</div>}
      {!block && !day.along && <div className="muted">Drag an edge to change the hours; click a part to see it, or to put {data.speakerName(character.dbSymbol)} somewhere else for a while.</div>}
      {block && <Chosen key={`${block.from}${block.place?.key}`} {...{ character, source, minute, onEdit, onShow, onRemove: (gone: StudioCharacterPlace) => (setChosen(undefined), onRemove(gone)), open, onPickTile, block }} onAdd={(edit, hours) => (onAdd(edit, hours), setChosen(hours.from))} />}
    </div>
  );
};

/** One part of the day: its hours, and somebody somewhere else for a part of them */
const Chosen = ({ character, source, minute, onEdit, onAdd, onShow, onRemove, open, onPickTile, block }: Props & { block: DayBlock }) => {
  const { data, projectData } = source;
  const { place } = block;
  const hours = hoursOfWhen(place?.when ?? null, data);
  // a gap is filled; from a long part two hours are taken, from the time that is shown on the map
  const start = !place ? block.from : minute !== undefined && minute >= block.from && minute < block.to ? Math.min(minute, block.to - 15) : block.from;
  const [other, setOther] = useState<Hours>({ from: start, to: (place ? Math.min(start + 120, block.to) : block.to) % DAY });
  const [where, setWhere] = useState('');
  const spots = useMemo(
    () => Object.values(projectData.eventPlacements ?? {}).flatMap((file) => file.spots.map((spot) => ({ id: `s ${file.mapId} ${spot.key}`, label: `${spot.name || spot.key} (${data.mapName(file.mapId)})`, at: { map: file.mapId, x: spot.x, y: spot.y, direction: spot.direction, spot: spot.key } as Where }))),
    [projectData.eventPlacements, data],
  );
  const places = character.places.filter((one, i) => one.key !== place?.key && character.places.findIndex(({ map, x, y, spot }) => map === one.map && x === one.x && y === one.y && spot === one.spot) === i).map((one) => ({ id: `p ${one.key}`, label: `as at ${placeName(character, one, projectData, data)}`, at: one as Where }));
  const options = [...(onPickTile ? [{ id: 'tile', label: 'a tile: click it on the map', at: undefined }] : []), ...places, ...spots];
  const picked = options.find(({ id }) => id === where);
  const put = (at: Where) => onAdd((current) => addHours(current, dayOf(current, source), other, at), other);
  const name = data.speakerName(character.dbSymbol);
  return (
    <div style={{ background: 'var(--card)', borderRadius: 8, padding: 8, marginTop: 4 }} data-chosen>
      <div style={{ ...LINE, marginTop: 0 }}>
        <strong style={{ flex: 1 }}>{place ? placeName(character, place, projectData, data) : 'Nowhere'}</strong>
        <span>{hoursText(block.from, block.to)}</span>
      </div>
      {place && (
        <div style={LINE}>
          {open !== place.key && (
            <button type="button" onClick={() => onShow(place)}>
              Open this place
            </button>
          )}
          <button type="button" className="danger" title="Takes it out of their list of places" onClick={() => onRemove(place)}>
            Remove this place
          </button>
        </div>
      )}
      {place && hours && (
        <div style={LINE}>
          <span className="muted">Its hours: from</span>
          <TimeField label="Here from" value={hours.from} onChange={(from) => onEdit((current) => setHours(current, place.key, { ...hours, from }, data))} />
          <span className="muted">to</span>
          <TimeField label="Here to" value={hours.to} onChange={(to) => onEdit((current) => setHours(current, place.key, { ...hours, to }, data))} />
        </div>
      )}
      {place && !hours && <div className="muted">{place.when ? `Here when ${describeCondition(place.when, data)}: these hours are changed in its “when”, not by dragging.` : 'Whenever no other place holds: it fills what is left of the day.'}</div>}
      {!place && <div className="muted">None of their places holds then, so {name} is in the game nowhere.</div>}
      <div style={LINE}>
        <span className="muted">{place ? 'Somewhere else from' : 'Put them somewhere from'}</span>
        <TimeField label="Somewhere else from" value={other.from} onChange={(from) => setOther({ ...other, from })} />
        <span className="muted">to</span>
        <TimeField label="Somewhere else to" value={other.to} onChange={(to) => setOther({ ...other, to })} />
        <PickSelect label="Where" none="where…" options={options.map(({ id, label }) => ({ id, label }))} value={where} style={{ maxWidth: 190 }} onChange={setWhere} />
        <button
          type="button"
          className="primary"
          disabled={!picked || other.from === other.to}
          title={other.from === other.to ? 'Pick two different times' : undefined}
          onClick={() => {
            if (picked?.at) return put(picked.at);
            return onPickTile?.(`Click where ${name} is from ${hoursText(other.from, other.to || DAY)}. Esc to stop.`, put);
          }}
        >
          {picked?.id === 'tile' ? 'Pick the tile' : 'Put them there'}
        </button>
      </div>
    </div>
  );
};
