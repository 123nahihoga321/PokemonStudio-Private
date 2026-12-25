import log from 'electron-log';
import path from 'path';
import fs from 'fs';
import { defineBackendServiceFunction } from './defineBackendServiceFunction';

export type SaveWorldStateIdsInput = { projectPath: string; worldStateIds: string };

// Data/Studio/worldStateIds.json: world state uid / switch / variable counters (never reused, even after deletion).
// It sits beside the worldStates folder, not inside it, so Studio2PSDK does not read it as a group.
const saveWorldStateIds = async (payload: SaveWorldStateIdsInput) => {
  log.info('save-world-state-ids');
  fs.writeFileSync(path.join(payload.projectPath, 'Data', 'Studio', 'worldStateIds.json'), payload.worldStateIds);
  log.info('save-world-state-ids/success');
  return {};
};

export const registerSaveWorldStateIds = defineBackendServiceFunction('save-world-state-ids', saveWorldStateIds);
