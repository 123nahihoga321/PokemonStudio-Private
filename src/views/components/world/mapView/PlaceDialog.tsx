import React, { useEffect, useMemo, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { thingKind } from '@modelEntities/eventPlacements';
import { jobOf } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { Tile } from '@utils/map/mapEdits';
import { isWall, mapSize } from '@utils/map/mapGround';
import { MapPicture } from './MapPicture';

// "Which map, and where on it?" Used for doors (DoorPicker) and for "Go to" in scenes.

type PlaceDialogProps = {
  projectData: ProjectData;
  data: WorldLogicData;
  title: string;
  /** what a click does on the picked map; undefined: no map yet */
  hint: (map: StudioMap | undefined) => string;
  /** the map to begin with */
  start?: string;
  /** the map one is on: marked in the list */
  here?: string;
  /** a door that is not offered: the one being set */
  without?: { map: string; uid: number };
  /** more settings beside the title */
  tools?: React.ReactNode;
  closeLabel: string;
  style?: React.CSSProperties;
  onDoor: (map: StudioMap, uid: number) => void;
  onSpot: (map: StudioMap, key: string) => void;
  onTile: (map: StudioMap, tile: Tile) => void;
  onClose: () => void;
};
/** The map's longest side fits in this many pixels before zooming in */
const FIT = 560;

export const PlaceDialog = ({ projectData, data, title, hint, start, here, without, tools, closeLabel, style, onDoor, onSpot, onTile, onClose }: PlaceDialogProps) => {
  const [symbol, setSymbol] = useState(start);
  const [query, setQuery] = useState('');
  const maps = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return Object.values(projectData.maps ?? {})
      .map((map) => ({ map, name: data.mapName(map.id) }))
      .filter(({ map, name }) => words.every((word) => `${name} ${map.dbSymbol}`.toLowerCase().includes(word)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projectData.maps, data, query]);
  const picked = symbol ? projectData.maps?.[symbol] : undefined;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      style={{ position: 'absolute', inset: 12, zIndex: 25, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, display: 'flex', flexDirection: 'column', boxShadow: '0 12px 40px rgba(0,0,0,.6)', outline: 'none', ...style }}
    >
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 10, borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        {tools}
        <span className="muted" style={{ flex: 1 }}>
          {hint(picked)}
        </span>
        <button type="button" onClick={onClose}>
          {closeLabel}
        </button>
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ width: 220, flex: 'none', borderRight: '1px solid var(--line)', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input autoFocus aria-label="Search a map" placeholder="Search a map" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && maps[0] && setSymbol(maps[0].map.dbSymbol)} />
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {maps.slice(0, 200).map(({ map, name }) => (
              <div
                key={map.dbSymbol}
                role="button"
                data-map={map.dbSymbol}
                style={{ padding: '5px 6px', cursor: 'pointer', borderRadius: 6, background: symbol === map.dbSymbol ? 'var(--primary-soft)' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                onClick={() => setSymbol(map.dbSymbol)}
              >
                {name} {map.dbSymbol === here && <span className="muted">(this map)</span>}
              </div>
            ))}
            {maps.length > 200 && <div className="muted">Type to find more.</div>}
          </div>
        </div>
        {picked ? (
          <ReactFlowProvider key={picked.dbSymbol}>
            <TargetMap projectData={projectData} data={data} map={picked} without={without} onDoor={(uid) => onDoor(picked, uid)} onSpot={(key) => onSpot(picked, key)} onTile={(tile) => onTile(picked, tile)} />
          </ReactFlowProvider>
        ) : (
          <div className="muted" style={{ margin: 'auto' }}>
            Its picture shows here.
          </div>
        )}
      </div>
    </div>
  );
};

type TargetProps = Pick<PlaceDialogProps, 'projectData' | 'data' | 'without'> & { map: StudioMap; onDoor: (uid: number) => void; onSpot: (key: string) => void; onTile: (tile: Tile) => void };
const TargetMap = ({ projectData, data, map, without, onDoor, onSpot, onTile }: TargetProps) => {
  const size = mapSize(map);
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<Tile | undefined>();
  const tilePx = Math.min(32, FIT / Math.max(size.width, size.height)) * zoom;
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const doors = (file?.placements ?? []).filter((p) => thingKind(p) === 'door' && !(map.dbSymbol === without?.map && p.uid === without.uid));
  const tileOf = (event: React.MouseEvent<HTMLElement>): Tile => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: Math.min(size.width - 1, Math.max(0, Math.floor((event.clientX - box.left) / tilePx))), y: Math.min(size.height - 1, Math.max(0, Math.floor((event.clientY - box.top) / tilePx))) };
  };
  const mark = (x: number, y: number): React.CSSProperties => {
    const side = Math.max(18, tilePx);
    return { position: 'absolute', left: (x + 0.5) * tilePx - side / 2, top: (y + 0.5) * tilePx - side / 2, width: side, height: side, padding: 0, borderRadius: 4, fontSize: 13, lineHeight: 1, background: 'rgba(100,98,252,.75)', color: '#fff' };
  };
  const wall = hover && isWall(map, hover.x, hover.y);
  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '6px 10px', display: 'flex', gap: 6, alignItems: 'center' }}>
        <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom / 2)}>
          −
        </button>
        <button type="button" aria-label="Zoom in" disabled={tilePx >= 32} onClick={() => setZoom(zoom * 2)}>
          ＋
        </button>
        <span className="muted">{hover ? `x ${hover.x}, y ${hover.y}${wall === undefined ? '' : wall ? ' · wall' : ' · walkable'}` : `${size.width} × ${size.height} tiles`}</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 10 }}>
        <div
          aria-label={`Picture of ${data.mapName(map.id)}`}
          data-target-map={map.dbSymbol}
          style={{ position: 'relative', width: size.width * tilePx, height: size.height * tilePx, cursor: 'crosshair', margin: 'auto' }}
          onMouseMove={(event) => setHover(tileOf(event))}
          onMouseLeave={() => setHover(undefined)}
          onClick={(event) => onTile(tileOf(event))}
        >
          {map.tiledFilename ? <MapPicture map={map} version={0} width={size.width * tilePx} height={size.height * tilePx} small={zoom === 1} /> : <div style={{ position: 'absolute', inset: 0, background: '#2d2d36' }} />}
          {hover && <div style={{ position: 'absolute', left: hover.x * tilePx, top: hover.y * tilePx, width: tilePx, height: tilePx, outline: '2px solid #ffc454', background: 'rgba(255,196,84,.35)', pointerEvents: 'none' }} />}
          {(file?.spots ?? []).map((spot) => (
            <button key={spot.key} type="button" title={`On the spot “${spot.name || spot.key}”`} style={{ ...mark(spot.x, spot.y), background: 'rgba(80,190,140,.8)' }} onClick={(event) => (event.stopPropagation(), onSpot(spot.key))}>
              ⚑
            </button>
          ))}
          {doors.map((p) => (
            <button key={p.uid} type="button" data-door={p.uid} title={jobOf(p.behaviours, 'door')?.to ? 'In front of this door' : 'Join with this door: it leads nowhere yet'} style={mark(p.x, p.y)} onClick={(event) => (event.stopPropagation(), onDoor(p.uid))}>
              🚪
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
