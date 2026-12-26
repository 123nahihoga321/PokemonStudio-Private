import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioMap } from '@modelEntities/map';
import { EVENT_NAME_TEXT_ID } from '@modelEntities/event/event';
import { useMapHistory } from '@hooks/useMapHistory';
import { useGlobalState } from '@src/GlobalStateProvider';
import { readText, useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { answerIn, collectFacts, type FactValue, type Situation } from '@utils/lines/situation';
import { withBarkLines } from '@utils/lines/lineEdits';
import { lineCondition } from '@utils/lines/chooseLine';
import { readSpeaker } from '@hooks/useDialogueData';
import { placedKey } from '@modelEntities/eventPlacements';
import { MapDraft } from '@utils/map/mapDraft';
import { mapProblems } from '@utils/map/mapProblems';
import { appearanceOf, mapSize, mapThings, presenceConditions, type MapThing } from '@utils/map/mapThings';
import { useOldThings } from './useOldThings';

/** Who speaks when the player talks to a thing, own words first: "map012#7", then "@sailor" */
export const speakersOf = (thing: MapThing, map: StudioMap): string[] => {
  if (thing.kind === 'character') return [thing.character.dbSymbol];
  if (thing.kind === 'sign') return [placedKey(map.dbSymbol, thing.placement.uid)];
  if (thing.kind !== 'person') return [];
  return [placedKey(map.dbSymbol, thing.placement.uid), ...(thing.placement.shared ? [thing.placement.who] : [])];
};

/** Everything the map view shows and does for one map */
export const useMapView = (map: StudioMap) => {
  const [state, setState] = useGlobalState();
  const data = useWorldLogicData();
  const history = useMapHistory();
  const { projectData, projectText } = state;
  const language = state.projectConfig?.language_config?.defaultLanguage ?? 'en';
  const text = useCallback((fileId: number, textId: number) => readText(projectText, language, fileId, textId), [projectText, language]);
  const eventName = useCallback((symbol: string) => (projectData.events?.[symbol] && text(EVENT_NAME_TEXT_ID, projectData.events[symbol].id as number).trim()) || symbol, [projectData.events, text]);
  const [selected, setSelected] = useState<string[]>([]);
  const [showOld, setShowOld] = useState(true);
  const [situations, setSituations] = useState<Record<string, Situation>>({});
  const situation = useMemo<Situation>(() => ({ map: String(map.id), ...situations[map.dbSymbol] }), [situations, map]);
  const size = useMemo(() => mapSize(map), [map]);

  const things = useMemo(() => mapThings(projectData, map, data, eventName), [projectData, map, data, eventName]);
  const old = useOldThings(map);
  const byId = useMemo(() => new Map([...things, ...old].map((thing) => [thing.id, thing])), [things, old]);
  const current = selected.length === 1 ? byId.get(selected[0]) : undefined;

  // facts: who is here, and what the selected person's lines ask about
  const facts = useMemo(() => {
    const speakers = current ? speakersOf(current, map).map((key) => readSpeaker(projectData, key)) : [];
    const lines = speakers.flatMap((speaker) => (speaker ? withBarkLines(speaker).lines.map(lineCondition) : []));
    return { presence: collectFacts(presenceConditions(projectData, things), data, projectData.quests ?? {}), all: collectFacts([...presenceConditions(projectData, things), ...lines], data, projectData.quests ?? {}) };
  }, [projectData, things, data, current, map]);
  const holds = useMemo(() => answerIn(situation, facts.all), [situation, facts]);
  const looks = useMemo(() => new Map([...things, ...old].map((thing) => [thing.id, appearanceOf(projectData, thing, holds)])), [things, old, projectData, holds]);
  const problems = useMemo(() => mapProblems(things, { projectData, map, size, data, text }), [things, projectData, map, size, data, text]);

  // things that are gone (deleted, undone) leave the selection
  useEffect(() => {
    if (selected.some((id) => !byId.has(id))) setSelected(selected.filter((id) => byId.has(id)));
  }, [selected, byId]);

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
      if (next) setSelected(Array.isArray(next) ? next : [next]);
    },
    [setState],
  );

  return {
    map, size, data, text, eventName, things, old, byId, current, looks, problems, holds, facts, situation, history, change,
    projectData,
    selected,
    select: setSelected,
    showOld,
    setShowOld,
    setFact: (id: string, value: FactValue) => setSituations((all) => ({ ...all, [map.dbSymbol]: { ...all[map.dbSymbol], [id]: value } })),
    setSituation: (next: Situation) => setSituations((all) => ({ ...all, [map.dbSymbol]: next })),
    changedFacts: Object.keys(situations[map.dbSymbol] ?? {}).length > 0,
    resetSituation: () => setSituations((all) => ({ ...all, [map.dbSymbol]: {} })),
    openMap: (symbol: string) => setState((s) => ({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, map: symbol } })),
  };
};
export type MapView = ReturnType<typeof useMapView>;
