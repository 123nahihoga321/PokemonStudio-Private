import { useCallback } from 'react';
import { MAP_NAME_TEXT_ID } from '@modelEntities/map';
import type { StudioCheckpoint } from '@modelEntities/checkpoint';
import { readText } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { checkpointTitle } from '@utils/checkpoints/checkpointFacts';

/** Names of checkpoints where the big lists of the condition editors are not needed (the Play menu is always there) */
export const useCheckpointTitle = () => {
  const [{ projectData, projectText, projectConfig }] = useGlobalState();
  const language = projectConfig?.language_config?.defaultLanguage ?? 'en';
  return useCallback(
    (checkpoint: StudioCheckpoint) => checkpointTitle(checkpoint, { mapName: (id) => readText(projectText, language, MAP_NAME_TEXT_ID, id).trim() || Object.values(projectData?.maps ?? {}).find((map) => map.id === id)?.dbSymbol || `map ${id}` }),
    [projectData, projectText, language],
  );
};
