import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getUntrackedObject } from 'react-tracked';
import { ScenePage } from '@components/dialogue/ScenePage';
import { usePlaceName } from '@components/dialogue/SceneBlocks';
import { PlayScene } from '@components/dialogue/PlayScene';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import type { GraphMenuItem } from '@components/graph/GraphMenu';
import { isDialogOpen, isTextField, useGraphKeys } from '@components/graph/graphKeys';
import { AsIf } from '@components/world/mapView/AsIf';
import type { MapView } from '@components/world/mapView/useMapView';
import type { GraphHistory } from '@hooks/useGraphHistory';
import { useEveryStart } from '@hooks/useEveryStart';
import { useLineApi } from '@hooks/useLineApi';
import { readSpeaker } from '@hooks/useDialogueData';
import { useProjectUsage } from '@hooks/useProjectUsage';
import type { Chosen, SceneActions, SceneSource } from '@hooks/useSceneEditing';
import { nameOf } from '@hooks/useSceneEditing';
import { PlayedOnMap, useScenePlay, type ScenePlay } from '@hooks/useScenePlay';
import { useInlineScene, useNamedScene } from '@hooks/useSceneSource';
import { stageKey, type StageRequest } from '@hooks/useStage';
import { EVERYONE, peopleIn, walkConversationBlocks, type StudioConversation, type StudioConversationBlock, type StudioWalkBlock } from '@modelEntities/conversation';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import { isOwn, OWN_CHOSEN, OWN_PARTY } from '@modelEntities/ownPokemon';
import type { StudioSpeaker } from '@modelEntities/characterType';
import type { StudioLine } from '@modelEntities/line';
import { useGlobalState } from '@src/GlobalStateProvider';
import { situationFor } from '@utils/checkpoints/checkpointFacts';
import { knownParty } from '@utils/checkpoints/partyAnswers';
import { findBlock, locate } from '@utils/dialogue/blockTree';
import { pathsOf, stepsOf, wholeSteps } from '@utils/dialogue/sceneRows';
import type { StartPoint } from '@utils/dialogue/everyStart';
import { REST_PLACE } from '@utils/dialogue/scenePlay';
import { bend, bendsOf, newStep, personTarget, placeBehind, placeTarget, withoutBend } from '@utils/dialogue/stageEdits';
import { callOf, everyoneAt, lookedAt, personAt, PLAYER, secondsOfWay, sideTo, stageMoments, type StageMoment, type StagePlay, type StageSnap } from '@utils/dialogue/stageMoments';
import { comesAlong, ownOnStage, stageStart, type StageWhere, type StoryMoment } from '@utils/dialogue/stageStart';
import { useSoundLengths } from '@hooks/useSoundLengths';
import { stageTimeline, type Film, type FilmFrame } from '@utils/dialogue/stageTimeline';
import { BUBBLE_LABELS, chipOf, personName, type StepNames } from '@utils/dialogue/stepLabels';
import { tileOnMap, tileSeenFrom } from '@utils/map/linkedMaps';
import type { Tile } from '@utils/map/mapEdits';
import { companionsOf } from '@utils/memory/companions';
import { EveryStartPanel } from './EveryStartPanel';
import { StageCanvas, type ShownPerson, type StageCanvasHandle, type StageDrop, type StagePicture } from './StageCanvas';

// The stage (Habitat H5.3): the map view opened on a scene. At the side is the ordinary page of the scene; the map shows the moment of the chosen step, and
// what is done on it becomes a step. Nobody's place on the map is ever changed here.

type Props = { view: MapView; stage: StageRequest; ready: boolean; version: number; /** @param step the one chosen last */ onClose: (step?: string) => void };

export const SceneStage = (props: Props) => {
  const { view, stage } = props;
  const { target } = stage;
  const { conversations } = view.projectData;
  const speaker = 'speaker' in target ? readSpeaker(view.projectData, target.speaker) : undefined;
  const line = 'line' in target ? speaker?.lines.find(({ key }) => key === target.line) : undefined;
  const played = useMemo(() => ({ changes: view.changedFacts ? view.changes() : undefined, who: 'scene' in target ? target.who : undefined }), [view, target]);
  const scene = 'scene' in target ? conversations?.[target.scene] : undefined;
  return (
    <PlayedOnMap.Provider value={played}>
      {scene ? <OfScene key={stageKey(target)} {...props} scene={scene} /> : speaker && line ? <OfLine key={stageKey(target)} {...props} speaker={speaker} line={line} /> : <Gone onClose={props.onClose} />}
    </PlayedOnMap.Provider>
  );
};
const Gone = ({ onClose }: Pick<Props, 'onClose'>) => (
  <div style={{ padding: 16 }}>
    This scene does not exist any more.{' '}
    <button type="button" onClick={() => onClose()}>
      Back to the map
    </button>
  </div>
);
const OfScene = ({ scene, ...props }: Props & { scene: StudioConversation }) => {
  const source = useNamedScene(scene, props.view.data);
  const { byScene } = useProjectUsage();
  const play = useScenePlay({ name: scene.dbSymbol }, source.conversation.blocks, props.view.data, byScene);
  useGraphKeys(source.history);
  return <Stage {...props} source={source} play={play} title={scene.dbSymbol} self={scene.character} history={source.history} />;
};
const OfLine = ({ speaker, line, ...props }: Props & { speaker: StudioSpeaker; line: StudioLine }) => {
  const api = useLineApi(speaker, props.view.data);
  const source = useInlineScene(api, line);
  const play = useScenePlay({ speaker: api.key, line: line.key }, source.conversation.blocks, props.view.data);
  // the scene is part of whoever says the line: the undo is that of the map view, as on their card
  useGraphKeys(props.view.history);
  return <Stage {...props} source={source} play={play} title={`a line of ${api.name}`} self={api.key} history={props.view.history} />;
};

const ORDINARY: StudioWalkBlock['pace'] = 'walk';
type StageProps = Props & { source: SceneSource; play: ScenePlay; title: string; /** "this person" when nobody else is */ self: string; /** the undo of what the scene is kept in */ history: Pick<GraphHistory, 'canUndo' | 'canRedo'> };

const Stage = ({ view, stage, ready, version, onClose, source, play, title, self, history }: StageProps) => {
  const { data, eventName, asIf, checkpoints } = view;
  const [state] = useGlobalState();
  const { projectConfig } = state;
  // the project itself: a proxy would note every tile of the map (see useSceneSource)
  const projectData = getUntrackedObject(state.projectData) ?? state.projectData;
  const { conversation } = source;
  const { blocks, cast } = conversation;
  const act = useRef<SceneActions | undefined>(undefined);
  const canvas = useRef<StageCanvasHandle>(null);
  const [chosen, setChosen] = useState<Chosen | undefined>();
  const [assume, setAssume] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<string | undefined>();
  const [asked] = useState(() => (stage.step ? { step: stage.step } : undefined));

  // ---- the moment of the story, and where it starts ------------------------------------------------------------------------------------------
  const strip = projectConfig?.display_config?.tilemapSettings?.maplinkerOffset;
  /** the player's own Pokémon at that moment (P2) */
  const own = useMemo(() => ownOnStage(projectData, checkpoints.chosen && knownParty(checkpoints.chosen, data), (specie) => data.creatureOptions?.find(({ id }) => id === specie)?.label ?? specie), [projectData, checkpoints.chosen, data]);
  const moment = useMemo(
    (): StoryMoment => ({ own, projectData, data, eventName, situation: (facts) => ({ ...situationFor(checkpoints.chosen, facts, () => [], data), ...asIf }), strip }),
    [own, projectData, data, eventName, checkpoints.chosen, asIf, strip],
  );
  const { where, people } = play;
  const who = where && 'nextTo' in where ? where.nextTo : self || (people[0]?.who ?? '');
  const along = useMemo(() => [...companionsOf(projectData)].filter((one) => comesAlong(moment, one)), [projectData, moment]);
  const center = useMemo(() => {
    const centre = projectConfig?.display_config?.tilemapSettings?.center;
    return centre?.x && centre?.y ? { x: centre.x / 128, y: centre.y / 128 } : undefined;
  }, [projectConfig]);
  const start = useMemo(() => {
    const made = where && stageStart(moment, where as StageWhere, who, along, !play.alone);
    return made && center ? { ...made, center } : made;
  }, [moment, where, who, along, center, play.alone]);

  // ---- the steps ------------------------------------------------------------------------------------------------------------------------------------
  /** the answers the chosen step needs */
  const needed = useMemo(() => {
    const paths: Record<string, number> = {};
    if (chosen?.path !== undefined) paths[chosen.ids[0]] = chosen.path;
    for (let at = chosen && locate(blocks, chosen.ids[0]); at?.list; at = locate(blocks, at.list.block)) paths[at.list.block] = at.list.path;
    return paths;
  }, [chosen, blocks]);
  useEffect(() => {
    if (Object.entries(needed).some(([id, path]) => assume[id] !== path)) setAssume({ ...assume, ...needed });
  }, [needed, assume]);
  const sounds = useSoundLengths(blocks, projectData.pokemon);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const told = useMemo(() => start && stageMoments(conversation, projectData, start, { ...assume, ...needed }), [conversation, projectData, start, assume, needed, sounds]);
  /** the steps that are played, those that are one thing to the author together */
  const steps = useMemo(() => {
    const seen = new Set<string>();
    return (told?.order ?? []).flatMap((id) => {
      if (seen.has(id)) return [];
      const ids = wholeSteps(blocks, [id]);
      ids.forEach((one) => seen.add(one));
      return [ids];
    });
  }, [told, blocks]);
  const last = chosen?.ids[chosen.ids.length - 1];
  const now = last === undefined ? undefined : told?.moments.get(last);
  /** the step a part of “at the same time” is in (H5.4) */
  const whole = useMemo(() => {
    const list = last === undefined ? undefined : locate(blocks, last)?.list;
    return list && findBlock(blocks, list.block)?.kind === 'together' ? list.block : last;
  }, [blocks, last]);
  const position = whole === undefined ? -1 : steps.findIndex((ids) => ids.includes(whole));

  const place = usePlaceName(data, true);
  const self_ = people.length && people.every(({ name }) => name === REST_PLACE) ? REST_PLACE : undefined;
  const names = useMemo((): StepNames => ({ data, place, extras: cast, self: self_ }), [data, place, cast, self_]);
  const words = useCallback((block: StudioConversationBlock) => (block.kind === 'line' ? source.text(block.text) : block.kind === 'choice' ? block.options.map((option) => source.text(option.text)).join(' ') : ''), [source]);

  // ---- every tile it can begin on (H5.3c) --------------------------------------------------------------------------------------------------------------
  const [trying, setTrying] = useState(false);
  const every = useEveryStart(trying, conversation, projectData, moment, 'scene' in stage.target ? stage.target.scene : '', play.talkers, self || (people[0]?.who ?? ''), along, center);
  const points = useMemo(() => new Map(every.groups.flatMap((group) => group.points.map((point) => [point.id, point]))), [every.groups]);
  const current = useMemo(() => {
    if (!where || !start) return undefined;
    const all = [...points.values()];
    const sameTile = ({ tile, start: other }: StartPoint) => other.map === start.map && tile.x === start.player.x && tile.y === start.player.y;
    // a talk from the front is that of ▶ Play, which names no side
    return ('nextTo' in where ? all.find((one) => 'nextTo' in one.where && one.where.nextTo === where.nextTo && sameTile(one)) : all.find((one) => 'place' in one.where && sameTile(one) && one.tile.direction === start.player.direction))?.id;
  }, [points, where, start]);
  const troubles = every.report?.troubles;
  /** One dot for each tile, also when one can come onto it from several sides */
  const dots = useMemo(() => {
    const all = new Map<string, { id: string; tile: Tile; state: 'open' | 'fine' | 'bad'; current: boolean }>();
    points.forEach(({ id, tile, start: { map } }) => {
      const found = troubles?.get(id);
      const state = !found ? 'open' : found.length ? 'bad' : 'fine';
      const name = `${map.dbSymbol} ${tile.x},${tile.y}`;
      const known = all.get(name);
      if (!known || (known.state !== 'bad' && state === 'bad')) all.set(name, { id, tile, state, current: known?.current || id === current });
      else if (id === current) known.current = true;
    });
    return all;
  }, [points, troubles, current]);

  // ---- playing it on the map ------------------------------------------------------------------------------------------------------------------------
  const [film, setFilm] = useState<{ film: Film; from: number; id: string | undefined; at: number } | undefined>();
  const choose = useCallback((ids: string[] | undefined) => {
    if (ids) act.current?.reveal(ids[0]);
    act.current?.choose(ids && { ids, anchor: ids[0] });
  }, []);
  const stop = () => setFilm(undefined);
  const run = () => {
    if (!told) return;
    act.current?.flush();
    const made = stageTimeline(told, words);
    const entry = now && position < steps.length - 1 ? made.entries.find(({ id }) => steps[position]?.includes(id)) : undefined;
    const from = entry?.at ?? 0;
    setPicked(undefined);
    setFilm({ film: made, from, id: made.at(from).entry?.id, at: from });
  };
  const playing = film?.film;
  const from = film?.from ?? 0;
  useEffect(() => {
    if (!playing) return undefined;
    const began = performance.now();
    let shownId: string | undefined;
    let seen: FilmFrame | undefined;
    let next = 0;
    const tick = () => {
      const time = from + (performance.now() - began) / 1000;
      if (time >= playing.seconds) return setFilm(undefined);
      const frame = playing.at(time);
      canvas.current?.show(frame.people, frame.camera);
      // inside of “at the same time” what is told and what is there change while the step stays the same
      if (frame.entry && (frame.entry.id !== shownId || frame.snap !== seen?.snap || frame.moment !== seen?.moment)) {
        const { id } = frame.entry;
        setFilm((current) => current && { ...current, id, at: time });
        if (id !== shownId) choose(wholeSteps(blocks, [id]));
        shownId = id;
        seen = frame;
      }
      next = requestAnimationFrame(tick);
      return undefined;
    };
    next = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(next);
    // what is played is what was there when ▶ was pressed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, from]);
  // a change of the scene ends it: it would show what is not there any more
  useEffect(stop, [conversation, start]);

  // ---- what the map shows ------------------------------------------------------------------------------------------------------------------------------
  const frame = film?.film.at(film.at);
  const snap: StageSnap | undefined = frame?.snap ?? now?.after ?? told?.start;
  const shownMoment: StageMoment | undefined = frame ? frame.moment : now;
  const walkBlock = !frame && now?.block.kind === 'walk' ? now.block : undefined;
  const shown = useMemo((): StagePicture => {
    if (!snap) return { map: view.map, people: [], camera: { x: view.size.width / 2, y: view.size.height / 2 } };
    const base = { map: snap.map, screen: snap.screen, picture: snap.picture, bars: snap.bars, ...labels(shownMoment, snap, names, source, told?.forks ?? []) };
    if (frame) return { ...base, people: frame.people, camera: frame.camera };
    const ways = now?.ways ?? [];
    // who walks in this step is where the way begins
    const all: ShownPerson[] = everyoneAt(snap).map((one) => { const way = ways.find((other) => other.who === one.key); return way ? { ...one, ...way.from } : one; });
    ways.filter(({ out }) => out).forEach((way) => { const one = personAt(snap, way.who); if (one) all.push({ ...one, ...way.from, here: true }); });
    const [way] = ways;
    const bendable = walkBlock && walkBlock.to && walkBlock.to.kind !== 'steps' && walkBlock.to.kind !== 'behind';
    return {
      ...base, people: all, camera: lookedAt(snap), ways, wrong: !!now?.problem,
      ...(way?.steps.length && now?.block.kind === 'walk' && { seconds: `${Math.round(secondsOfWay(way) * 10) / 10} s` }),
      ...(bendable && way && { bends: bendsOf(walkBlock.via ?? [], way, (tile) => tileSeenFrom(projectData, snap.map, tile)) }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, shownMoment, film, now, names, source, told, view.map, view.size]);
  const { openMap } = view;
  // "As if" asks about the map that is shown
  const shownMap = shown.map.dbSymbol;
  useEffect(() => {
    if (shownMap !== view.map.dbSymbol) openMap(shownMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownMap]);
  useEffect(() => {
    if (picked === PLAYER && snap?.elsewhere) setPicked(undefined);
    if (picked && picked !== PLAYER && !isOwn(picked) && snap && !personAt(snap, picked) && !cast?.some(({ key }) => `+${key}` === picked) && !projectData.characters?.[picked]) setPicked(undefined);
  }, [picked, snap, cast, projectData.characters]);

  // ---- what the mouse does ------------------------------------------------------------------------------------------------------------------------------
  /** The map a tile is really on: it may be the one beside this */
  const real = (tile: Tile) => { const { map, x, y } = tileOnMap(projectData, snap?.map ?? view.map, tile); return { map: map.id, x, y }; };
  const add = <K extends StudioConversationBlock['kind']>(kind: K, patch: Partial<Extract<StudioConversationBlock, { kind: K }>>, open = false) => act.current?.insert(placeBehind(blocks, chosen), { make: newStep(kind, patch) }, undefined, open);
  const update = (id: string, patch: object) => act.current?.update(id, (block) => ({ ...block, ...patch }) as StudioConversationBlock);
  const label = (key: string) => (key === PLAYER ? 'The player' : (snap && personAt(snap, key)?.name) || personName(key, names));
  const call = (key: string) => (snap ? callOf(snap, key, who) : undefined);
  /** Both are only told when they can be: a step names "the nearest sailor", not one of several */
  const named = (key: string, items: (who: string) => GraphMenuItem[]): GraphMenuItem[] => {
    const own = call(key);
    return own === undefined ? [{ label: snap && personAt(snap, key)?.own ? 'Only the chosen one, the first in the party and those with a name in the story can be directed' : `Only the ${label(key)} nearest to the player can be directed`, disabled: true, run: () => {} }] : items(own);
  };
  const walks = (own: string, to: StudioWalkBlock['to'], what: string): GraphMenuItem[] => [
    { label: `Walks ${what}`, run: () => add('walk', { who: own, to, pace: ORDINARY }) },
    { label: `Runs ${what}`, run: () => add('walk', { who: own, to, pace: 'run' }) },
  ];
  /** What somebody can do with a tile */
  const onTile = (key: string, tile: Tile): GraphMenuItem[] => {
    if (!snap) return [];
    const one = personAt(snap, key);
    const here = !!one?.here || snap.along.includes(key);
    const to = placeTarget(projectData, snap.map, tile);
    const side = one && sideTo(one, tile);
    /** they come in with the chosen step: another tile for that one */
    const comes = now?.block.kind === 'person' && now.block.do === 'appear' && now.who === key ? now.block : undefined;
    return [
      ...(key === PLAYER && !now ? [{ label: 'The scene starts with the player here', run: () => play.choosePlace({ place: { ...real(tile), direction: (one?.direction ?? 2) as StudioDirection } }) }] : []),
      ...named(key, (own) => [
        ...(walkBlock && now?.who === key ? [{ label: 'This walk ends here', run: () => update(walkBlock.id, { to }) }] : []),
        ...(comes ? [{ label: 'Appears here instead', run: () => update(comes.id, { to }) }] : []),
        ...(here ? [...walks(own, to, 'here'), ...(side ? [{ label: 'Looks here', run: () => add('turn', { who: own, look: { direction: side }, keep: false }) }] : [])] : []),
        ...(comes ? [] : [{ label: 'Appears here', run: () => add('person', { do: 'appear', who: own, to }) }]),
      ]),
    ];
  };
  const withSomebody = (key: string, other: string): GraphMenuItem[] =>
    named(key, (own) =>
      named(other, (whom) => {
        const name = label(other).replace(/^The/, 'the');
        return [
          ...walks(own, personTarget(whom), `to ${name}`),
          { label: `Walks in front of ${name}`, run: () => add('walk', { who: own, to: personTarget(whom, 'front') }) },
          { label: `Walks behind ${name}, while they walk`, run: () => add('walk', { who: own, to: { kind: 'behind', who: whom }, wait: false }) },
          { label: `Looks at ${name}`, run: () => add('turn', { who: own, look: { who: whom, away: false } }) },
        ];
      }),
    );
  const camera = (tile: Tile) => {
    if (!snap) return;
    const to = placeTarget(projectData, snap.map, tile);
    if (now?.block.kind === 'camera' && now.block.do === 'go') update(now.block.id, { to });
    else add('camera', { do: 'go', to });
  };
  const standing = (tile: Tile, except?: string) => shown.people.find((one) => one.x === tile.x && one.y === tile.y && one.key !== except && (one.kind !== 'thing' || one.key.includes('+')));

  const clickTile = (tile: Tile, at: { clientX: number; clientY: number }) => {
    if (film) return stop();
    if (!start) return play.choosePlace({ place: { ...real(tile), direction: 2 } });
    if (!snap) return undefined;
    const to = placeTarget(projectData, snap.map, tile);
    return canvas.current?.menu(at, [
      ...(picked ? onTile(picked, tile).map((item) => ({ ...item, label: item.disabled || item.label.startsWith('The ') ? item.label : `${label(picked)}: ${item.label.charAt(0).toLowerCase()}${item.label.slice(1)}` })) : []),
      { label: 'The camera looks here', run: () => camera(tile) },
      { label: 'Somebody appears here…', run: () => add('person', { do: 'appear', who: 'this', to }, true) },
    ]);
  };
  const drop = (what: StageDrop, tile: Tile, at: { clientX: number; clientY: number }) => {
    if (!snap) return undefined;
    if (what.what === 'camera') return camera(tile);
    if (what.what === 'person') {
      setPicked(what.key);
      const other = standing(tile, what.key);
      return canvas.current?.menu(at, other ? withSomebody(what.key, other.key) : onTile(what.key, tile));
    }
    if (!walkBlock || !now?.ways[0]) return undefined;
    const via = walkBlock.via ?? [];
    if (what.what === 'pull') return update(walkBlock.id, { via: bend(via, now.ways[0], what.step, real(tile), (one) => tileSeenFrom(projectData, snap.map, one)) });
    if (what.what === 'bend') return update(walkBlock.id, { via: via.map((one, i) => (i === what.index ? real(tile) : one)) });
    const other = standing(tile, now.who);
    const whom = other && call(other.key);
    return update(walkBlock.id, { to: whom ? personTarget(whom) : placeTarget(projectData, snap.map, tile) });
  };
  const unbend = (index: number) => walkBlock && update(walkBlock.id, { via: withoutBend(walkBlock.via ?? [], index) });

  // ---- keys ------------------------------------------------------------------------------------------------------------------------------------------------
  const go = (to: number) => {
    stop();
    act.current?.flush();
    choose(to < 0 ? undefined : steps[Math.min(to, steps.length - 1)]);
  };
  /** The scene from one of the tiles; block: with the answers that lead to this step */
  const showStart = (id: string, block?: string) => {
    const point = points.get(id);
    if (!point) return;
    stop();
    act.current?.flush();
    setPicked(undefined);
    const trouble = block === undefined ? undefined : troubles?.get(id)?.find((one) => one.block === block);
    if (trouble) setAssume({ ...assume, ...trouble.assume });
    play.tryFrom(point.where as Parameters<typeof play.tryFrom>[0]);
    choose(trouble && wholeSteps(blocks, [trouble.block]));
  };
  const leave = () => onClose(chosen?.ids[0]);
  const keys = useRef({ film, picked, leave, stop });
  keys.current = { film, picked, leave, stop };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isTextField(event.target) || isDialogOpen() || document.querySelector('[role="menu"]')) return;
      const { film: running, picked: one, leave: close, stop: end } = keys.current;
      if (running || one) {
        event.stopPropagation(); // before the page of the scene, which would let go of the chosen step
        if (running) end();
        else setPicked(undefined);
      } else if (!(event.target instanceof Element && event.target.closest('[data-scene], [role="dialog"], [aria-label="As if"]'))) {
        event.stopPropagation(); // nor for the map view, which is there at once
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const lengths = useMemo(() => {
    const all = new Map<string, { tiles: number; seconds: number }>();
    told?.moments.forEach(({ block, ways: [way] }, id) => way && block.kind === 'walk' && all.set(id, { tiles: way.steps.length, seconds: secondsOfWay(way) }));
    return all;
  }, [told]);
  /** people of the scene who are not to be seen: they can come in */
  const absent = useMemo(() => {
    const all = new Set<string>([...(cast ?? []).map(({ key }) => `+${key}`), ...(who && !who.startsWith('@') ? [who] : [])]);
    walkConversationBlocks(blocks, (block) => {
      peopleIn(block).forEach((one) => one !== 'this' && one !== EVERYONE && one !== OWN_PARTY && !one.startsWith('@') && one && all.add(one));
      if (block.kind === 'line' && block.speaker.type === 'character' && block.speaker.character) all.add(block.speaker.character);
    });
    // the player is where they are while another place is shown
    return snap ? [...all].filter((key) => !shown.people.some((one) => one.key === key || (isOwn(key) && callOf(snap, one.key, who) === key)) && !(snap.elsewhere && key === PLAYER) && (key !== OWN_CHOSEN || snap.chosen !== undefined)) : []; // nobody is chosen yet
  }, [blocks, cast, who, snap, shown.people]);
  const forks = told?.forks ?? [];
  const problem = !frame && now?.problem;
  const unseen = !frame && last !== undefined && !now && told && findBlock(blocks, last);
  const pickedHere = picked && snap && personAt(snap, picked)?.here ? personAt(snap, picked) : undefined;
  return (
    <>
      <div role="toolbar" aria-label="Stage" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid var(--primary)', background: 'var(--primary-soft)' }}>
        <button type="button" title="Close the stage (Esc)" onClick={leave}>
          ✕ Close
        </button>
        <h3 style={{ margin: 0, fontSize: 16 }}>Stage: {title}</h3>
        <span className="muted" title="Everything done here is a step of the scene: nobody's place on the map changes">
          {view.data.mapName(shown.map.id)}
        </span>
        {snap?.elsewhere && (
          <span aria-label="Meanwhile" title="The place is only shown: the player is not there, and it is no visit" style={{ padding: '1px 8px', borderRadius: 10, border: '1px solid var(--primary)' }}>
            ◫ meanwhile; the player is {snap.elsewhere === shown.map ? 'in another part of it' : `on ${view.data.mapName(snap.elsewhere.id)}`}
          </span>
        )}
        <AsIf view={view} onStage />
        <span style={{ display: 'inline-flex', gap: 2, alignItems: 'center' }}>
          <button type="button" aria-label="To the start" title="Before the first step" disabled={!told || (!now && !film)} onClick={() => go(-1)}>
            ⏮
          </button>
          <button type="button" aria-label="One step back" title="One step back" disabled={!told || (position < 0 && !film)} onClick={() => go(position - 1)}>
            ◀
          </button>
          <button type="button" className={film ? 'primary' : undefined} aria-label={film ? 'Stop' : 'Play on the map'} title={film ? 'Stop (Esc)' : 'Plays it here, from the chosen step. Nothing is given or changed; for how it really looks and sounds there is ▶ Play at the side'} disabled={!steps.length} style={{ minWidth: 92 }} onClick={film ? stop : run}>
            {film ? '■ Stop' : '▶ On the map'}
          </button>
          <button type="button" aria-label="One step on" title="One step on" disabled={!told || position >= steps.length - 1} onClick={() => go(position + 1)}>
            ▶|
          </button>
          <button type="button" aria-pressed={trying} className={trying ? 'primary' : undefined} title="A talk begins from any side, an area is entered on any tile: plays the scene from each of them and says where somebody finds no way" onClick={() => setTrying(!trying)}>
            Try every start
          </button>
          <span className="muted" aria-label="Step" style={{ minWidth: 48, textAlign: 'center' }}>
            {position < 0 ? 'start' : `${position + 1} / ${steps.length}`}
          </span>
        </span>
        {forks.length > 0 && (
          <span className="muted" role="group" aria-label="Assuming" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', minWidth: 0 }}>
            assuming
            {forks.map(({ block, path }) => (
              <select
                key={block.id}
                aria-label={block.kind === 'choice' ? 'The answer' : block.kind === 'battle' ? 'How the battle ends' : block.kind === 'choose_pokemon' ? 'What the player does' : 'Is it so'}
                title={block.kind === 'branch' ? `If ${describeCondition(block.condition, data)}` : block.kind === 'choice' ? 'What the player answers' : block.kind === 'choose_pokemon' ? 'Whether the player chooses a Pokémon' : 'How the battle ends'}
                value={path}
                style={{ maxWidth: 170 }}
                onChange={(e) => {
                  setAssume({ ...assume, [block.id]: Number(e.target.value) });
                  // a step of another answer is not played any more
                  if (needed[block.id] !== undefined) choose(stepsOf([block])[0].ids);
                }}
              >
                {pathsOf(block, source.text).map((one) => (
                  <option key={one.path} value={one.path}>
                    {block.kind === 'choice' ? one.title || one.name : one.name}
                  </option>
                ))}
              </select>
            ))}
          </span>
        )}
      </div>
      {trying && (
        <EveryStartPanel
          {...every}
          stepName={(id) => { const block = findBlock(blocks, id); return block ? chipOf({ ids: [id], block }, names).text : '?'; }}
          current={current}
          onShow={showStart}
          onCure={() => { const { cure } = every.report ?? {}; if (cure) act.current?.insert({ list: null, after: null }, { make: cure.make }); }}
          onClose={() => setTrying(false)}
        />
      )}
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <StageCanvas ref={canvas} projectData={projectData} shown={trying ? { ...shown, starts: [...dots].flatMap(([name, dot]) => (name.startsWith(`${shown.map.dbSymbol} `) ? [dot] : [])) } : shown} center={start?.center} ready={ready} version={version} mapName={data.mapName} picked={picked} playing={!!film} onPick={(key) => (film ? stop() : setPicked(picked === key ? undefined : key))} onTile={clickTile} onDrop={drop} onUnbend={unbend} onStart={(id) => showStart(id, troubles?.get(id)?.[0]?.block)}>
          <div role="status" style={{ position: 'absolute', left: 50, right: 10, bottom: 10, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', pointerEvents: 'none' }}>
            {(problem || unseen || !start) && (
              <div className="warn" style={{ ...NOTE, flexBasis: '100%' }}>
                {!start ? 'Where is the player when it starts? Click a tile of this map.' : problem ? `⚠ ${problem}` : 'This step is not played with these answers, or comes after the end of the scene.'}
              </div>
            )}
            {start && !film && (
              <div style={NOTE}>
                {picked ? (
                  <>
                    <strong>{label(picked)}</strong>
                    <span className="muted">{pickedHere ? 'click a tile, or drag them there' : 'click the tile where they appear'}</span>
                    {pickedHere && call(picked) !== undefined && (
                      <>
                        <button type="button" onClick={() => add('camera', { do: 'follow', to: personTarget(call(picked) as string) })}>
                          🎥 follows them
                        </button>
                        <button type="button" onClick={() => add('hop', { who: call(picked) })}>
                          ⤴ hops
                        </button>
                        {picked !== PLAYER && (
                          <>
                            <button type="button" onClick={() => add('walk', { who: call(picked), to: { kind: 'out' } })}>
                              leaves the picture
                            </button>
                            <button type="button" onClick={() => add('person', { do: 'disappear', who: call(picked) })}>
                              is gone
                            </button>
                          </>
                        )}
                      </>
                    )}
                    <button type="button" aria-label="Let go" title="Let go (Esc)" onClick={() => setPicked(undefined)}>
                      ✕
                    </button>
                  </>
                ) : (
                  <span className="muted">Click or drag somebody, a way, or the camera. It becomes a step behind the chosen one.</span>
                )}
              </div>
            )}
            {start && !film && absent.length > 0 && (
              <div role="group" aria-label="Not in the picture" style={NOTE}>
                <span className="muted">not here:</span>
                {absent.map((key) => (
                  <button key={key} type="button" aria-pressed={picked === key} className={picked === key ? 'primary' : undefined} title="Click, then click the tile where they appear" onClick={() => setPicked(picked === key ? undefined : key)}>
                    {label(key)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </StageCanvas>
        <div style={{ width: 400, flex: 'none', borderLeft: '1px solid var(--line)', background: 'var(--panel)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '6px 10px', borderBottom: '1px solid var(--line)' }}>
            <PlayScene play={play} />
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
              <button type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!history.canUndo} onMouseDown={(e) => e.preventDefault()} onClick={() => act.current?.undo()}>
                ↶
              </button>
              <button type="button" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!history.canRedo} onMouseDown={(e) => e.preventDefault()} onClick={() => act.current?.redo()}>
                ↷
              </button>
            </span>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 8px 120px 4px' }}>
            <ScenePage source={source} actions={act} play={play} request={asked} onChosen={setChosen} walks={lengths} />
          </div>
        </div>
      </div>
    </>
  );
};
const NOTE: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '5px 10px', borderRadius: 8, background: 'var(--card)', border: '1px solid var(--line)', pointerEvents: 'auto', fontSize: 13 };

/** What a step says, shows over somebody, or does without being seen */
const labels = (moment: StageMoment | undefined, snap: StageSnap, names: StepNames, source: SceneSource, forks: StagePlay['forks']): Pick<StagePicture, 'words' | 'bubble' | 'told'> => {
  const block = moment?.block;
  if (!block) return {};
  switch (block.kind) {
    case 'line':
      return {
        words: (
          <>
            {block.speaker.type !== 'narrator' && <strong>{nameOf(block.speaker, source)}</strong>}
            {source.text(block.text) || '…'}
          </>
        ),
      };
    case 'choice':
      return {
        words: block.options.map((option, i) => (
          <div key={option.text} className={forks.some((fork) => fork.block.id === block.id && fork.path === i) ? 'taken' : undefined}>
            ❯ {source.text(option.text) || '…'}
          </div>
        )),
      };
    case 'bubble':
      return { bubble: { who: block.who === EVERYONE ? everyoneAt(snap).filter(({ kind }) => kind === 'person').map(({ key }) => key) : block.who === OWN_PARTY ? everyoneAt(snap).flatMap(({ key, own }) => (own?.party ? [key] : [])) : moment.who ? [moment.who] : [], sign: BUBBLE_LABELS[block.emotion].split(' ')[0] } };
    case 'walk':
    case 'person':
    case 'turn':
    case 'pose':
    case 'camera':
      return {};
    default: {
      const { icon, text } = chipOf({ ids: [block.id], block }, names);
      return { told: `${icon} ${text}` };
    }
  }
};
