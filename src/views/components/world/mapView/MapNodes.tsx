import React, { memo } from 'react';
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import type { StudioMap } from '@modelEntities/map';
import type { StudioMapRect } from '@modelEntities/eventPlacements';
import type { StudioPersonJobKind } from '@modelEntities/job';
import { jobsOfThing, type Look, type MapThing } from '@utils/map/mapThings';
import { JOB_ICONS } from './JobCards';
import { MapPicture } from './MapPicture';
import { Sprite, TILE } from './Sprite';

export type PictureNode = Node<{ map: StudioMap; version: number; ready: boolean; label?: string }, 'picture'>;
export type ThingNode = Node<{ thing: MapThing; look: Look; here: boolean; warning?: string }, 'thing'>;
export type AreaNode = Node<{ thing: MapThing; index: number; rect: StudioMapRect; onResize: (index: number, rect: StudioMapRect) => void }, 'area'>;
/** Tiles the picked trainer sees */
export type SightNode = Node<{ tiles: number }, 'sight'>;
export type MapNode = PictureNode | ThingNode | AreaNode | SightNode;

const PictureNodeView = memo(({ data, width = 0, height = 0 }: NodeProps<PictureNode>) => (
  <div style={{ opacity: data.label ? 0.45 : 1, width, height, background: '#000' }} title={data.label}>
    {data.ready && data.map.tiledFilename ? <MapPicture map={data.map} version={data.version} width={width} height={height} small={!!data.label} /> : <Grid width={width} height={height} />}
  </div>
));
PictureNodeView.displayName = 'PictureNodeView';

/** Ground of a map without a picture yet */
const Grid = ({ width, height }: { width: number; height: number }) => (
  <div style={{ width, height, background: 'repeating-conic-gradient(#26262e 0 25%, #2d2d36 0 50%)', backgroundSize: `${TILE * 2}px ${TILE * 2}px` }} />
);

export const MARKS: Record<MapThing['kind'], string> = { sign: '🪧', door: '🚪', item: '🎒', event: '⚙', spot: '⚑', area: '▦', person: '?', character: '?', old: '▪' };
/** Which way someone comes out of a door */
const TURN: Record<number, number> = { 2: 0, 4: 90, 8: 180, 6: 270 };
const EDGE: Record<number, React.CSSProperties> = { 2: { bottom: -10, left: 11 }, 4: { left: -10, top: 9 }, 6: { right: -10, top: 9 }, 8: { top: -10, left: 11 } };

const ThingNodeView = memo(({ data, selected }: NodeProps<ThingNode>) => {
  const { thing, look, here, warning } = data;
  const spot = thing.kind === 'spot';
  const badges = jobsOfThing(thing).flatMap((job) => (job.kind in JOB_ICONS ? [JOB_ICONS[job.kind as StudioPersonJobKind]] : [])).join('');
  return (
    <div
      className="thing"
      data-thing={thing.id}
      data-here={here}
      title={`${thing.name}${here ? '' : ' (not here now)'}${warning ? `\n⚠ ${warning}` : ''}`}
      style={{
        position: 'relative',
        width: TILE,
        height: TILE,
        borderRadius: 4,
        outline: selected ? '2px solid var(--primary)' : here ? undefined : '1px dashed rgba(255,255,255,.6)',
        background: selected ? 'rgba(100,98,252,.35)' : look.sprite ? undefined : spot ? 'rgba(80,190,140,.55)' : 'rgba(20,20,28,.6)',
        filter: thing.kind === 'old' ? 'grayscale(1)' : undefined,
        opacity: thing.kind === 'old' ? 0.6 : undefined,
      }}
    >
      {look.sprite ? (
        <span style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', opacity: here ? 1 : 0.25, pointerEvents: 'none' }}>
          <Sprite name={look.sprite} direction={thing.direction} />
        </span>
      ) : (
        <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#fff', opacity: here ? 1 : 0.4 }}>
          {look.tile ? '▦' : MARKS[thing.kind]}
        </span>
      )}
      {badges && <span data-badges style={{ position: 'absolute', bottom: -4, right: -6, fontSize: 11, padding: '0 2px', borderRadius: 4, background: 'rgba(0,0,0,.65)', color: '#fff', pointerEvents: 'none' }}>{badges}</span>}
      {thing.kind === 'door' && <span title="The player comes out this way" style={{ position: 'absolute', fontSize: 10, lineHeight: '12px', color: '#fff', textShadow: '0 0 3px #000', transform: `rotate(${TURN[thing.direction] ?? 0}deg)`, ...EDGE[thing.direction] }}>▼</span>}
      {warning && <span style={{ position: 'absolute', top: -8, right: -8, fontSize: 14 }}>⚠️</span>}
      {(selected || spot || thing.kind === 'character') && (
        <span className="label" style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', fontSize: 11, padding: '0 4px', borderRadius: 4, background: 'rgba(0,0,0,.7)', color: '#fff', pointerEvents: 'none' }}>
          {thing.name}
        </span>
      )}
    </div>
  );
});
ThingNodeView.displayName = 'ThingNodeView';

const AreaNodeView = memo(({ data, selected }: NodeProps<AreaNode>) => {
  const { thing, index, rect, onResize } = data;
  return (
    <div data-thing={thing.id} title={thing.name} style={{ width: '100%', height: '100%', boxSizing: 'border-box', border: `2px ${selected ? 'solid' : 'dashed'} rgba(255,196,84,.9)`, background: `rgba(255,196,84,${selected ? 0.28 : 0.14})`, borderRadius: 3 }}>
      <NodeResizer
        isVisible={!!selected}
        minWidth={TILE}
        minHeight={TILE}
        color="#ffc454"
        onResizeEnd={(_, size) => {
          const x = Math.max(0, Math.round(size.x / TILE));
          const y = Math.max(0, Math.round(size.y / TILE));
          const next = { x, y, w: Math.max(1, Math.round((size.x + size.width) / TILE) - x), h: Math.max(1, Math.round((size.y + size.height) / TILE) - y) };
          if (JSON.stringify(next) !== JSON.stringify(rect)) onResize(index, next);
        }}
      />
      {index === 0 && <span style={{ position: 'absolute', top: 2, left: 5, fontSize: 12, color: '#fff', textShadow: '0 0 3px #000, 0 0 3px #000', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{thing.name}</span>}
    </div>
  );
});
AreaNodeView.displayName = 'AreaNodeView';

const SightNodeView = memo(({ data }: NodeProps<SightNode>) => (
  <div data-sight={data.tiles} style={{ width: '100%', height: '100%', boxSizing: 'border-box', background: 'rgba(255,214,64,.28)', border: '1px dashed rgba(255,214,64,.9)', borderRadius: 3 }} />
));
SightNodeView.displayName = 'SightNodeView';

export const NODE_TYPES = { picture: PictureNodeView, thing: ThingNodeView, area: AreaNodeView, sight: SightNodeView };
