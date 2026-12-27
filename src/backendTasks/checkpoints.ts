import fs from 'fs';
import path from 'path';
import log from 'electron-log';
import { startPSDKFromCheckpoint } from '../services/startPSDK';
import { defineBackendServiceFunction } from './defineBackendServiceFunction';

// Data/checkpoints: starts for testing (Habitat H4.1). Not in Data/Studio: the game compiles every folder in there.
//   <name>.json  a checkpoint     <name>.save  the complete save of a moment kept with F9     _start.json  the next start

export type CheckpointsInput = { projectPath: string } & (
  | { action: 'list' }
  /** content: the checkpoint as JSON */
  | { action: 'write'; name: string; content: string }
  /** save: also delete this complete save (nobody else uses it) */
  | { action: 'delete'; name: string; save?: string }
  | { action: 'start'; content: string }
);
/** files: every checkpoint as JSON; saves: names of the complete saves that are there */
export type CheckpointsOutput = { files: string[]; saves: string[] };

const NAME = /^[a-z][a-z0-9_]*$/;
const fileOf = (folder: string, name: string, extension: string) => {
  if (!NAME.test(name)) throw new Error(`"${name}" is not the name of a checkpoint`);
  return path.join(folder, `${name}${extension}`);
};

const checkpoints = async (input: CheckpointsInput): Promise<CheckpointsOutput> => {
  const folder = path.join(input.projectPath, 'Data', 'checkpoints');
  if (input.action !== 'list') {
    log.info('checkpoints', input.action);
    fs.mkdirSync(folder, { recursive: true });
  }
  if (input.action === 'write') fs.writeFileSync(fileOf(folder, input.name, '.json'), input.content);
  if (input.action === 'delete') {
    fs.rmSync(fileOf(folder, input.name, '.json'), { force: true });
    if (input.save) fs.rmSync(fileOf(folder, input.save, '.save'), { force: true });
  }
  if (input.action === 'start') {
    fs.writeFileSync(path.join(folder, '_start.json'), input.content);
    startPSDKFromCheckpoint(input.projectPath);
  }
  const names = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  return {
    files: names.filter((name) => name.endsWith('.json') && NAME.test(name.slice(0, -5))).map((name) => fs.readFileSync(path.join(folder, name), 'utf-8')),
    saves: names.filter((name) => name.endsWith('.save')).map((name) => name.slice(0, -5)),
  };
};

export const registerCheckpoints = defineBackendServiceFunction('checkpoints', checkpoints);
