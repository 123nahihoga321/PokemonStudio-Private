import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { getUntrackedObject } from 'react-tracked';
import type { StudioCheckpoint, StudioCheckpointPlace } from '@modelEntities/checkpoint';
import { CHECKPOINT_PLACE_VALIDATOR } from '@modelEntities/checkpoint';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import type { StudioConversationBlock } from '@modelEntities/conversation';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { checkpointTitle, startOf } from '@utils/checkpoints/checkpointFacts';
import { hasBattle, hasChoosing, hasOwn, hasParty, isAround, leftBefore, onlyMapOf, peopleOf, peopleOfScene, talkersOfScene, type ScenePerson } from '@utils/dialogue/scenePlay';
import type { Situation } from '@utils/lines/situation';
import { placeOfStart, sceneStarts, startsAlone } from '@utils/memory/sceneStarts';
import type { MemoryUse } from '@utils/quests/questUsage';
import { useCheckpoints } from './useCheckpoints';

/** On the map view a scene is played as the map shows it: what "As if" changes on top of the checkpoint, and whoever is picked */
export const PlayedOnMap = createContext<{ changes?: Situation; who?: string }>({});

/** A scene of World › Scenes, or a line and the scene that follows it */
export type ScenePlayTarget = { name: string } | { speaker: string; line: number };
/** Where the player starts: beside someone, or on a tile */
type Where = { nextTo: string; side?: StudioDirection } | { place: StudioCheckpointPlace };
const SIDES: Record<StudioDirection, string> = { 2: 'below', 4: 'on the left', 6: 'on the right', 8: 'above' };

// Where each scene was tried last: on this PC only, not part of the project
const PLACES = 'verdiaScenePlaces';
const remembered = (): Record<string, Record<string, unknown>> => {
  try {
    return JSON.parse(localStorage.getItem(PLACES) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
const readWhere = (project: string, key: string, people: ScenePerson[], maps: Set<number>): Where | undefined => {
  const kept = remembered()[project]?.[key] as { nextTo?: unknown; place?: unknown } | undefined;
  if (typeof kept?.nextTo === 'string' && people.some(({ who }) => who === kept.nextTo)) return { nextTo: kept.nextTo };
  const place = CHECKPOINT_PLACE_VALIDATOR.safeParse(kept?.place);
  return place.success && maps.has(place.data.map) ? { place: place.data } : undefined;
};

const NO_USES: Map<string, MemoryUse[]> = new Map();

/**
 * ▶ on a scene (H4.5b): saves the project, then starts the game beside the right person, who plays the scene at once
 * @param byScene who plays the scenes of World › Scenes; not needed for a line, whose speaker is known
 */
export const useScenePlay = (target: ScenePlayTarget, blocks: StudioConversationBlock[], data: WorldLogicData, byScene = NO_USES) => {
  const [state] = useGlobalState();
  // the project itself: a proxy would note every placement of every map (see useSceneSource)
  const projectData = getUntrackedObject(state.projectData) ?? state.projectData;
  const project = state.projectPath ?? '';
  const { list, chosen, choose, play } = useCheckpoints();
  const { changes, who: pickedOnMap } = useContext(PlayedOnMap);
  const key = 'name' in target ? `scene:${target.name}` : `line:${target.speaker}.${target.line}`;
  const [picked, setPicked] = useState<{ key: string; where: Where } | undefined>();
  /** what is asked now: the place (`keep`: only to remember it, else it starts then), or what has to be known first. from: the step that was asked for */
  const [asking, setAsking] = useState<{ what: 'place' | 'warning'; keep?: boolean; from?: string } | undefined>();
  const accepted = useRef('');
  const subject = 'name' in target ? target.name : target.speaker;
  const people = useMemo(() => ('name' in target ? peopleOfScene(projectData, data, subject, byScene) : peopleOf(projectData, data, subject)), [projectData, data, key, byScene]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Whom the player talks to for it to start; its main character when nothing starts it yet */
  const talkers = useMemo(() => {
    if (!('name' in target)) return people;
    const all = talkersOfScene(projectData, data, subject, byScene);
    return all.length || sceneStarts(projectData.worldStates).some(({ scene }) => scene === target.name) ? all : people;
  }, [people, projectData, data, key, byScene]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A scene that starts where the player walks is tried there (H5.3) */
  const startsAt = useMemo((): (Where & { name?: string }) | undefined => {
    const start = 'name' in target ? sceneStarts(projectData.worldStates).find((one) => one.scene === target.name && one.where?.kind === 'inside') : undefined;
    const place = start?.where && placeOfStart(projectData, start.where);
    return place && start?.where?.kind === 'inside' ? { place, name: data.places.find(({ id }) => id === (start.where as { place: string }).place)?.label } : undefined;
  }, [key, projectData.worldStates, projectData.eventPlacements, projectData.maps, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const where = useMemo((): Where | undefined => {
    const maps = new Set(Object.values(projectData.maps ?? {}).map(({ id }) => id));
    const onMap = people.some(({ who }) => who === pickedOnMap) && pickedOnMap ? { nextTo: pickedOnMap } : undefined;
    const now = picked?.key === key ? picked.where : onMap ?? readWhere(project, key, people, maps);
    if (now && (!('nextTo' in now) || people.some(({ who }) => who === now.nextTo))) return now;
    if (startsAt) return startsAt;
    return people[0] && { nextTo: people[0].who };
  }, [picked, key, project, people, projectData.maps, pickedOnMap, startsAt]);
  /** Nobody is talked to where the scene starts by itself: they do not look at the player (H5.3c) */
  const alone = useMemo(() => 'name' in target && !!where && 'place' in where && startsAlone(projectData, target.name, where.place), [key, where, projectData]); // eslint-disable-line react-hooks/exhaustive-deps
  const nextTo = where && 'nextTo' in where ? where.nextTo : '';
  const person = people.find(({ who }) => who === nextTo);

  const battle = useMemo(() => hasBattle(blocks, projectData.conversations ?? {}), [blocks, projectData.conversations]);
  const absent = useMemo(() => !!nextTo && isAround(projectData, data, nextTo, chosen, changes) === false, [projectData, data, nextTo, chosen, changes]);
  const choosing = useMemo(() => hasChoosing(blocks, projectData.conversations ?? {}), [blocks, projectData.conversations]);
  const own = useMemo(() => hasOwn(blocks, projectData.conversations ?? {}), [blocks, projectData.conversations]);
  const noParty = (battle || choosing || own) && !hasParty(chosen, changes);
  const when = chosen ? checkpointTitle(chosen, data) : 'a new game';
  const warnings = [
    ...(noParty ? [`${battle ? 'There is a battle in it' : choosing ? 'The player chooses a Pokémon in it' : 'The player’s own Pokémon are in it'}, and in ${chosen ? `“${when}”` : 'a new game'} the player has no Pokémon: ${battle ? 'the battle counts as lost' : choosing ? 'it goes on with “nobody fits”' : 'nobody is seen'}.`] : []),
    ...(absent ? [`${person?.name ?? nextTo} is not there at that moment of the story: the scene is played without them.`] : []),
  ];

  const choosePlace = (next: Where) => {
    setPicked({ key, where: next });
    try {
      const all = remembered();
      localStorage.setItem(PLACES, JSON.stringify({ ...all, [project]: { ...all[project], [key]: next } }));
    } catch {
      // only a convenience
    }
  };
  /** @param at where, when that was just answered */
  const go = (from?: string, at: Where | undefined = where, checkpoint: StudioCheckpoint | undefined = chosen) => {
    const before = from ? leftBefore(blocks, from, projectData.conversations ?? {}, at && ('place' in at ? at.place.map : onlyMapOf(projectData, at.nextTo))) : {};
    if (!at && !before.goTo) return setAsking({ what: 'place', from });
    setAsking(undefined);
    const beside = at && 'nextTo' in at ? at.nextTo : '';
    const who = beside || ('speaker' in target ? target.speaker : people[0]?.who ?? '');
    return play({
      ...startOf(checkpoint, changes, at && 'place' in at ? at.place : undefined),
      scene: { ...target, who, nextTo: before.goTo ? '' : beside, ...(beside && !before.goTo && at && 'nextTo' in at && at.side && { side: at.side }), ...(at && 'name' in target && 'place' in at && startsAlone(projectData, target.name, at.place) && { turn: false as const }), ...(from && { from }), ...(Object.keys(before).length && { before }) },
    });
  };
  return {
    data,
    people,
    talkers,
    where,
    nextTo,
    alone,
    /** "next to Lyra", "on Verdale Harbour (12, 7)" */
    place: person ? `next to ${people.length > 1 && nextTo !== pickedOnMap ? person.label : person.name}${where && 'nextTo' in where && where.side ? `, ${SIDES[where.side]}` : ''}` : where && where === startsAt && startsAt.name ? `in ${startsAt.name}` : where && 'place' in where ? `on ${data.mapName(where.place.map)} (${where.place.x}, ${where.place.y})` : 'where?',
    when,
    checkpoints: list,
    chosen,
    choose,
    asIf: !!changes && Object.keys(changes).length > 0,
    warnings,
    /** the checkpoints that have a party, when that is what is missing */
    withParty: noParty ? list.filter((checkpoint) => hasParty(checkpoint)) : [],
    choosePlace,
    /** Only until this page is left */
    tryFrom: (next: Where) => setPicked({ key, where: next }),
    asking,
    setAsking,
    /** Starts, or asks first: where, and once about what will not be as in the game */
    start: (from?: string) => {
      if (warnings.length && accepted.current !== warnings.join()) return setAsking({ what: 'warning', from });
      return go(from);
    },
    startAnyway: () => {
      accepted.current = warnings.join();
      go(asking?.from);
    },
    startWith: (checkpoint: StudioCheckpoint) => {
      choose(checkpoint.dbSymbol);
      go(asking?.from, where, checkpoint);
    },
    /** The place that was asked for */
    answerPlace: (place: StudioCheckpointPlace) => {
      choosePlace({ place });
      if (asking?.keep) setAsking(undefined);
      else go(asking?.from, { place });
    },
  };
};
export type ScenePlay = ReturnType<typeof useScenePlay>;
