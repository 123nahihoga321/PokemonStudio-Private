import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import log from 'electron-log';
import { Marshal } from 'ts-marshal';
import { defineBackendServiceFunction } from './defineBackendServiceFunction';

export type WorldStateImportSourcesInput = { projectPath: string };
export type WorldStateImportSourcesOutput = {
  /** Switch names from Data/System.rxdata, indexed by switch id */
  switches: (string | null)[];
  /** Variable names from Data/System.rxdata, indexed by variable id */
  variables: (string | null)[];
};

const names = (value: unknown): (string | null)[] =>
  Array.isArray(value) ? value.map((name) => (typeof name === 'string' ? name : null)) : [];

// Everything the World state import reads; the merge itself is pure (utils/worldState/importWorldStates.ts) so it can be tested
const worldStateImportSources = async (payload: WorldStateImportSourcesInput): Promise<WorldStateImportSourcesOutput> => {
  log.info('world-state-import-sources');
  const systemPath = path.join(payload.projectPath, 'Data', 'System.rxdata');
  let switches: (string | null)[] = [];
  let variables: (string | null)[] = [];
  if (fs.existsSync(systemPath)) {
    const system = Marshal.load(await fsPromises.readFile(systemPath)) as Record<string, unknown>;
    switches = names(system['@switches']);
    variables = names(system['@variables']);
  }
  log.info('world-state-import-sources/success', { switches: switches.length, variables: variables.length });
  return { switches, variables };
};

export const registerWorldStateImportSources = defineBackendServiceFunction('world-state-import-sources', worldStateImportSources);
