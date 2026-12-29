import React, { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Controls, ReactFlow, useReactFlow, ViewportPortal } from '@xyflow/react';
import type { StudioMap } from '@modelEntities/map';
import { useResourceImageSrc } from '@components/ResourceImage';
import { useGraphMenu, type GraphMenuItem } from '@components/graph/GraphMenu';
import { NODE_TYPES, type MapNode } from '@components/world/mapView/MapNodes';
import { Sprite, TILE } from '@components/world/mapView/Sprite';
import type { StudioScreenBlock } from '@modelEntities/conversation';
import type { ProjectData } from '@src/GlobalStateProvider';
import { CENTER, PLAYER, VIEW, type StagePerson, type StageWay } from '@utils/dialogue/stageMoments';
import { mapSize } from '@utils/map/mapGround';
import { isInside } from '@utils/map/linkedMaps';
import { neighbours } from '@utils/map/mapThings';
import type { Tile } from '@utils/map/mapEdits';
import { StageLayerStyle } from './StageStyle';

// The map of the stage (Habitat H5.3): the picture the map view shows, and on it one moment of a scene. It draws what it is told and says what the mouse
// does; what that means is decided in SceneStage.tsx. While a scene is played only what moves is touched, not the whole page: 60 times a second.

export type ShownPerson = StagePerson & { part?: number };
export type StagePicture = {
  map: StudioMap;
  people: ShownPerson[];
  /** what the camera looks at */
  camera: Tile;
  ways?: StageWay[];
  /** bends of the first way: which one, and where */
  bends?: { index: number; tile: Tile }[];
  /** "2.4 s" at the end of the first way */
  seconds?: string;
  wrong?: boolean;
  screen?: StudioScreenBlock;
  picture?: string;
  /** black bars at the top and bottom (H5.4) */
  bars?: boolean;
  bubble?: { who: string[]; sign: string };
  /** what a step does that cannot be seen: "gives Potion" */
  told?: string;
  words?: React.ReactNode;
  /** tiles the scene can begin on ("Try every start") */
  starts?: { id: string; tile: Tile; state: 'open' | 'fine' | 'bad'; current: boolean }[];
};
/** What was let go where */
export type StageDrop = { what: 'person'; key: string } | { what: 'end' } | { what: 'pull'; step: number } | { what: 'bend'; index: number } | { what: 'camera' };
export type StageCanvasHandle = {
  /** people and camera between two steps */
  show: (people: ShownPerson[], camera: Tile) => void;
  menu: (at: { clientX: number; clientY: number }, items: GraphMenuItem[]) => void;
};
type Props = {
  ref: React.Ref<StageCanvasHandle>;
  projectData: ProjectData;
  shown: StagePicture;
  center?: Tile;
  ready: boolean;
  version: number;
  mapName: (id: number) => string;
  picked: string | undefined;
  /** the stage is played: the mouse only stops it */
  playing: boolean;
  onPick: (key: string) => void;
  onTile: (tile: Tile, at: { clientX: number; clientY: number }) => void;
  onDrop: (what: StageDrop, tile: Tile, at: { clientX: number; clientY: number }) => void;
  onUnbend: (index: number) => void;
  onStart: (id: string) => void;
  children?: React.ReactNode;
};

const at = ({ x, y }: Tile): React.CSSProperties => ({ transform: `translate(${x * TILE}px, ${y * TILE}px)` });
const ROWS: Record<number, number> = { 2: 0, 4: 1, 6: 2, 8: 3 };
/** Which part of which picture shows somebody now */
const lookOf = ({ sprite, direction, pose, part }: ShownPerson) => (pose ? { name: pose.picture, direction: pose.direction || direction, column: pose.motion === 'still' ? pose.column - 1 : 3 } : { name: sprite, direction, column: part ?? 0 });

export const StageCanvas = ({ ref, projectData, shown, center = CENTER, ready, version, mapName, picked, playing, onPick, onTile, onDrop, onUnbend, onStart, children }: Props) => {
  const { map, people, camera, ways = [] } = shown;
  const flow = useReactFlow();
  const box = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const { openMenu, menu } = useGraphMenu();
  const size = useMemo(() => mapSize(map), [map]);
  const [dragged, setDragged] = useState<{ what: StageDrop; tile: Tile } | undefined>();

  const around = useMemo(() => neighbours(projectData, map), [projectData, map]);
  const nodes = useMemo((): MapNode[] => {
    const picture = (id: string, target: StudioMap, rect: { x: number; y: number; w: number; h: number }, label?: string): MapNode => ({
      id, type: 'picture', position: { x: rect.x * TILE, y: rect.y * TILE }, width: rect.w * TILE, height: rect.h * TILE, zIndex: -2,
      selectable: false, draggable: false, focusable: false, deletable: false, style: { pointerEvents: 'none' }, data: { map: target, version, ready: ready || !!label, label },
    });
    return [...around.map((other) => picture(`near:${other.map.dbSymbol}`, other.map, other.rect, mapName(other.map.id))), picture('ground', map, { x: 0, y: 0, w: size.width, h: size.height })];
  }, [around, map, size, ready, version, mapName]);

  /** The corner of what the camera shows */
  const corner = (looked: Tile): Tile => ({ x: looked.x - center.x, y: looked.y - center.y });
  const frame = corner(camera);
  // another map, or a step whose camera or way one cannot see: they are brought into view, else the map stays where the author has it
  const seen = useRef<StudioMap | undefined>(undefined);
  const [first] = ways;
  const wayKey = first && [first.who, first.from.x, first.from.y, first.steps.length].join();
  useEffect(() => {
    const view = box.current?.getBoundingClientRect();
    if (!view) return;
    const visible = ({ x, y }: Tile) => { const point = flow.flowToScreenPosition({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }); return point.x > view.left && point.x < view.right && point.y > view.top && point.y < view.bottom; };
    const points = first ? [first.from, ...first.steps.filter(({ x, y }) => x >= 0 && y >= 0 && x < size.width && y < size.height)] : [];
    const fresh = seen.current !== map;
    seen.current = map;
    // most of what the camera shows; closer up than that, its middle is enough
    const close = VIEW.width * TILE * flow.getZoom() > view.width || VIEW.height * TILE * flow.getZoom() > view.height;
    const inner = [3, VIEW.width - 4].flatMap((x) => [2, VIEW.height - 3].map((y) => ({ x: frame.x + x, y: frame.y + y })));
    if (!fresh && visible(camera) && (close || inner.every(visible)) && points.every(visible)) return;
    if (!fresh && close && points.every(visible)) return void flow.setCenter((camera.x + 0.5) * TILE, (camera.y + 0.5) * TILE, { zoom: flow.getZoom(), duration: 250 });
    const [xs, ys] = [[frame.x, frame.x + VIEW.width, ...points.flatMap(({ x }) => [x, x + 1])], [frame.y, frame.y + VIEW.height, ...points.flatMap(({ y }) => [y, y + 1])]];
    // room for the handle of the camera above it, and for the notes at the bottom
    const [x, y, bottom] = [Math.min(...xs), Math.min(...ys) - 1.2, Math.max(...ys) + 2];
    void flow.fitBounds({ x: x * TILE, y: y * TILE, width: (Math.max(...xs) - x) * TILE, height: (bottom - y) * TILE }, { padding: 0.03, duration: fresh ? 0 : 250 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, camera.x, camera.y, wayKey]);

  // ---- while it is played ---------------------------------------------------------------------------------------------------------------------
  const last = useRef<{ people: ShownPerson[]; camera: Tile } | undefined>(undefined);
  const draw = (moving: ShownPerson[], looked: Tile) => {
    const root = layer.current;
    if (!root) return;
    moving.forEach((one) => {
      const node = root.querySelector<HTMLElement>(`[data-stage="${CSS.escape(one.key)}"]`);
      if (!node) return;
      node.style.transform = at(one).transform as string;
      const sprite = node.querySelector<HTMLElement>('.sprite');
      const { direction, column } = lookOf(one);
      if (sprite) sprite.style.backgroundPosition = `${-parseFloat(sprite.style.width) * column}px ${-parseFloat(sprite.style.height) * (ROWS[direction] ?? 0)}px`;
    });
    root.querySelectorAll<HTMLElement>('.frame').forEach((picture) => (picture.style.transform = at(corner(looked)).transform as string));
  };
  useImperativeHandle(ref, () => ({
    show: (moving, looked) => {
      last.current = { people: moving, camera: looked };
      draw(moving, looked);
    },
    menu: (place, items) => openMenu({ ...place, preventDefault: () => {} } as unknown as MouseEvent, items),
  }));
  // React puts everyone where the step began: back to where they are
  useLayoutEffect(() => {
    if (playing && last.current) draw(last.current.people, last.current.camera);
    if (!playing) last.current = undefined;
  });

  // ---- the mouse ---------------------------------------------------------------------------------------------------------------------------------
  const tileAt = (event: { clientX: number; clientY: number }): Tile => {
    const { x, y } = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false });
    return { x: Math.floor(x / TILE), y: Math.floor(y / TILE) };
  };
  const onMap = (tile: Tile) => isInside(size, tile) || around.some(({ rect }) => isInside({ width: rect.w, height: rect.h }, { x: tile.x - rect.x, y: tile.y - rect.y }));
  /** Pressed on something: let go somewhere else it was dragged there, else it was a click */
  const grab = (event: React.PointerEvent, what: StageDrop, onClick?: () => void) => {
    if (event.button !== 0 || playing) return;
    event.stopPropagation();
    const begin = { x: event.clientX, y: event.clientY };
    const from = tileAt(event);
    // the camera is held at its handle, not in its middle
    const by = what.what === 'camera' ? { x: camera.x - from.x, y: camera.y - from.y } : { x: 0, y: 0 };
    const tileOf = (e: PointerEvent) => { const tile = tileAt(e); return { x: Math.round(tile.x + by.x), y: Math.round(tile.y + by.y) }; };
    let moved = false;
    const move = (e: PointerEvent) => {
      moved ||= Math.hypot(e.clientX - begin.x, e.clientY - begin.y) > 5;
      if (moved) setDragged({ what, tile: tileOf(e) });
    };
    const done = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', cancel, true);
      setDragged(undefined);
    };
    const up = (e: PointerEvent) => {
      done();
      if (!moved) return onClick?.();
      // letting go is no click on the ground below
      const swallow = (click: MouseEvent) => click.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true));
      const tile = tileOf(e);
      if (what.what === 'camera' ? tile.x !== camera.x || tile.y !== camera.y : onMap(tile) && (tile.x !== from.x || tile.y !== from.y)) onDrop(what, tile, { clientX: e.clientX, clientY: e.clientY });
      return undefined;
    };
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      done();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', cancel, true);
  };

  const spots = projectData.eventPlacements?.[map.dbSymbol]?.spots ?? [];
  const [way] = ways;
  const end = way && !way.behind && !playing ? way.steps[way.steps.length - 1] : undefined;
  const walker = way && people.find(({ key }) => key === way.who);
  const line = ({ from, steps }: StageWay) => [from, ...steps].map(({ x, y }) => `${(x + 0.5) * TILE},${(y + 0.5) * TILE}`).join(' ');
  const cameraAt = dragged?.what.what === 'camera' ? corner(dragged.tile) : frame;
  return (
    <div ref={box} data-stage-map={map.dbSymbol} style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, background: '#15151b' }}>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={NODE_TYPES}
        onPaneClick={(event) => { const tile = tileAt(event); if (onMap(tile) || playing) onTile(tile, { clientX: event.clientX, clientY: event.clientY }); }}
        minZoom={0.05}
        maxZoom={4}
        zoomOnDoubleClick={false}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        selectionKeyCode={null}
        deleteKeyCode={null}
        disableKeyboardA11y
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} style={{ width: 'auto', right: 'auto' }} />
        {menu}
        <ViewportPortal>
          <StageLayerStyle ref={layer} className="nopan">
            <div className="frame" data-camera={`${camera.x},${camera.y}`} style={{ width: VIEW.width * TILE, height: VIEW.height * TILE, ...at(cameraAt) }} />
            {spots.map((spot) => (
              <div key={spot.key} className="spot" title={spot.name || spot.key} style={at(spot)}>
                ⚑
              </div>
            ))}
            {!playing && ways.length > 0 && (
              <svg>
                {ways.map((one, i) => (
                  <polyline key={one.who} className={`way${i ? ' other' : shown.wrong ? ' wrong' : ''}`} points={line(one)} />
                ))}
                {end && shown.bends && way.steps.length > 1 && (
                  <polyline
                    className="pull nopan"
                    data-pull
                    points={line(way)}
                    onPointerDown={(event) => {
                      const tile = tileAt(event);
                      const far = way.steps.map(({ x, y }) => Math.hypot(x - tile.x, y - tile.y));
                      grab(event, { what: 'pull', step: far.indexOf(Math.min(...far)) });
                    }}
                  >
                    <title>Drag the way over the tile they shall go through</title>
                  </polyline>
                )}
              </svg>
            )}
            {!playing &&
              shown.starts?.map(({ id, tile, state, current }) => (
                <button key={id} type="button" className={`start nopan ${state}${current ? ' current' : ''}`} data-start={id} data-tile={`${tile.x},${tile.y}`} aria-label={`Start at ${tile.x}, ${tile.y}`} title={state === 'bad' ? 'From here a step does not work. Click to see it' : 'The scene can begin here. Click to begin here'} style={at(tile)} onClick={() => onStart(id)} />
              ))}
            {people.map((one) => {
              const look = lookOf(one);
              const thing = one.kind === 'thing' && !one.key.includes('+');
              if (thing && !one.solid) return null;
              const bubble = shown.bubble?.who.includes(one.key) ? shown.bubble.sign : undefined;
              return (
                <div
                  key={one.key}
                  className={`person nopan${thing ? ' scenery' : ''}${picked === one.key ? ' picked' : ''}`}
                  data-stage={one.key}
                  title={thing ? undefined : one.name}
                  style={{ ...at(one), zIndex: 1 + Math.floor(one.y) }}
                  onPointerDown={(event) => grab(event, { what: 'person', key: one.key }, () => onPick(one.key))}
                >
                  {look.name ? (
                    <span className="picture">
                      <Sprite {...look} />
                    </span>
                  ) : one.tile ? null : (
                    <span className="nobody">{one.key === PLAYER ? '☻' : one.name.slice(0, 1)}</span>
                  )}
                  {!thing && <span className="name">{one.name}</span>}
                  {bubble && <span className="bubble">{bubble}</span>}
                </div>
              );
            })}
            {end && walker && !way.out && (
              <div className="person ghost nopan" data-way-end title="Drag to change where this walk ends" style={{ ...at(end), zIndex: 1 + end.y }} onPointerDown={(event) => grab(event, { what: 'end' })}>
                {walker.sprite ? (
                  <span className="picture">
                    <Sprite name={walker.sprite} direction={end.direction} />
                  </span>
                ) : (
                  <span className="nobody">{walker.key === PLAYER ? '☻' : walker.name.slice(0, 1)}</span>
                )}
              </div>
            )}
            {!playing &&
              shown.bends?.map(({ index, tile }) => (
                <div key={index} className="bend nopan" data-bend={index} title="They go through here. Drag it, or click to take it away" style={{ ...at(tile), zIndex: 300 }} onPointerDown={(event) => grab(event, { what: 'bend', index }, () => onUnbend(index))} />
              ))}
            {end && shown.seconds && (
              <div className="seconds" style={{ transform: `translate(${end.x * TILE + 36}px, ${end.y * TILE - 6}px)`, zIndex: 300 }}>
                {shown.seconds}
              </div>
            )}
            {dragged && dragged.what.what !== 'camera' && <div className="target" data-drag style={{ ...at(dragged.tile), zIndex: 301 }} />}
            <div className="frame" style={{ width: VIEW.width * TILE, height: VIEW.height * TILE, ...at(cameraAt), boxShadow: 'none', outline: 'none', zIndex: 302 }}>
              <ScreenColour screen={shown.screen} />
              {shown.bars && <div className="frame-layer" data-screen="bars" style={{ borderStyle: 'solid', borderColor: '#000', borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: BAR, borderBottomWidth: BAR }} />}
              {shown.picture && <FramePicture file={shown.picture} />}
              {!playing && (
                <button type="button" className="frame-handle nopan" title="What the camera shows. Drag it to let the camera look somewhere else" onPointerDown={(event) => grab(event, { what: 'camera' })}>
                  🎥 the camera
                </button>
              )}
              {shown.told && <div className="told">{shown.told}</div>}
              {shown.words && <div className="spoken">{shown.words}</div>}
            </div>
          </StageLayerStyle>
        </ViewportPortal>
      </ReactFlow>
      {children}
    </div>
  );
};

/** Height of a black bar, as World::Scenes::BARS */
const BAR = Math.round(VIEW.height * TILE * 0.11);
/** Dark, or a colour: about as the game mixes it (its tone adds to every point of the picture) */
const ScreenColour = ({ screen }: { screen: StudioScreenBlock | undefined }) => {
  if (!screen) return null;
  if (screen.do === 'dark') return <div className="frame-layer" data-screen="dark" style={{ background: 'rgba(0,0,0,.8)' }} />;
  const [red, green, blue, grey] = screen.color ?? [0, 0, 0, 0];
  // a colour over the picture that changes a middle grey just as much
  const strength = Math.max(...[red, green, blue].map(Math.abs)) / 255;
  const colour = [red, green, blue].map((part) => Math.round(Math.min(255, Math.max(0, 128 + (strength ? part / strength : 0)))));
  return <div className="frame-layer" data-screen="tone" style={{ background: `rgba(${colour.join()},${strength.toFixed(2)})`, ...(grey > 0 && { backdropFilter: `grayscale(${(grey / 255).toFixed(2)})` }) }} />;
};
const FramePicture = ({ file }: { file: string }) => <img className="frame-picture" data-picture={file} alt={file} src={useResourceImageSrc(`graphics/pictures/${file}`)} draggable={false} />;
