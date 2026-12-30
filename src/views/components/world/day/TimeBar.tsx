import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NEW_CLOCK, periodAt } from '@modelEntities/clock';
import type { StudioCharacter } from '@modelEntities/character';
import { PERIODS } from '@modelEntities/worldLogic';
import { DAYS } from '@components/worldLogic/ConditionEditor';
import { VirtualList } from '@components/worldLogic/WorldShell';
import type { MapView } from '@components/world/mapView/useMapView';
import { DAY, dayOf, hoursText, meetingsOf, minutesOf, QUARTER, timeText } from '@utils/map/dayStrip';
import { DayStrip, keyStep, minuteAt } from './DayStrip';

const BANDS = { night: '#232a4d', morning: '#7a6a45', day: '#5f7d8c', evening: '#7d4b40' };
/** The columns of the time and of everybody's strips are the same, so that the hours are below each other */
const COLUMNS = { display: 'grid', gridTemplateColumns: '210px minmax(0, 1fr) 170px', gap: 10, alignItems: 'center', padding: '0 10px' } as const;
const ROW = 32;

type Props = { view: MapView; /** somebody at a place is picked: their card */ onPick: (character: StudioCharacter, key: string, minute: number) => void };

/** Above the map: how late it is. People are where they are then (Habitat H3.2b) */
export const TimeBar = (props: Props) => {
  const { view } = props;
  const [open, setOpen] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const holds = useRef(false);
  const hours = view.data.hours ?? NEW_CLOCK;
  const minute = minutesOf(view.time);
  const set = (next: number) => next !== minute && view.setFact('time', timeText(Math.min(DAY - QUARTER, Math.max(0, next))));
  const to = (clientX: number) => set(Math.round(minuteAt(track.current, clientX) / QUARTER) * QUARTER);
  const parts = useMemo(() => {
    const turns = [...new Set([0, ...PERIODS.map((period) => (hours[period] % 24) * 60)])].sort((a, b) => a - b);
    return turns.map((from, i) => ({ from, to: turns[i + 1] ?? DAY, period: periodAt(timeText(from), hours) }));
  }, [hours]);
  const now = periodAt(view.time, hours);
  return (
    <div style={{ borderBottom: '1px solid var(--line)', padding: '6px 0' }}>
      <div style={COLUMNS}>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <strong style={{ whiteSpace: 'nowrap' }} aria-label="Time on the map">
            🕗 {view.time} <span className="muted">{now}</span>
          </strong>
          <select aria-label="Day on the map" value={view.weekday} style={{ marginLeft: 'auto' }} onChange={(e) => view.setFact('weekday', e.target.value)}>
            {DAYS.map((day, i) => (
              <option key={day} value={String(i)}>
                {day}
              </option>
            ))}
          </select>
        </span>
        <div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label="Time of the map"
          aria-valuemin={0}
          aria-valuemax={DAY - QUARTER}
          aria-valuenow={minute}
          aria-valuetext={`${view.time}, ${now}`}
          title="Drag: the map shows where everybody is at this hour. Nothing here changes the project."
          style={{ position: 'relative', height: 24, borderRadius: 6, cursor: 'ew-resize', touchAction: 'none' }}
          onPointerDown={(event) => {
            if (event.button) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            holds.current = true;
            to(event.clientX);
          }}
          onPointerMove={(event) => holds.current && to(event.clientX)}
          onPointerUp={() => (holds.current = false)}
          onPointerCancel={() => (holds.current = false)}
          onKeyDown={(event) => {
            const step = keyStep(event.key);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? DAY - QUARTER : step && minute + step;
            if (next === undefined) return;
            event.preventDefault();
            set(next);
          }}
        >
          {parts.map(({ from, to: end, period }) => (
            <span key={from} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(from / DAY) * 100}%`, width: `${((end - from) / DAY) * 100}%`, background: BANDS[period], color: 'rgba(255,255,255,.75)', fontSize: 11, lineHeight: '24px', textAlign: 'center', overflow: 'hidden', borderRadius: `${from ? 0 : 6}px ${end === DAY ? '6px 6px' : '0 0'} ${from ? 0 : 6}px` }}>
              {period}
            </span>
          ))}
          <span style={{ position: 'absolute', top: -3, bottom: -3, left: `${(minute / DAY) * 100}%`, width: 6, marginLeft: -3, borderRadius: 3, background: '#ffc454', boxShadow: '0 0 0 1px #000' }} />
        </div>
        <button type="button" aria-expanded={open} className={open ? 'primary' : undefined} title="Where everybody is, hour by hour" onClick={() => setOpen(!open)}>
          Everybody’s day {open ? '▴' : '▾'}
        </button>
      </div>
      {open && <Everybody {...props} minute={minute} />}
    </div>
  );
};

/** All characters of this map, or of the game, one strip below the other */
const Everybody = ({ view, onPick, minute }: Props & { minute: number }) => {
  const source = view.day;
  const [all, setAll] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = box.current;
    if (!node) return undefined;
    const measure = () => setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  const { projectData, data } = source;
  const mapId = view.map.id;
  const days = useMemo(
    () =>
      Object.values(projectData.characters ?? {})
        .filter(({ places }) => places.length)
        .map((character) => ({ character, name: data.speakerName(character.dbSymbol), day: dayOf(character, source) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [projectData, data, source],
  );
  const meetings = useMemo(() => meetingsOf(days, projectData), [days, projectData]);
  const rows = all ? days : days.filter(({ character }) => character.places.some(({ map }) => map === mapId));
  return (
    <div ref={box} aria-label="Everybody's day" style={{ marginTop: 8 }}>
      <div style={{ ...COLUMNS, marginBottom: 4 }}>
        <span style={{ display: 'flex', gap: 4 }}>
          <button type="button" aria-pressed={!all} className={all ? undefined : 'primary'} onClick={() => setAll(false)}>
            This map
          </button>
          <button type="button" aria-pressed={all} className={all ? 'primary' : undefined} onClick={() => setAll(true)}>
            Whole game
          </button>
        </span>
        <span className="muted" style={{ fontSize: 12 }}>
          {rows.length ? 'As in “As if”. Drag an edge to change the hours; click a part to go there. Hatched: nowhere. Red line: two on one tile.' : all ? 'No character stands on a map yet.' : 'No named character has a place on this map. Background people are always where they stand, or have a “Here when”.'}
        </span>
      </div>
      <VirtualList
        items={rows}
        rowHeight={ROW}
        height={Math.min(rows.length, 7) * ROW}
        getKey={({ character }) => character.dbSymbol}
        renderRow={({ character, name, day }) => {
          const meets = meetings.get(character.dbSymbol) ?? [];
          const gone = day.along ? [] : day.blocks.filter(({ place }) => !place);
          return (
            <div data-day={character.dbSymbol} style={{ ...COLUMNS, width: width || undefined, boxSizing: 'border-box', height: ROW }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
              <DayStrip
                character={character}
                source={source}
                minute={minute}
                meetings={meets}
                height={22}
                onEdit={view.editPlaces(character.dbSymbol)}
                onChoose={({ from, to, place }) => {
                  const time = minute >= from && minute < to ? minute : from;
                  const nearest = place ?? character.places.find(({ map }) => map === mapId) ?? character.places[0];
                  onPick(character, nearest.key, time);
                }}
              />
              <span style={{ fontSize: 11, lineHeight: '13px', maxHeight: ROW - 4, overflow: 'hidden' }}>
                {meets.length > 0 && (
                  <span className="warn" title={meets.map((meeting) => `${hoursText(meeting.from, meeting.to)}: on the same tile as ${data.speakerName(meeting.with)}`).join('\n')}>
                    ⚠ {data.speakerName(meets[0].with)} {hoursText(meets[0].from, meets[0].to)}{' '}
                  </span>
                )}
                {gone.length > 0 && <span className="muted">nowhere: {gone.map(({ from, to }) => hoursText(from, to)).join(', ')}</span>}
              </span>
            </div>
          );
        }}
      />
    </div>
  );
};
