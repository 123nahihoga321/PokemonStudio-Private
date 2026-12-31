import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Controls, ReactFlow, SelectionMode, useNodesState, useReactFlow, type NodeChange } from '@xyflow/react';
import { useNavigate } from 'react-router-dom';
import { checkpointTitle } from '@utils/checkpoints/checkpointFacts';
import { useGraphMenu } from '@components/graph/GraphMenu';
import { DELETE_KEYS, isDialogOpen, isTextField, useGraphKeys } from '@components/graph/graphKeys';
import { historyMenuItems } from '@components/graph/GraphToolbar';
import type { StudioDirection, StudioMapRect } from '@modelEntities/eventPlacements';
import { showNotification } from '@utils/showNotification';
import { activityOf, legsOf, stopTile, strollSquare } from '@utils/map/activities';
import { addArea, addStop, changeArea, copyThings, moveStop, moveThings, pasteThings, removeStop, removeThings, thingRef, turnThings, type MapClipboard, type Tile } from '@utils/map/mapEdits';
import { MapDraft } from '@utils/map/mapDraft';
import { isThing, isWall, jobsOfThing, neighbours, type MapThing } from '@utils/map/mapThings';
import { sightTiles } from '@utils/map/mapJobs';
import { jobOf } from '@modelEntities/job';
import { newCrowd } from '@modelEntities/crowd';
import { firstType } from './CrowdPart';
import { useGlobalState } from '@src/GlobalStateProvider';
import { NODE_TYPES, type MapNode, type WaysNode } from './MapNodes';
import { TILE } from './Sprite';
import { goThrough, type MapView } from './useMapView';
import { WhatGoesHere } from './WhatGoesHere';

/** Kept while Studio is open, so things can be pasted on another map */
let clipboard: MapClipboard | undefined;

export type AreaTool =
  | {
      /** adds the next rectangle to this area; empty = a new one */
      area?: string;
      /** what becomes of the rectangle instead (a guard's area: H2.2) */
      use?: (draft: MapDraft, rect: StudioMapRect) => string | void;
      /** no rectangle: every click is the next stop of this person's round, until Esc (H3.1) */
      stopsOf?: string;
      /** no rectangle: the next click is a tile for this, once (H3.2b); say: what is being picked */
      pick?: { say: string; use: (tile: Tile & { map: number }) => void };
    }
  | undefined;
type Props = {
  view: MapView;
  /** the map has a picture */
  ready: boolean;
  version: number;
  tool: AreaTool;
  setTool: (tool: AreaTool) => void;
  showNeighbours: boolean;
  /** a thing picked in a list: bring it into view */
  focus: { id: string; at: number } | undefined;
  onOpenEditor: (id: string) => void;
  /** asks where a new door leads */
  onPickTarget: (id: string) => void;
  children?: React.ReactNode;
};

const nodeThing = (id: string) => id.replace(/\/\d+$/, '');
const ARROWS: Record<string, Tile> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
const QUARTER: Record<number, StudioDirection> = { 2: 4, 4: 8, 8: 6, 6: 2 };
const DIRECTIONS = [2, 4, 6, 8] as const;
const STEPS: Record<number, Tile> = { 2: { x: 0, y: 1 }, 4: { x: -1, y: 0 }, 6: { x: 1, y: 0 }, 8: { x: 0, y: -1 } };

export const MapCanvas = ({ view, ready, version, tool, setTool, showNeighbours, focus, onOpenEditor, onPickTarget, children }: Props) => {
  const { map, size, things, old, showOld, looks, crowds, problems, selected, select, change, projectData, history } = view;
  const [state] = useGlobalState();
  const flow = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const hover = useRef<Tile | undefined>(undefined);
  const { openMenu, menu } = useGraphMenu();
  const [adding, setAdding] = useState<{ tile: Tile; at: { left: number; top: number } } | undefined>();
  const [nodes, setNodes, onNodesChange] = useNodesState<MapNode>([]);
  useGraphKeys(history);

  const around = useMemo(() => (showNeighbours ? neighbours(projectData, map) : []), [showNeighbours, projectData, map]);
  // the ground can be pushed aside, never out of sight
  const extent = useMemo((): [[number, number], [number, number]] => {
    const rects = [{ x: 0, y: 0, w: size.width, h: size.height }, ...around.map(({ rect }) => rect)];
    const margin = 24;
    return [
      [(Math.min(...rects.map((r) => r.x)) - margin) * TILE, (Math.min(...rects.map((r) => r.y)) - margin) * TILE],
      [(Math.max(...rects.map((r) => r.x + r.w)) + margin) * TILE, (Math.max(...rects.map((r) => r.y + r.h)) + margin) * TILE],
    ];
  }, [around, size]);
  const onResize = useCallback(
    (id: string, index: number, rect: StudioMapRect) => {
      const ref = thingRef(id);
      if (ref?.kind !== 'a') return;
      change((draft) => changeArea(draft, ref.map, ref.key, { rects: (draft.file(ref.map).areas.find((area) => area.key === ref.key)?.rects ?? []).map((r, i) => (i === index ? rect : r)) }));
    },
    [change],
  );
  const warnings = useMemo(() => {
    const byThing = new Map<string, string>();
    problems.forEach(({ id, text, level }) => level === 'warning' && byThing.set(id, [byThing.get(id), text].filter(Boolean).join('\n')));
    return byThing;
  }, [problems]);

  // what is drawn; selection is added below so that picking someone does not redraw everyone
  const drawn = useMemo((): MapNode[] => {
    const picture = (id: string, target: typeof map, rect: StudioMapRect, label?: string): MapNode => ({
      id, type: 'picture', position: { x: rect.x * TILE, y: rect.y * TILE }, width: rect.w * TILE, height: rect.h * TILE, zIndex: -2,
      selectable: false, draggable: false, focusable: false, deletable: false, style: { pointerEvents: 'none' }, data: { map: target, version, ready: ready || !!label, label },
    });
    const thingNodes = [...things, ...(showOld ? old : [])].flatMap((thing): MapNode[] => {
      if (thing.kind === 'area')
        return thing.area.rects.map((rect, index) => ({
          id: `${thing.id}/${index}`, type: 'area', position: { x: rect.x * TILE, y: rect.y * TILE }, width: rect.w * TILE, height: rect.h * TILE, zIndex: -1,
          data: { thing, index, rect, onResize: (at: number, next: StudioMapRect) => onResize(thing.id, at, next), crowd: crowds.get(thing.area.key)?.number },
        }));
      const look = looks.get(thing.id);
      return [{
        id: thing.id, type: 'thing', position: { x: thing.x * TILE, y: thing.y * TILE }, width: TILE, height: TILE, zIndex: thing.kind === 'old' ? 0 : 1 + thing.y, draggable: thing.kind !== 'old', deletable: thing.kind !== 'old',
        data: { thing, look: look?.look ?? { sprite: '', tile: false }, here: look?.here ?? true, warning: warnings.get(thing.id) },
      }];
    });
    return [...around.map((other) => picture(`near:${other.map.dbSymbol}`, other.map, other.rect, view.data.mapName(other.map.id))), picture('ground', map, { x: 0, y: 0, w: size.width, h: size.height }), ...thingNodes];
  }, [things, old, showOld, looks, crowds, warnings, around, map, size, ready, version, onResize, view.data]);
  /** examples of the people in crowds: under everybody who is placed, those further down in front (H3.4) */
  const pickedArea = view.current?.kind === 'area' ? view.current.area.key : undefined;
  const filled = useMemo((): MapNode[] => [...crowds.values()].filter(({ number }) => number).map(({ area, people, number }) => ({
    id: `crowd:${area.key}`, type: 'crowd', position: { x: 0, y: 0 }, width: size.width * TILE, height: size.height * TILE, zIndex: 0, selectable: false, draggable: false, focusable: false, deletable: false, style: { pointerEvents: 'none' },
    data: { area: area.key, picked: area.key === pickedArea, people: people.slice(0, number).sort((a, b) => a.y - b.y) },
  })), [crowds, size, pickedArea]);
  /** what the picked trainer sees */
  const sight = useMemo((): MapNode[] => {
    const thing = view.current;
    const job = jobOf(jobsOfThing(thing), 'trainer');
    const tiles = thing && job ? sightTiles(map, thing, job) : [];
    if (!tiles.length) return [];
    const [x, y] = [Math.min(...tiles.map((tile) => tile.x)), Math.min(...tiles.map((tile) => tile.y))];
    const [w, h] = [Math.max(...tiles.map((tile) => tile.x)) - x + 1, Math.max(...tiles.map((tile) => tile.y)) - y + 1];
    return [{
      id: 'sight', type: 'sight', position: { x: x * TILE, y: y * TILE }, width: w * TILE, height: h * TILE, zIndex: 0, selectable: false, draggable: false, focusable: false, deletable: false, style: { pointerEvents: 'none' }, data: { tiles: tiles.length },
    }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.current, map]);
  /** what the picked person does: their round, or how far they stroll */
  const round = useMemo((): MapNode[] => {
    const thing = view.current;
    const activity = activityOf(thing);
    const plain = { selectable: false, focusable: false, deletable: false } as const;
    const ways = (data: WaysNode['data']): MapNode => ({ ...plain, id: 'ways', type: 'ways', position: { x: 0, y: 0 }, width: size.width * TILE, height: size.height * TILE, zIndex: 900, draggable: false, style: { pointerEvents: 'none' }, data });
    if (!thing || !activity || activity.kind === 'pose') return [];
    const file = projectData.eventPlacements?.[map.dbSymbol];
    if (activity.kind === 'stroll') return file?.areas.some(({ key }) => key === activity.area) ? [] : [ways({ legs: [], square: strollSquare(activity.within, thing, size) })];
    const tiles = activity.stops.map((stop) => stopTile(stop, thing, file));
    const legs = legsOf(projectData, map, thing);
    const closed = new Set(legs.filter(({ way }) => !way).map(({ to }) => to || tiles.length - 1));
    const middle = ({ x, y }: Tile) => `${(x + 0.5) * TILE},${(y + 0.5) * TILE}`;
    return [
      ways({ legs: legs.map(({ from, to, way }) => ({ closed: !way, points: [tiles[from], ...(way?.length ? way : [tiles[to]])].map(middle).join(' ') })) }),
      ...activity.stops.map((stop, i): MapNode => ({
        ...plain, id: `stop:${stop.key}`, type: 'stop', position: { x: tiles[i].x * TILE, y: tiles[i].y * TILE }, width: TILE, height: TILE, zIndex: 1000 + i, draggable: !stop.home, ...(stop.home && { style: { pointerEvents: 'none' as const } }),
        data: { owner: thing.id, stop: stop.key, number: i + 1, home: !!stop.home, closed: closed.has(i), name: (stop.spot && file?.spots.find(({ key }) => key === stop.spot)?.name) || '' },
      })),
    ];
  }, [view.current, projectData, map, size]);
  const redraw = useCallback(() => setNodes([...sight, ...round, ...filled, ...drawn.map((node) => (selected.includes(nodeThing(node.id)) ? { ...node, selected: true } : node))]), [drawn, sight, round, filled, selected, setNodes]);
  useEffect(redraw, [redraw]);

  // a new map: all of it in view
  useEffect(() => {
    void flow.fitBounds({ x: 0, y: 0, width: size.width * TILE, height: size.height * TILE }, { padding: 0.05 });
    setAdding(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map.dbSymbol]);
  useEffect(() => {
    const thing = focus && view.byId.get(focus.id);
    if (thing) void flow.setCenter((thing.x + 0.5) * TILE, (thing.y + 0.5) * TILE, { zoom: Math.max(1, flow.getZoom()), duration: 200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const tileAt = (event: { clientX: number; clientY: number }): Tile => {
    const { x, y } = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false });
    return { x: Math.floor(x / TILE), y: Math.floor(y / TILE) };
  };
  const onMap = ({ x, y }: Tile) => x >= 0 && y >= 0 && x < size.width && y < size.height;
  const showTile = (tile: Tile) => {
    hover.current = tile;
    if (!readout.current) return;
    const other = around.find(({ rect }) => tile.x >= rect.x && tile.y >= rect.y && tile.x < rect.x + rect.w && tile.y < rect.y + rect.h);
    const wall = isWall(map, tile.x, tile.y);
    readout.current.textContent = onMap(tile) ? `x ${tile.x}, y ${tile.y}${wall === undefined ? '' : wall ? ' · wall' : ' · walkable'}` : other ? `${view.data.mapName(other.map.id)} (double-click to go there)` : '';
    readout.current.style.display = readout.current.textContent ? 'block' : 'none';
  };
  const openAdd = (event: { clientX: number; clientY: number }) => {
    const tile = tileAt(event);
    const frame = box.current?.getBoundingClientRect();
    if (!onMap(tile) || !frame) return setAdding(undefined);
    select([]);
    return setAdding({ tile, at: { left: event.clientX - frame.left + 6, top: event.clientY - frame.top + 6 } });
  };

  // ---- edits on the selection --------------------------------------------------------------------------------------------
  const editable = selected.filter((id) => thingRef(id));
  const copy = (ids = editable) => {
    if (!ids.length) return false;
    const { left, ...copied } = copyThings(new MapDraft(state), ids);
    if (left) showNotification('info', 'Copy', left === 1 ? 'A named character is one person and is not copied. Click a tile › Person to give them another place.' : `${left} named characters are not copied: each is one person.`);
    if (!copied.items.length) return false;
    clipboard = copied;
    return true;
  };
  const paste = (at?: Tile) => {
    if (!clipboard) return;
    const source = clipboard;
    const target = at ?? (hover.current && onMap(hover.current) ? hover.current : { x: source.at.x + 1, y: source.at.y + 1 });
    change((draft) => pasteThings(draft, map.dbSymbol, source, target, size));
  };
  const duplicate = () => {
    const kept = clipboard;
    if (copy() && clipboard) paste({ x: Math.min(clipboard.at.x + 1, size.width - 1), y: clipboard.at.y });
    clipboard = kept ?? clipboard;
  };
  const remove = (ids = editable) => {
    if (!ids.length) return;
    change((draft) => removeThings(draft, ids));
    select([]);
  };
  // somebody else was picked: the clicks are no longer theirs
  const stopsOf = tool?.stopsOf;
  useEffect(() => {
    if (stopsOf && view.current?.id !== stopsOf) setTool(undefined);
  }, [stopsOf, view.current, setTool]);
  /** a stop is being dragged: whoever goes round there stays picked */
  const holdsStop = useRef(false);

  const actions = useRef({ copy, paste, duplicate, remove, editable, setTool, setAdding, select, change, size, adding: !!stopsOf || !!tool?.pick });
  actions.current = { copy, paste, duplicate, remove, editable, setTool, setAdding, select, change, size, adding: !!stopsOf || !!tool?.pick };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const act = actions.current;
      if (event.key === 'Escape' && act.adding && !isDialogOpen()) return act.setTool(undefined); // also right after the button at the side
      // keys belong to the field, dialog or panel button that has the focus
      const focused = document.activeElement;
      if (isTextField(event.target) || isDialogOpen() || (focused && focused !== document.body && !focused.closest('.react-flow'))) return;
      const key = event.key.toLowerCase();
      const done = () => event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        if (key === 'c' && act.copy()) done();
        if (key === 'x' && act.copy()) (done(), act.remove());
        if (key === 'v') (done(), act.paste());
        if (key === 'd') (done(), act.duplicate());
        return;
      }
      if (DELETE_KEYS.includes(event.key) && act.editable.length) (done(), act.remove());
      if (event.key === 'Escape') (act.setTool(undefined), act.select([]));
      if (ARROWS[event.key] && act.editable.length) (done(), act.change((draft) => moveThings(draft, act.editable, ARROWS[event.key], act.size)));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ---- playing from here (H4.1) ------------------------------------------------------------------------------------------
  const navigate = useNavigate();
  const { checkpoints, playFrom } = view;
  const free = (tile: Tile) => onMap(tile) && !isWall(map, tile.x, tile.y) && !things.some((thing) => !['spot', 'area'].includes(thing.kind) && looks.get(thing.id)?.here && thing.x === tile.x && thing.y === tile.y);
  const playItems = (tile: Tile, direction: StudioDirection, where = 'here') => [
    { label: `▶ Play from ${where}`, disabled: !onMap(tile), run: () => playFrom({ ...tile, direction }) },
    {
      label: 'New checkpoint here…', disabled: !onMap(tile), run: () => {
        const { chosen } = checkpoints;
        const { name: _, dbSymbol: __, ...from } = chosen ?? {};
        checkpoints.choose(checkpoints.create({ ...from, facts: { ...chosen?.facts, ...view.changes() }, place: { ...tile, direction, map: map.id } }).dbSymbol);
        view.resetSituation();
        navigate('/world/checkpoints');
      },
    },
    ...(checkpoints.chosen ? [{ label: `Move “${checkpointTitle(checkpoints.chosen, view.data).slice(0, 24)}” ${where}`, disabled: !onMap(tile), run: () => checkpoints.chosen && checkpoints.write({ ...checkpoints.chosen, place: { ...tile, direction, map: map.id } }) }] : []),
  ];
  /** On the tile of a spot or in an area; in front of a person or thing, looking at it, or on another side when that is taken */
  const playNear = (event: { clientX: number; clientY: number }, thing: MapThing) => {
    if (thing.kind === 'area') return playItems(tileAt(event), 2);
    if (thing.kind === 'spot') return playItems({ x: thing.x, y: thing.y }, (DIRECTIONS.find((side) => side === thing.direction) ?? 2) as StudioDirection);
    const facing = DIRECTIONS.find((side) => side === thing.direction) ?? 2;
    const sides = [facing, ...DIRECTIONS.filter((side) => side !== facing)].map((side) => ({ side, tile: { x: thing.x + STEPS[side].x, y: thing.y + STEPS[side].y } }));
    const { side, tile } = sides.find((entry) => free(entry.tile)) ?? sides[0];
    return playItems(tile, (10 - side) as StudioDirection, `${side === facing ? 'in front of' : 'beside'} ${isThing(thing) ? 'it' : 'them'}`);
  };

  const nodeMenu = (event: MouseEvent | React.MouseEvent, thing: MapThing | undefined) => {
    if (!thing) return;
    const ids = selected.includes(thing.id) ? editable : [thing.id].filter((id) => thingRef(id));
    if (!selected.includes(thing.id)) select([thing.id]);
    const turning = ids.length > 0 && thing.kind !== 'area';
    openMenu(event, [
      ...(ids.length > 1 ? [] : playNear(event, thing)),
      ...(ids.length === 1 && thing.kind !== 'spot' && thing.kind !== 'area' && !isThing(thing) ? [{ label: 'Open full editor', run: () => onOpenEditor(thing.id) }] : []),
      { label: 'Turn', disabled: !turning, run: () => change((draft) => turnThings(draft, ids, QUARTER[thing.direction] ?? 2)) },
      { label: 'Copy', keys: 'Ctrl+C', disabled: !ids.length, run: () => copy(ids) },
      { label: 'Cut', keys: 'Ctrl+X', disabled: !ids.length, run: () => void (copy(ids) && remove(ids)) },
      { label: 'Delete', keys: 'Delete', danger: true, disabled: !ids.length, run: () => remove(ids) },
      ...historyMenuItems(history),
    ]);
  };

  return (
    <div
      ref={box}
      style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, background: '#15151b' }}
      onMouseMove={(event) => showTile(tileAt(event))}
      onPointerDownCapture={(event) => {
        holdsStop.current = event.target instanceof Element && !!event.target.closest('[data-stop]');
      }}
      onDoubleClick={(event) => {
        const tile = tileAt(event);
        const other = around.find(({ rect }) => tile.x >= rect.x && tile.y >= rect.y && tile.x < rect.x + rect.w && tile.y < rect.y + rect.h);
        if (other && !onMap(tile)) view.openMap(other.map.dbSymbol);
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={NODE_TYPES}
        onNodesChange={(changes: NodeChange<MapNode>[]) => {
          onNodesChange(changes.filter((entry) => entry.type !== 'remove'));
          const picks = changes.filter((entry) => entry.type === 'select');
          if (!picks.length || holdsStop.current) return;
          const next = new Set(selected);
          picks.forEach((entry) => (entry.selected ? next.add(nodeThing(entry.id)) : next.delete(nodeThing(entry.id))));
          select([...next]);
        }}
        onNodeDragStop={(_, node, moved) => {
          if (node.type === 'stop') {
            const { owner, stop } = node.data;
            const to = { x: Math.min(Math.max(Math.round(node.position.x / TILE), 0), size.width - 1), y: Math.min(Math.max(Math.round(node.position.y / TILE), 0), size.height - 1) };
            change((draft) => moveStop(draft, map.dbSymbol, owner, stop, to));
            return redraw();
          }
          const start = drawn.find((entry) => entry.id === node.id)?.position;
          if (!start) return;
          const by = { x: Math.round((node.position.x - start.x) / TILE), y: Math.round((node.position.y - start.y) / TILE) };
          if (by.x || by.y) change((draft) => moveThings(draft, [...new Set(moved.map((entry) => nodeThing(entry.id)))], by, size));
          redraw(); // back on the grid, also when the edge of the map stopped it
        }}
        onPaneClick={openAdd}
        onPaneContextMenu={(event) => {
          const tile = tileAt(event);
          const at = { clientX: event.clientX, clientY: event.clientY };
          openMenu(event, [
            ...playItems(tile, 2),
            { label: 'Place something here…', disabled: !onMap(tile), run: () => openAdd(at) },
            { label: 'Paste', keys: 'Ctrl+V', disabled: !clipboard || !onMap(tile), run: () => paste(tile) },
            ...historyMenuItems(history),
          ]);
        }}
        onNodeContextMenu={(event, node) => {
          if (node.type !== 'stop') return nodeMenu(event, 'thing' in node.data ? node.data.thing : undefined);
          const { owner, stop, number } = node.data;
          return openMenu(event, [{ label: `Remove stop ${number}`, danger: true, run: () => change((draft) => removeStop(draft, owner, stop)) }, ...historyMenuItems(history)]);
        }}
        onSelectionContextMenu={(event, chosen) => nodeMenu(event, view.byId.get(nodeThing(chosen[0]?.id ?? '')))}
        onNodeDoubleClick={(_, node) => {
          const thing = 'thing' in node.data ? node.data.thing : undefined;
          if (thing?.kind === 'door') return goThrough(view, thing);
          if (thing && !isThing(thing) && !['spot', 'area', 'old'].includes(thing.kind)) onOpenEditor(thing.id);
          return undefined;
        }}
        snapToGrid
        snapGrid={[TILE, TILE]}
        translateExtent={extent}
        minZoom={0.05}
        maxZoom={4}
        zoomOnDoubleClick={false}
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        selectionMode={SelectionMode.Partial}
        elevateNodesOnSelect={false} // a picked area stays under the people in it
        deleteKeyCode={null}
        disableKeyboardA11y
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} style={{ width: 'auto', right: 'auto' }} />
        {menu}
      </ReactFlow>
      {stopsOf && <StopPicking tileAt={tileAt} onPick={(tile) => onMap(tile) && change((draft) => addStop(draft, map.dbSymbol, stopsOf, tile))} />}
      {tool?.pick && (
        <StopPicking
          tileAt={tileAt}
          say={tool.pick.say}
          onPick={(tile) => {
            if (!onMap(tile)) return;
            setTool(undefined);
            tool.pick?.use({ ...tile, map: map.id });
          }}
        />
      )}
      {tool && !stopsOf && !tool.pick && <AreaDrawing tileAt={tileAt} size={size} onDrawn={(rect) => {
        const ref = tool.area ? thingRef(tool.area) : undefined;
        setTool(undefined);
        change((draft) => {
          if (tool.use) return tool.use(draft, rect);
          if (ref?.kind !== 'a') return addArea(draft, map.dbSymbol, [rect]);
          changeArea(draft, ref.map, ref.key, { rects: [...(draft.file(ref.map).areas.find((area) => area.key === ref.key)?.rects ?? []), rect] });
          return tool.area;
        });
      }} toScreen={(tile) => {
        const frame = box.current?.getBoundingClientRect();
        const point = flow.flowToScreenPosition({ x: tile.x * TILE, y: tile.y * TILE });
        return { x: point.x - (frame?.left ?? 0), y: point.y - (frame?.top ?? 0) };
      }} />}
      {adding && <WhatGoesHere key={`${adding.tile.x},${adding.tile.y}`} view={view} tile={adding.tile} at={adding.at} onClose={() => setAdding(undefined)} onDrawArea={() => setTool({})} onDrawCrowd={() => setTool({ use: (draft, rect) => addArea(draft, map.dbSymbol, [rect], 'crowd', newCrowd(firstType(view))) })} onPickTarget={onPickTarget} />}
      <div ref={readout} className="muted" style={{ display: 'none', position: 'absolute', right: 8, bottom: 6, padding: '2px 6px', borderRadius: 4, background: 'rgba(0,0,0,.55)', pointerEvents: 'none', fontSize: 12 }} />
      {children}
    </div>
  );
};

/** Every click is the next stop of a round, or the one tile that is asked for */
const StopPicking = ({ tileAt, onPick, say }: { say?: string; tileAt: (event: React.PointerEvent) => Tile; onPick: (tile: Tile) => void }) => (
  <div aria-label={say ? 'Pick a tile' : 'Add stops'} style={{ position: 'absolute', inset: 0, zIndex: 10, cursor: 'crosshair', touchAction: 'none' }} onPointerUp={(event) => event.button === 0 && onPick(tileAt(event))}>
    <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,.7)', color: '#fff', borderRadius: 6, padding: '4px 10px' }}>{say ?? 'Click where they go next, one stop after the other. Esc when done.'}</div>
  </div>
);

/** Drag a rectangle over the ground */
const AreaDrawing = ({ tileAt, toScreen, size, onDrawn }: { tileAt: (event: React.PointerEvent) => Tile; toScreen: (tile: Tile) => Tile; size: { width: number; height: number }; onDrawn: (rect: StudioMapRect) => void }) => {
  const [from, setFrom] = useState<Tile | undefined>();
  const [to, setTo] = useState<Tile>({ x: 0, y: 0 });
  const clamp = ({ x, y }: Tile): Tile => ({ x: Math.min(Math.max(x, 0), size.width - 1), y: Math.min(Math.max(y, 0), size.height - 1) });
  const rect = from && { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), w: Math.abs(from.x - to.x) + 1, h: Math.abs(from.y - to.y) + 1 };
  const corner = rect && toScreen(rect);
  const end = rect && toScreen({ x: rect.x + rect.w, y: rect.y + rect.h });
  return (
    <div
      aria-label="Draw an area"
      style={{ position: 'absolute', inset: 0, zIndex: 10, cursor: 'crosshair', touchAction: 'none' }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setFrom(clamp(tileAt(event)));
        setTo(clamp(tileAt(event)));
      }}
      onPointerMove={(event) => from && setTo(clamp(tileAt(event)))}
      onPointerUp={() => rect && onDrawn(rect)}
    >
      <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,.7)', color: '#fff', borderRadius: 6, padding: '4px 10px' }}>Drag over the ground to draw the area. Esc to stop.</div>
      {rect && corner && end && (
        <div style={{ position: 'absolute', left: corner.x, top: corner.y, width: end.x - corner.x, height: end.y - corner.y, border: '2px solid #ffc454', background: 'rgba(255,196,84,.3)' }}>
          <span style={{ color: '#fff', textShadow: '0 0 3px #000', padding: 2 }}>
            {rect.w} × {rect.h}
          </span>
        </div>
      )}
    </div>
  );
};
