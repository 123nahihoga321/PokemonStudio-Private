import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { walkConversationBlocks, type StudioConversationBlock } from '@modelEntities/conversation';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { ProjectData } from '@src/GlobalStateProvider';
import { forgetSounds, onSoundsChange, rememberSounds, soundFilesOf, soundsVersion } from '@utils/dialogue/soundLengths';

let project: string | null | undefined;
/**
 * Reads how long the sounds inside “at the same time” are (H5.4.1)
 * @returns another number each time more is known: whatever is worked out from `soundLengths.ts` depends on it
 */
export const useSoundLengths = (blocks: StudioConversationBlock[], pokemon: ProjectData['pokemon'] | undefined): number => {
  const [{ projectPath }] = useGlobalState();
  const version = useSyncExternalStore(onSoundsChange, soundsVersion);
  const files = useMemo(() => {
    const parts: StudioConversationBlock[] = [];
    walkConversationBlocks(blocks, (block) => block.kind === 'together' && parts.push(...block.blocks));
    return soundFilesOf(parts, pokemon);
  }, [blocks, pokemon]);
  const wanted = JSON.stringify([...files]);
  useEffect(() => {
    const read = window.api.readSoundLengths as typeof window.api.readSoundLengths | undefined;
    if (!projectPath || !read) return;
    if (project !== projectPath) forgetSounds();
    project = projectPath;
    const all = JSON.parse(wanted) as [string, string][];
    if (!all.length) return;
    read(
      { projectPath, names: all.map(([, name]) => name) },
      ({ seconds }) => project === projectPath && rememberSounds(Object.fromEntries(all.map(([key, name]) => [key, seconds[name]]))),
      ({ errorMessage }) => window.api.log.error('read-sound-lengths', errorMessage),
    );
  }, [projectPath, wanted]);
  return version;
};
