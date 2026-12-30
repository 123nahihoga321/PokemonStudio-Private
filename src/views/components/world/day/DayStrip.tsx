import React, { useMemo, useRef, useState } from 'react';
import type { StudioCharacter } from '@modelEntities/character';
import { canDrag, DAY, dayOf, edgesOf, edgeTo, hoursText, moveEdge, placeName, QUARTER, timeText, type Day, type DayBlock, type DaySource, type Edge, type Meeting, type PlacesEdit } from '@utils/map/dayStrip';

/** An edit of somebody, on them as they are when it is applied */
export type EditPlaces = (edit: (character: StudioCharacter) => PlacesEdit) => void;

const COLOURS = ['#4a65ad', '#35755f', '#96592f', '#7b4f98', '#71611f', '#94445e'];
/** Every place keeps its colour, wherever it is in the list */
const colourOf = (character: StudioCharacter, key: string) => COLOURS[character.places.map((place) => place.key).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).indexOf(key) % COLOURS.length];
const NOWHERE = 'repeating-linear-gradient(135deg, transparent 0 5px, rgba(255,255,255,.13) 5px 7px)';
const percent = (minutes: number) => `${(minutes / DAY) * 100}%`;
export const minuteAt = (track: Element | null, clientX: number) => {
  const box = track?.getBoundingClientRect();
  return box?.width ? Math.min(DAY, Math.max(0, ((clientX - box.left) / box.width) * DAY)) : 0;
};

/** What the arrow keys do to a time */
export const keyStep = (key: string) => ({ ArrowLeft: -QUARTER, ArrowDown: -QUARTER, ArrowRight: QUARTER, ArrowUp: QUARTER, PageDown: -60, PageUp: 60 })[key];

type Props = {
  character: StudioCharacter;
  source: DaySource;
  /** the time that is shown on the map */
  minute?: number;
  meetings?: Meeting[];
  /** without it the strip only shows */
  onEdit?: EditPlaces;
  chosen?: number;
  onChoose?: (block: DayBlock, day: Day) => void;
  height?: number;
};

/** Where somebody is from midnight to midnight. Edges that are hours of a "when" can be dragged */
export const DayStrip = ({ character, source, minute, meetings, onEdit, chosen, onChoose, height = 26 }: Props) => {
  const { projectData, data } = source;
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ edge: Edge; at: number } | undefined>();
  const day = useMemo(() => dayOf(character, source), [character, source]);
  // while an edge is dragged one sees what would really become of the day
  const shown = useMemo(() => (drag ? dayOf({ ...character, ...moveEdge(character, drag.edge, drag.at, data) }, source) : day), [drag, day, character, source, data]);
  const edges = useMemo(() => (onEdit ? edgesOf(character, day, data) : []), [onEdit, character, day, data]);
  const drop = () => {
    if (drag && drag.at !== drag.edge.at) onEdit?.((current) => moveEdge(current, drag.edge, drag.at, data));
    setDrag(undefined);
  };
  const handle = (edge: Edge, end: boolean) => {
    const at = drag?.edge.at === edge.at ? drag.at : edge.at;
    const label = `${timeText(edge.at)}: ${edge.ends ? 'they leave' : ''}${edge.ends && edge.begins ? ', and ' : ''}${edge.begins ? 'the next place begins' : ''}`;
    return (
      <div
        key={`${edge.after}${end ? ' end' : ''}`} // not its hour: it keeps the focus while the keys move it
        role="slider"
        tabIndex={0}
        aria-label={`Edge at ${timeText(edge.at)}`}
        aria-valuemin={0}
        aria-valuemax={DAY}
        aria-valuenow={at}
        aria-valuetext={timeText(at)}
        data-edge={edge.at}
        title={`${label}. Drag it, or use the arrow keys.`}
        style={{ position: 'absolute', top: 0, bottom: 0, left: end && !drag ? '100%' : percent(at), width: 11, marginLeft: end ? -9 : edge.at ? -6 : -2, cursor: 'ew-resize', touchAction: 'none', zIndex: 3, display: 'flex', justifyContent: 'center' }}
        onPointerDown={(event) => {
          if (event.button) return;
          event.stopPropagation();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          setDrag({ edge, at: edge.at });
        }}
        onPointerMove={(event) => drag && setDrag({ edge: drag.edge, at: edgeTo(drag.edge, minuteAt(track.current, event.clientX)) })}
        onPointerUp={drop}
        onPointerCancel={() => setDrag(undefined)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && drag) return setDrag(undefined);
          const step = keyStep(event.key);
          if (!step || drag) return undefined;
          event.preventDefault();
          const to = edgeTo(edge, edge.at + step);
          return to === edge.at ? undefined : onEdit?.((current) => moveEdge(current, edge, to, data));
        }}
      >
        <span style={{ width: 3, borderRadius: 2, margin: '4px 0', background: 'rgba(255,255,255,.85)' }} />
      </div>
    );
  };
  return (
    <div ref={track} data-strip={character.dbSymbol} style={{ position: 'relative', height, background: 'var(--field)', borderRadius: 6 }}>
      {shown.blocks.map((block, i) => {
        const name = shown.along ? 'with the player' : block.place ? placeName(character, block.place, projectData, data) : 'nowhere';
        return (
          <div
            key={`${block.from}${block.place?.key ?? ''}`}
            role={onChoose ? 'button' : undefined}
            data-block={`${timeText(block.from)}-${timeText(block.to)}`}
            title={`${hoursText(block.from, block.to)}: ${name}`}
            style={{
              position: 'absolute', top: 0, bottom: 0, left: percent(block.from), width: percent(block.to - block.from), overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', boxSizing: 'border-box',
              padding: '0 7px', lineHeight: `${height}px`, fontSize: 12, color: block.place ? '#fff' : 'var(--muted)', cursor: onChoose ? 'pointer' : 'default', userSelect: 'none',
              background: block.place ? colourOf(character, block.place.key) : NOWHERE, borderRadius: `${i ? 0 : 6}px ${i === shown.blocks.length - 1 ? '6px 6px' : '0 0'} ${i ? 0 : 6}px`,
              boxShadow: chosen !== undefined && !drag && chosen >= block.from && chosen < block.to ? 'inset 0 0 0 2px #fff' : undefined,
            }}
            onClick={() => onChoose?.(block, shown)}
          >
            {name}
          </div>
        );
      })}
      {meetings?.map((meeting) => (
        <div key={`${meeting.with}${meeting.from}`} data-meeting title={`${hoursText(meeting.from, meeting.to)}: on the same tile as ${data.speakerName(meeting.with)}`} style={{ position: 'absolute', bottom: 0, height: 4, left: percent(meeting.from), width: percent(meeting.to - meeting.from), background: 'var(--danger)', zIndex: 1 }} />
      ))}
      {minute !== undefined && <div aria-hidden style={{ position: 'absolute', top: -3, bottom: -3, left: percent(minute), width: 2, marginLeft: -1, background: '#ffc454', pointerEvents: 'none', zIndex: 2 }} />}
      {edges.filter(canDrag).flatMap((edge) => (edge.at === 0 ? [handle(edge, false), handle(edge, true)] : [handle(edge, false)]))}
      {drag && (
        <span style={{ position: 'absolute', bottom: '100%', left: percent(drag.at), transform: 'translateX(-50%)', background: '#000', color: '#fff', borderRadius: 4, padding: '1px 6px', fontSize: 12, zIndex: 5, pointerEvents: 'none' }}>{timeText(drag.at)}</span>
      )}
    </div>
  );
};

/** 0, 6, 12, 18, 24 below a strip */
export const HourMarks = () => (
  <div className="muted" aria-hidden style={{ position: 'relative', height: 14, fontSize: 10 }}>
    {[0, 6, 12, 18, 24].map((hour) => (
      <span key={hour} style={{ position: 'absolute', left: percent(hour * 60), transform: `translateX(${hour === 0 ? 0 : hour === 24 ? -100 : -50}%)` }}>
        {hour}
      </span>
    ))}
  </div>
);
