import React, { useMemo, useState } from 'react';
import { thingRef } from '@utils/map/mapEdits';
import { KIND_LABELS, type MapThing } from '@utils/map/mapThings';
import { VirtualList } from '@components/worldLogic/WorldShell';
import { Facing, Part, Problems } from './cardParts';
import type { AreaTool } from './MapCanvas';
import { MARKS } from './MapNodes';
import { Sprite } from './Sprite';
import { MANY, ThingCard } from './ThingCard';
import type { MapView } from './useMapView';

type Props = { view: MapView; tab: 'things' | 'problems'; setTab: (tab: 'things' | 'problems') => void; onFocus: (id: string) => void; onOpenEditor: (id: string) => void; tool: AreaTool; setTool: (tool: AreaTool) => void; onPickTarget: (id: string) => void };
const ORDER: MapThing['kind'][] = ['character', 'person', 'door', 'item', 'rest', 'sign', 'event', 'spot', 'area', 'old'];

/** Right of the map: the card of what is picked, else everything on this map and what is wrong */
export const MapSidePanel = ({ view, tab, setTab, onFocus, onOpenEditor, tool, setTool, onPickTarget }: Props) => {
  const { selected, current } = view;
  const pick = (id: string) => {
    view.select([id]);
    onFocus(id);
  };
  return (
    <div style={{ width: 380, flex: 'none', borderLeft: '1px solid var(--line)', background: 'var(--card)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {current ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
          <button type="button" style={{ marginBottom: 8 }} onClick={() => view.select([])}>
            ‹ Everything on this map
          </button>
          <ThingCard key={current.id} view={view} thing={current} onOpenEditor={onOpenEditor} tool={tool} setTool={setTool} onPickTarget={onPickTarget} />
        </div>
      ) : selected.length > 1 ? (
        <ManyCard view={view} />
      ) : (
        <>
          <div style={{ display: 'flex', gap: 2, padding: 6, borderBottom: '1px solid var(--line)' }}>
            <button type="button" className="tab" disabled={tab === 'things'} onClick={() => setTab('things')}>
              On this map ({view.things.length})
            </button>
            <button type="button" className="tab" disabled={tab === 'problems'} onClick={() => setTab('problems')}>
              {view.problems.length ? `⚠ ${view.problems.length}` : 'No problems'}
            </button>
          </div>
          {tab === 'things' ? <ThingList view={view} onPick={pick} /> : <ProblemList view={view} onPick={pick} />}
        </>
      )}
    </div>
  );
};

const ThingList = ({ view, onPick }: { view: MapView; onPick: (id: string) => void }) => {
  const [query, setQuery] = useState('');
  const { things, old, showOld, looks } = view;
  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return [...things, ...(showOld ? old : [])]
      .filter((thing) => words.every((word) => `${thing.name} ${KIND_LABELS[thing.kind]} ${'placement' in thing ? `${thing.placement.alias} ${thing.placement.event}` : ''}`.toLowerCase().includes(word)))
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name) || a.y - b.y || a.x - b.x);
  }, [things, old, showOld, query]);
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
      <input aria-label="Find on this map" placeholder="Find on this map" value={query} onChange={(e) => setQuery(e.target.value)} />
      {!rows.length && <div className="muted">{query ? 'Nothing found.' : 'Nobody here yet. Click a tile of the map to put someone or something there.'}</div>}
      <div style={{ flex: 1, minHeight: 0 }}>
        <VirtualList
          items={rows}
          rowHeight={30}
          height="100%"
          getKey={(thing) => thing.id}
          renderRow={(thing) => {
            const look = looks.get(thing.id);
            return (
              <div role="button" data-row={thing.id} style={{ display: 'flex', gap: 8, alignItems: 'center', height: 28, padding: '0 6px', cursor: 'pointer', borderRadius: 6, opacity: look?.here === false ? 0.5 : 1 }} onClick={() => onPick(thing.id)}>
                <span style={{ width: 24, flex: 'none', display: 'flex', justifyContent: 'center' }}>{look?.look.sprite ? <Sprite name={look.look.sprite} direction={2} fit={24} /> : thing.kind === 'person' || thing.kind === 'character' ? '👤' : MARKS[thing.kind]}</span>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{thing.name}</span>
                <span className="muted" style={{ fontSize: 11 }}>
                  {look?.here === false ? 'not now · ' : ''}
                  {thing.kind === 'area' && thing.area.crowd ? `👥 ${view.crowds.get(thing.area.key)?.number ?? 0} · ` : ''}
                  {thing.x},{thing.y}
                </span>
              </div>
            );
          }}
        />
      </div>
    </div>
  );
};

const ProblemList = ({ view, onPick }: { view: MapView; onPick: (id: string) => void }) => (
  <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
    {!view.problems.length && <div className="muted">Nothing to fix on this map.</div>}
    <Problems problems={view.problems.map((problem) => ({ ...problem, text: `${view.byId.get(problem.id)?.name ?? ''}: ${problem.text}` })).sort((a, b) => Number(a.level === 'info') - Number(b.level === 'info'))} onPick={onPick} />
  </div>
);

const ManyCard = ({ view }: { view: MapView }) => {
  const ids = view.selected.filter((id) => thingRef(id));
  const { remove, turn } = MANY(view, ids);
  return (
    <div style={{ padding: 10 }}>
      <Part title={`${view.selected.length} things`}>
        <div className="muted" style={{ marginBottom: 8 }}>
          Drag one to move them all, or use the arrow keys. Ctrl+C copies them, Ctrl+V pastes at the mouse, on this map or another.
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Facing value={0} onChange={turn} />
          <button type="button" className="danger" style={{ marginLeft: 'auto' }} onClick={remove}>
            Delete them
          </button>
        </div>
      </Part>
    </div>
  );
};
