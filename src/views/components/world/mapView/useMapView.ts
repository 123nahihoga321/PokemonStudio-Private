import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioMap } from '@modelEntities/map';
import { EVENT_NAME_TEXT_ID } from '@modelEntities/event/event';
import { TRAINER_CLASS_NAME_TEXT_ID } from '@modelEntities/trainerClass';
import { useMapHistory } from '@hooks/useMapHistory';
import { useGlobalState, type ProjectData } from '@src/GlobalStateProvider';
import { readText, useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { answerIn, collectFacts, conditionLeaves, factId, timeFact, withKnowledge, type Fact, type FactValue, type Situation } from '@utils/lines/situation';
import type { StudioCheckpointPlace } from '@modelEntities/checkpoint';
import { settledFacts, situationFor, startOf } from '@utils/checkpoints/checkpointFacts';
import { useCheckpoints } from '@hooks/useCheckpoints';
import { withBarkLines } from '@utils/lines/lineEdits';
import { lineCondition } from '@utils/lines/chooseLine';
import { readSpeaker } from '@hooks/useDialogueData';
import { placedKey } from '@modelEntities/eventPlacements';
import { MapDraft } from '@utils/map/mapDraft';
import { mapProblems } from '@utils/map/mapProblems';
import { appearanceOf, jobConditions, mapSize, mapThings, presenceConditions, type DoorThing, type MapThing } from '@utils/map/mapThings';
import { arrivalOf } from '@utils/map/mapJobs';
import { crowdNumber, crowdsOf, type CrowdHere } from '@utils/map/crowds';
import { placeId, placementId } from '@utils/map/mapEdits';
import type { DaySource, PlacesEdit } from '@utils/map/dayStrip';
import type { StudioCharacter } from '@modelEntities/character';
import { useOldThings } from './useOldThings';

/** Who speaks when the player talks to a thing, own words first: "map012#7", then "@sailor" */
export const speakersOf = (thing: MapThing, map: StudioMap): string[] => {
  if (thing.kind === 'character') return [thing.character.dbSymbol];
  if (thing.kind === 'sign') return [placedKey(map.dbSymbol, thing.placement.uid)];
  if (thing.kind !== 'person') return [];
  return [placedKey(map.dbSymbol, thing.placement.uid), ...(thing.placement.shared ? [thing.placement.who] : [])];
};

/** Who "this person" is for a fact (World::Memory.speaker_key): a character, or the background type of someone on the map */
const personOf = (thing: MapThing, { events }: ProjectData): string | undefined => {
  if (thing.kind === 'character') return thing.character.dbSymbol;
  if (!('placement' in thing)) return undefined;
  const event = events?.[thing.placement.event];
  if (event && 'character' in event && event.character) return event.character;
  if (event && 'characterType' in event && event.characterType) return `@${event.characterType}`;
  return thing.placement.who || undefined;
};

const isClock = (id: string) => id === 'time' || id === 'weekday';

// ids of people in the game: World::Events::BASE_ID and World::Places::CHARACTER_ID
const PLACED_ID = 20000;
const CHARACTER_ID = 40000;

/**
 * Everything the map view shows and does for one map
 * @param moment what "As if" belongs to: this map, or a scene on the stage, which may go to other maps (H5.3)
 */
export const useMapView = (map: StudioMap, moment: string = map.dbSymbol) => {
  const [state, setState] = useGlobalState();
  const data = useWorldLogicData();
  const history = useMapHistory();
  const { projectData, projectText } = state;
  const language = state.projectConfig?.language_config?.defaultLanguage ?? 'en';
  const text = useCallback((fileId: number, textId: number) => readText(projectText, language, fileId, textId), [projectText, language]);
  const eventName = useCallback((symbol: string) => (projectData.events?.[symbol] && text(EVENT_NAME_TEXT_ID, projectData.events[symbol].id as number).trim()) || symbol, [projectData.events, text]);
  /** "Youngster", for a trainer's symbol */
  const trainerClass = useCallback(
    (symbol: string) => {
      const type = projectData.trainers?.[symbol]?.classSymbol as string | undefined;
      const known = type ? projectData.trainerClasses?.[type] : undefined;
      return (known && text(TRAINER_CLASS_NAME_TEXT_ID, known.id).trim()) || (type && type !== '__undef__' ? type : 'trainer');
    },
    [projectData.trainers, projectData.trainerClasses, text],
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [showOld, setShowOld] = useState(true);
  const [situations, setSituations] = useState<Record<string, Situation>>({});
  /** the hour and the day are the same on every map one looks at; a scene on the stage has its own (H3.2b) */
  const [clock, setClock] = useState<Situation>({});
  const onMap = moment === map.dbSymbol;
  const size = useMemo(() => mapSize(map), [map]);

  const things = useMemo(() => mapThings(projectData, map, data, eventName), [projectData, map, data, eventName]);
  const old = useOldThings(map);
  const byId = useMemo(() => new Map([...things, ...old].map((thing) => [thing.id, thing])), [things, old]);
  const current = selected.length === 1 ? byId.get(selected[0]) : undefined;

  // facts: who is here, and what the selected person's lines ask about
  const facts = useMemo(() => {
    const speakers = current ? speakersOf(current, map).map((key) => readSpeaker(projectData, key)) : [];
    const lines = speakers.flatMap((speaker) => (speaker ? withBarkLines(speaker).lines.map(lineCondition) : []));
    // the player is on this map, so this visit already counts
    const here = (fact: Fact): Fact => (fact.id === `memory:map.entered:${map.id}` ? { ...fact, start: 1 } : fact);
    const presence = presenceConditions(projectData, things);
    return { presence: collectFacts(presence, data, projectData.quests ?? {}).map(here), all: collectFacts([...presence, ...lines, ...jobConditions(current)], data, projectData.quests ?? {}, current && personOf(current, projectData)).map(here) };
  }, [projectData, things, data, current, map]);

  // the checkpoint "As if" starts from, and what was changed on top of it
  const checkpoints = useCheckpoints();
  const { chosen } = checkpoints;
  /** Whose value "for this character", "for this map" means on this map: everyone who asks, the picked one first */
  const owners = useCallback(
    (id: string): string[] => {
      const uid = Number(id.split(':')[1]);
      const fact = id.startsWith('fact:');
      const along = id.startsWith('with:');
      const scope = along ? 'character' : fact ? 'person' : data.row(uid)?.entry.scope;
      if (scope === 'map') return [String(map.id)];
      if (scope !== 'character' && scope !== 'event' && scope !== 'person') return [];
      const asks = (thing: MapThing) => {
        const lines = speakersOf(thing, map).flatMap((key) => readSpeaker(projectData, key)?.lines ?? []);
        return [...presenceConditions(projectData, [thing]), ...jobConditions(thing), ...lines.map(lineCondition)]
          .flatMap(conditionLeaves)
          .some((leaf) => (along ? leaf.kind === 'with_player' && factId(leaf) === id : fact ? leaf.kind === 'fact' && leaf.uid === uid && factId(leaf).endsWith(':this') : leaf.kind === 'state' && leaf.uid === uid && (leaf.owner === undefined || leaf.owner === 'this')));
      };
      const owner = (thing: MapThing): string | undefined => {
        if (scope === 'person') return personOf(thing, projectData);
        if (scope === 'event') return thing.kind === 'character' ? `${map.id},${CHARACTER_ID + thing.character.id}` : 'placement' in thing ? `${map.id},${PLACED_ID + thing.placement.uid}` : undefined;
        if (thing.kind === 'character') return thing.character.dbSymbol;
        const event = 'placement' in thing ? projectData.events?.[thing.placement.event] : undefined;
        return (event && 'character' in event && event.character) || undefined;
      };
      return [...new Set([...(current ? [current] : []), ...things].filter(asks).flatMap((thing) => owner(thing) ?? []))];
    },
    [data, map, projectData, things, current],
  );
  const base = useMemo(() => situationFor(chosen, facts.all, owners, data.hours), [chosen, facts, owners, data.hours]);
  const changes = useMemo(() => ({ ...(onMap && clock), ...situations[moment] }), [situations, moment, onMap, clock]);
  const situation = useMemo<Situation>(() => ({ ...base, map: String(map.id), ...changes }), [base, changes, map]);
  /** What a day is worked out from: "As if", but for the hour. Dragging the time does not work it out again */
  const asked = JSON.stringify({ ...changes, map: String(map.id), time: undefined });
  const day = useMemo((): DaySource => ({ projectData, data, checkpoint: chosen, changes: JSON.parse(asked) as Situation }), [projectData, data, chosen, asked]);
  /** The game as "As if" shows it, on a tile of this map */
  const playFrom = (at: Omit<StudioCheckpointPlace, 'map'>) => checkpoints.play(startOf(chosen, settledFacts(changes, owners), { ...at, map: map.id }));
  const holds = useMemo(() => answerIn(situation, facts.all, data), [situation, facts, data]);
  // an hour at which nobody goes anywhere is the same picture: the map is not drawn again while the time is dragged (H3.2b)
  const seen = useRef<{ text: string; looks: Map<string, ReturnType<typeof appearanceOf>> } | undefined>(undefined);
  const looks = useMemo(() => {
    const now = [...things, ...old].map((thing) => [thing.id, appearanceOf(projectData, thing, holds)] as const);
    const as = JSON.stringify(now);
    if (seen.current?.text !== as) seen.current = { text: as, looks: new Map(now) };
    return seen.current.looks;
  }, [things, old, projectData, holds]);
  // crowds (H3.4): an example of who is there, and how many of them now. Only the number changes with the hour
  const crowdAreas = projectData.eventPlacements?.[map.dbSymbol]?.areas;
  const filled = useMemo(() => (crowdAreas?.some(({ crowd }) => crowd) ? crowdsOf(projectData, map) : []), [crowdAreas && projectData.eventPlacements, projectData.characters, projectData.characterTypes, map]); // eslint-disable-line react-hooks/exhaustive-deps
  const numbers = filled.map(({ crowd }) => crowdNumber(crowd, holds)).join();
  const crowds = useMemo(() => {
    const counts = numbers.split(',').map(Number);
    return new Map(filled.map((one, i): [string, CrowdHere] => [one.area.key, { ...one, number: counts[i] }]));
  }, [filled, numbers]);
  const problems = useMemo(() => mapProblems(things, { projectData, map, size, data, text }), [things, projectData, map, size, data, text]);

  // things that are gone (deleted, undone) leave the selection. One that was just made is selected before the project with it arrives here
  const made = useRef(new Set<string>());
  useEffect(() => {
    made.current.forEach((id) => byId.has(id) && made.current.delete(id));
    const there = (id: string) => byId.has(id) || made.current.has(id);
    if (!selected.every(there)) setSelected(selected.filter(there));
  }, [selected, byId]);

  /** Picks things that may only be there in a moment */
  const show = useCallback((ids: string[]) => {
    made.current = new Set(ids);
    setSelected(ids);
  }, []);

  /** One change of the project; `edit` returns what is selected afterwards */
  const latest = useRef(state);
  latest.current = state;
  const change = useCallback(
    (edit: (draft: MapDraft) => string | string[] | undefined | void) => {
      // the edit is run once to know its new ids, then on the state as it is when React applies it
      const next = edit(new MapDraft(latest.current));
      setState((currentState) => {
        const draft = new MapDraft(currentState);
        edit(draft);
        return draft.finish();
      });
      if (next) show(Array.isArray(next) ? next : [next]);
    },
    [setState, show],
  );

  return {
    map, size, data, text, eventName, trainerClass, things, old, byId, current, looks, crowds, problems, holds, facts, situation, history, change, checkpoints, base, playFrom,
    /** what was changed on top of the checkpoint, each value said for whoever it is kept for */
    changes: () => settledFacts(changes, owners),
    projectData,
    selected,
    select: setSelected,
    showOld,
    setShowOld,
    /** Another moment begins like this, unless it was set before */
    keepAs: (other: string, like: Situation) => setSituations((all) => (all[other] ? all : { ...all, [other]: like })),
    day,
    /** changes the list of places of somebody; a new place on this map is picked afterwards */
    editPlaces: (symbol: string) => (edit: (character: StudioCharacter) => PlacesEdit & { key?: string }) =>
      change((draft) => {
        const character = draft.character(symbol);
        if (!character) return undefined;
        const { key, ...places } = edit(character);
        draft.setCharacter(symbol, places);
        return key && places.places.some((place) => place.key === key && place.map === map.id) ? placeId(symbol, key) : undefined;
      }),
    /** how late it is on the map ("18:30"), and which day */
    time: String(situation.time ?? timeFact(data.hours).start),
    weekday: String(situation.weekday ?? '1'),
    /** what was changed, as it is kept */
    asIf: changes,
    setFact: (id: string, value: FactValue) => {
      if (onMap && isClock(id)) setClock((all) => ({ ...all, [id]: value }));
      else setSituations((all) => ({ ...all, [moment]: withKnowledge(all[moment] ?? {}, id, value, base) }));
    },
    setSituation: (next: Situation) => setSituations((all) => ({ ...all, [moment]: Object.fromEntries(Object.entries(next).filter(([id, value]) => id !== 'map' && !(onMap && isClock(id)) && value !== base[id])) })),
    changedFacts: Object.keys(changes).length > 0,
    resetSituation: () => {
      setSituations((all) => ({ ...all, [moment]: {} }));
      if (onMap) setClock({});
    },
    /** @param ids what is picked there: the map may arrive here later than the pick, which waits for it */
    openMap: (symbol: string, ids: string[] = []) => {
      show(ids);
      setState((s) => ({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, map: symbol } }));
    },
    show,
  };
};
export type MapView = ReturnType<typeof useMapView>;

/** Opens the map a door leads to, with the door on the other side picked */
export const goThrough = (view: MapView, thing: DoorThing) => {
  const to = arrivalOf(view.projectData, thing.job.to);
  if (!to) return;
  const ids = to.door ? [placementId(to.map.dbSymbol, to.door.uid)] : [];
  if (to.map.dbSymbol !== view.map.dbSymbol) view.openMap(to.map.dbSymbol, ids);
  else view.select(ids);
};
