import React, { useEffect, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useNavigate } from 'react-router-dom';
import { MapEmptyState } from '@components/world/map';
import { MapEditorOverlay } from '@components/world/map/editors';
import type { MapEditorAndDeletionKeys } from '@components/world/map/editors/MapEditorOverlay';
import { MapImportOverlay, type MapImportEditorTitle } from '@components/world/map/editors/MapImport/MapImportOverlay';
import { TimeBar } from '@components/world/day/TimeBar';
import { ClockButton } from '@components/world/clock/ClockWindow';
import { AsIf } from '@components/world/mapView/AsIf';
import { DoorPicker } from '@components/world/mapView/DoorPicker';
import { MapCanvas, type AreaTool } from '@components/world/mapView/MapCanvas';
import { MapSidePanel } from '@components/world/mapView/MapSidePanel';
import { useMapView } from '@components/world/mapView/useMapView';
import { SceneStage } from '@components/world/stage/SceneStage';
import { WorldBoundary, WorldShell } from '@components/worldLogic/WorldShell';
import { useDialogsRef } from '@hooks/useDialogsRef';
import { useMapPage, useOverviewPage } from '@hooks/usePage';
import { useOpenTiled } from '@hooks/useOpenTiled';
import { PlayedOnMap } from '@hooks/useScenePlay';
import { useOpenRequest } from '@hooks/useProjectUsage';
import { stageKey, useStage } from '@hooks/useStage';
import { placedKey } from '@modelEntities/eventPlacements';
import type { StudioCharacter } from '@modelEntities/character';
import type { StudioMap } from '@modelEntities/map';
import { useGlobalState } from '@src/GlobalStateProvider';
import { timeText } from '@utils/map/dayStrip';
import { giveEvent, placeId, placementId, thingRef } from '@utils/map/mapEdits';
import { MapPageStyle } from './Map.page';

// The map used last, per project, so Studio opens where the author stopped
const LAST_MAPS = 'verdiaLastMaps';
const lastMaps = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(LAST_MAPS) ?? '{}');
  } catch {
    return {};
  }
};
let restoredFor: string | undefined;

const useLastMap = () => {
  const [{ projectPath, projectData, selectedDataIdentifier }, setState] = useGlobalState();
  const map = selectedDataIdentifier.map;
  useEffect(() => {
    if (!projectPath) return;
    if (restoredFor !== projectPath) {
      restoredFor = projectPath;
      const last = lastMaps()[projectPath];
      if (last && last !== map && projectData.maps?.[last]) return setState((state) => ({ ...state, selectedDataIdentifier: { ...state.selectedDataIdentifier, map: last } }));
    }
    try {
      localStorage.setItem(LAST_MAPS, JSON.stringify({ ...lastMaps(), [projectPath]: map }));
    } catch {
      // only a convenience
    }
    return undefined;
  }, [projectPath, map, projectData.maps, setState]);
};

/** World's first page and Studio's home: one map with everyone and everything on it (Habitat H2) */
type Props = { /** the list of maps and World's tabs, left of the map */ listShown: boolean; onToggleList: () => void };
export const MapViewPage = ({ listShown, onToggleList }: Props) => {
  useLastMap();
  const { map, hasMap } = useMapPage();
  const dialogsRef = useDialogsRef<MapEditorAndDeletionKeys>();
  const importRef = useDialogsRef<MapImportEditorTitle>();
  if (!hasMap || !map)
    return (
      <MapPageStyle>
        <MapEmptyState dialogsRef={dialogsRef} dialogsMapImportRef={importRef} />
        <MapEditorOverlay ref={dialogsRef} />
        <MapImportOverlay ref={importRef} closeParentDialog={() => {}} />
      </MapPageStyle>
    );
  return (
    <WorldShell style={{ flexDirection: 'column', minWidth: 0 }}>
      <WorldBoundary title="The map view">
        <ReactFlowProvider>
          <OneMap map={map} listShown={listShown} onToggleList={onToggleList} />
        </ReactFlowProvider>
      </WorldBoundary>
    </WorldShell>
  );
};

const OneMap = ({ map, listShown, onToggleList }: Props & { map: StudioMap }) => {
  const { stage, close } = useStage();
  const moment = stage && stageKey(stage.target);
  const view = useMapView(map, moment);
  const overview = useOverviewPage();
  const { checkMapOverview } = overview;
  const navigate = useNavigate();
  const openTiled = useOpenTiled();
  const dialogsRef = useDialogsRef<MapEditorAndDeletionKeys>();
  const [, setState] = useGlobalState();
  const [tool, setTool] = useState<AreaTool>();
  const drawing = !!tool && !tool.stopsOf && !tool.pick;
  const [showNeighbours, setShowNeighbours] = useState(true);
  const [tab, setTab] = useState<'things' | 'problems'>('things');
  /** the door whose other side is being picked */
  const [picking, setPicking] = useState<string | undefined>();
  const pickTarget = (id: string) => setPicking(id);
  const picked = picking ? thingRef(picking) : undefined;
  const pickedDoor = picked?.kind === 'p' && picked.map === map.dbSymbol && view.byId.has(picking ?? '') ? picked : undefined;
  const [focus, setFocus] = useState<{ id: string; at: number } | undefined>();
  const { undo, redo, canUndo, canRedo } = view.history;
  const warnings = view.problems.filter((problem) => problem.level === 'warning').length;

  // a scene is seen at the moment the map showed when its stage was opened
  const { asIf, keepAs, select } = view;
  const before = useRef(asIf);
  useEffect(() => {
    if (!moment) before.current = asIf;
  }, [moment, asIf]);
  const card = useRef<{ map: string; selected: string[] } | undefined>(undefined);
  useEffect(() => {
    if (!moment) return;
    keepAs(moment, before.current);
    card.current = { map: map.dbSymbol, selected: view.selected };
    select([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment]);
  // back on the map: the card one came from is open again
  useEffect(() => {
    if (moment || card.current?.map !== map.dbSymbol) return;
    select(card.current.selected);
    card.current = undefined;
  }, [moment, map.dbSymbol, select]);
  useOpenRequest(({ thing, id }) => (id ? view.show([id]) : thing !== undefined && view.show([placementId(map.dbSymbol, thing)])));
  useEffect(() => {
    checkMapOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  /** The event graph of a thing; someone made from a card gets one and keeps their words */
  const openEditor = (id: string) => {
    const thing = view.byId.get(id);
    if (!thing || thing.kind === 'old') return;
    let event: string | undefined;
    view.change((draft) => {
      event = giveEvent(draft, id, thing.name);
    });
    if (!event) return;
    setState((state) => ({ ...state, selectedDataIdentifier: { ...state.selectedDataIdentifier, event: event as string } }));
    navigate('/world/events');
  };

  /** From somebody's day to one of their places, perhaps on another map, at that hour */
  const goToPlace = (character: StudioCharacter, key: string, minute: number) => {
    const place = character.places.find((one) => one.key === key);
    const target = place && Object.values(view.projectData.maps).find(({ id }) => id === place.map);
    if (!target) return;
    const id = placeId(character.dbSymbol, key);
    view.setFact('time', timeText(minute));
    if (target.dbSymbol !== map.dbSymbol) return view.openMap(target.dbSymbol, [id]);
    setFocus({ id, at: Date.now() });
    view.select([id]);
  };

  if (stage) return <SceneStage view={view} stage={stage} ready={overview.state === 'available'} version={overview.version} onClose={close} />;
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid var(--line)' }}>
        <button type="button" aria-pressed={listShown} title="The list of maps, and Characters, Scenes, Quests, Memory, Checkpoints" onClick={onToggleList}>
          {listShown ? '◂ Menu' : '☰ Menu'}
        </button>
        <h3 style={{ margin: 0, fontSize: 16 }}>{view.data.mapName(map.id)}</h3>
        <button type="button" title="Music, name, Tiled file, deletion" onClick={() => navigate('/world/map')}>
          Data
        </button>
        <button type="button" disabled={!map.tiledFilename} title="Change the ground itself" onClick={() => openTiled(map.tiledFilename, dialogsRef)}>
          Tiled
        </button>
        <AsIf view={view} />
        <ClockButton data={view.data} />
        <button type="button" aria-label="Problems" className={warnings ? 'warn' : undefined} onClick={() => (view.select([]), setTab('problems'))}>
          ⚠ {warnings}
        </button>
        <span style={{ flex: 1 }} />
        <button type="button" aria-pressed={drawing} className={drawing ? 'primary' : undefined} title="Draw a named zone on the ground" onClick={() => setTool(drawing ? undefined : {})}>
          ▦ Area
        </button>
        <label className="muted" title="Maps shown beside this one in the game">
          <input type="checkbox" checked={showNeighbours} onChange={(e) => setShowNeighbours(e.target.checked)} /> neighbours
        </label>
        {view.old.length > 0 && (
          <label className="muted" title="RPG Maker events, in grey">
            <input type="checkbox" checked={view.showOld} onChange={(e) => view.setShowOld(e.target.checked)} /> older ({view.old.length})
          </label>
        )}
        <button type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}>
          ↶
        </button>
        <button type="button" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onClick={redo}>
          ↷
        </button>
      </div>
      <TimeBar view={view} onPick={goToPlace} />
      {overview.state === 'unavailable' && (
        <div className="warn" style={{ padding: '6px 10px', display: 'flex', gap: 8, alignItems: 'center' }}>
          {map.tiledFilename ? 'This map has no picture yet. You can already place people; Tiled makes the picture.' : 'This map has no Tiled file yet: choose one on its Data page.'}
          {map.tiledFilename && (
            <button type="button" disabled={overview.disabledGenerating} title={overview.disabledGenerating ? 'Set where Tiled is in the settings first' : undefined} onClick={() => void overview.onClickGenerating()}>
              Make the picture
            </button>
          )}
        </div>
      )}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <MapCanvas view={view} ready={overview.state === 'available'} version={overview.version} tool={tool} setTool={setTool} showNeighbours={showNeighbours} focus={focus} onOpenEditor={openEditor} onPickTarget={pickTarget}>
          {pickedDoor && <DoorPicker key={pickedDoor.uid} view={view} uid={pickedDoor.uid} onClose={() => setPicking(undefined)} />}
        </MapCanvas>
        <PlayedOnMap.Provider value={{ changes: view.changedFacts ? view.changes() : undefined, who: view.current && 'placement' in view.current ? placedKey(map.dbSymbol, view.current.placement.uid) : undefined }}>
          <MapSidePanel view={view} tab={tab} setTab={setTab} onFocus={(id) => setFocus({ id, at: Date.now() })} onOpenEditor={openEditor} tool={tool} setTool={setTool} onPickTarget={pickTarget} />
        </PlayedOnMap.Provider>
      </div>
      <MapEditorOverlay ref={dialogsRef} />
    </>
  );
};
