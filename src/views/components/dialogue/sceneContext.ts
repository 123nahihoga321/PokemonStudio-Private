import { createContext, useContext, useEffect, useState } from 'react';
import type { SceneEditing } from '@hooks/useSceneEditing';
import type { ScenePlay } from '@hooks/useScenePlay';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { Place } from '@utils/dialogue/blockTree';
import type { MomentNote } from '@utils/dialogue/sceneMoments';
import { CHANNELS, type SoundFiles, type StepNames } from '@utils/dialogue/stepLabels';
import type { StudioSoundChannel } from '@modelEntities/conversation';

/** Where something that is dragged would go: a line beside a step, or the end of a path */
export type DropMark = { id: string; side: 'before' | 'after' } | { end: string } | { /** on a step: at the same time as that one (H5.4) */ onto: string };
export type SceneView = {
  scene: SceneEditing;
  names: StepNames;
  /** the settings of the chosen step are at the side; otherwise they open below it */
  side: boolean;
  problems: Map<string, string[]>;
  /** where people are at each step, as far as that is certain (H5.1) */
  moments: Map<string, MomentNote>;
  /** another number each time more is known of how long sounds are (H5.4.1) */
  sounds: number;
  /** the menu that ＋ opened */
  menu: Place | undefined;
  openMenu: (place: Place | undefined) => void;
  drop: DropMark | undefined;
  /** plays the scene in the game, also from the chosen step (H4.5b) */
  play: ScenePlay | undefined;
};
const SceneContext = createContext<SceneView | undefined>(undefined);
export const SceneProvider = SceneContext.Provider;
export const useScene = () => {
  const view = useContext(SceneContext);
  if (!view) throw new Error('A part of the scene page is used outside of it');
  return view;
};

let known: { project: string; files: SoundFiles } | undefined;
/** The project's sound files, read once per project when a menu asks for them for the first time */
export const useSoundFiles = (): SoundFiles => {
  const [{ projectPath }] = useGlobalState();
  const [files, setFiles] = useState<SoundFiles>(() => (known && known.project === projectPath ? known.files : {}));
  useEffect(() => {
    const read = window.api.getFilePathsFromFolder as typeof window.api.getFilePathsFromFolder | undefined;
    if (!projectPath || !read) return;
    // read again each time: a file may have been added; the ones known so far are there at once
    (Object.keys(CHANNELS) as StudioSoundChannel[]).forEach((channel) =>
      read(
        { folderPath: `${projectPath}/${CHANNELS[channel].folder}`, extensions: CHANNELS[channel].extensions, isFileNameOnly: true },
        ({ filePaths }) => {
          const names = [...new Set(filePaths.map((file) => file.replace(/\.[^.]+$/, '')))].sort();
          const before = known && known.project === projectPath ? known.files : {};
          known = { project: projectPath, files: { ...before, [channel]: names } };
          setFiles(known.files);
        },
        () => {}, // a project without that folder has no such sounds
      ),
    );
  }, [projectPath]);
  return files;
};
