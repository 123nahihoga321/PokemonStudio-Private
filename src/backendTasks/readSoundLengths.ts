import fs from 'fs';
import path from 'path';
import { soundLength } from '@utils/soundLength';
import { defineBackendServiceFunction } from './defineBackendServiceFunction';

/** names: files in the project, with or without their ending, as the game asks for them ("audio/me/fanfare") */
export type ReadSoundLengthsInput = { projectPath: string; names: string[] };
/** A file that is missing, or that nobody can read (.mid), is left out */
export type ReadSoundLengthsOutput = { seconds: Record<string, number> };

/** The endings PSDK looks for, in its order */
const ENDINGS = ['', '.ogg', '.mp3', '.wav'];
const known = new Map<string, { of: string; seconds: number | undefined }>();

/** Read once, and again when the file has changed */
const lengthOf = (file: string): number | undefined => {
  const { size, mtimeMs } = fs.statSync(file);
  const of = `${size} ${mtimeMs}`;
  const before = known.get(file);
  if (before?.of === of) return before.seconds;
  const seconds = soundLength(fs.readFileSync(file));
  known.set(file, { of, seconds });
  return seconds;
};

export const readSoundLengths = async ({ projectPath, names }: ReadSoundLengthsInput): Promise<ReadSoundLengthsOutput> => {
  const seconds: Record<string, number> = {};
  names.forEach((name) => {
    const file = ENDINGS.map((ending) => path.join(projectPath, `${name}${ending}`)).find((one) => fs.existsSync(one) && fs.statSync(one).isFile());
    const length = file && lengthOf(file);
    if (length) seconds[name] = length;
  });
  return { seconds };
};

export const registerReadSoundLengths = defineBackendServiceFunction('read-sound-lengths', readSoundLengths);
