import { useEffect, useMemo, useState } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioQuest } from '@modelEntities/quest';
import { SavingMap } from '@utils/SavingUtils';
import { ensureQuestDesign, withObjectiveKeys, type DesignedQuest } from '@utils/quests/questDesign';
import { buildQuestUsage } from '@utils/quests/questUsage';
import type { QuestProblemContext } from '@utils/quests/questProblems';
import { applyTexts, useDialogueData } from './useDialogueData';

/** Collections whose conditions and effects can name an objective */
const REFERRING = ['events', 'conversations', 'characters', 'characterTypes', 'quests'] as const;

/**
 * A quest as the Stages tab edits it. Data and texts change in one state update; the first change to an older quest gives
 * its objectives keys and rewrites every condition and effect that named them by position.
 */
export const useQuestDesign = (quest: StudioQuest) => {
  const [, setState] = useGlobalState();
  const { text, writeTexts } = useDialogueData();
  const design = useMemo(() => ensureQuestDesign(quest), [quest]);

  /** write(text) stores a new text and returns its id */
  const change = (mutate: (draft: DesignedQuest, write: (text: string) => number) => void) =>
    setState((current) => {
      const source = current.projectData.quests[quest.dbSymbol];
      const draft = ensureQuestDesign(source);
      const keys = draft.objectives.map((objective, i) => (source.objectives[i]?.verdia ? undefined : objective.verdia?.key));
      const texts: [number, string][] = [];
      mutate(draft, (value) => {
        texts.push([draft.verdia.nextTextId, value]);
        return draft.verdia.nextTextId++;
      });
      draft.isPrimary = draft.verdia.category === 'main';
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key: 'quests', id: quest.dbSymbol }, 'UPDATE');
      const projectData = { ...current.projectData, quests: { ...current.projectData.quests, [quest.dbSymbol]: draft as StudioQuest } };
      if (keys.some(Boolean)) {
        REFERRING.forEach((collection) => {
          const entities = { ...projectData[collection] } as Record<string, unknown>;
          Object.entries(entities).forEach(([symbol, entity]) => {
            const updated = withObjectiveKeys(entity, quest.dbSymbol, keys);
            if (!updated) return;
            entities[symbol] = updated;
            savingData.set({ key: collection, id: symbol }, 'UPDATE');
          });
          Object.assign(projectData, { [collection]: entities });
        });
      }
      return { ...current, ...applyTexts(current, texts.length ? [{ fileId: draft.verdia.textFile, texts }] : []), projectData, savingData };
    });

  return {
    /** the quest with its design (made up for an older quest, saved at the first change) */
    quest: design,
    /** the quest as the project has it */
    source: quest,
    change,
    text: (id: number | null | undefined) => (id === null || id === undefined ? '' : text(design.verdia.textFile, id)),
    /** changes a text, or creates it when the field has none yet */
    setText: (id: number | null, value: string, assign: (draft: DesignedQuest, id: number) => void) =>
      id === null ? change((draft, write) => assign(draft, write(value))) : writeTexts(design.verdia.textFile, [[id, value]]),
  };
};
export type QuestDesignApi = ReturnType<typeof useQuestDesign>;

/** Data/story_events.json as it is on disk (older system, read only) */
export const useStoryEventsFile = () => {
  const [state] = useGlobalState();
  const projectPath = state.projectPath;
  const [content, setContent] = useState('');
  useEffect(() => {
    if (!projectPath) return undefined;
    return window.api.worldStateImportSources({ projectPath }, ({ storyEvents }) => setContent(storyEvents), () => undefined);
  }, [projectPath]);
  return content;
};

/** Everything the quest problem checker looks at; rebuilt only when that data changes */
export const useQuestProblemContext = (storyEvents: string): QuestProblemContext => {
  const [state] = useGlobalState();
  const { events, conversations, characters, characterTypes, quests, trainers, items, pokemon, maps, eventPlacements, shops } = state.projectData;
  const usage = useMemo(() => buildQuestUsage({ events, conversations, characters, characterTypes, quests, eventPlacements, shops }, storyEvents), [events, conversations, characters, characterTypes, quests, eventPlacements, shops, storyEvents]);
  return useMemo(
    () => ({
      quests: quests ?? {},
      usage,
      characters: characters ?? {},
      characterTypes: characterTypes ?? {},
      trainers: trainers ?? {},
      items: items ?? {},
      creatures: pokemon ?? {},
      mapIds: Object.values(maps ?? {}).map((map) => map.id),
    }),
    [quests, usage, characters, characterTypes, trainers, items, pokemon, maps],
  );
};
