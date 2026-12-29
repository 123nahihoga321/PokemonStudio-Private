import { useEffect, useMemo, useState } from 'react';
import type { StudioConversation } from '@modelEntities/conversation';
import type { ProjectData } from '@src/GlobalStateProvider';
import { startGroups, tryStarts, type StartReport } from '@utils/dialogue/everyStart';
import type { StoryMoment } from '@utils/dialogue/stageStart';
import type { Tile } from '@utils/map/mapEdits';
import type { ScenePerson } from '@utils/dialogue/scenePlay';

/** Quiet time after a change before it is tried again: nobody waits for it while they write */
const PAUSE = 300;
/** Milliseconds of trying at once; then the page has its turn */
const SLICE = 12;

/**
 * "Try every start" (Habitat H5.3c), done bit by bit while the stage stays usable, and again after every change
 * @param scene name of the scene; '': the one of a line
 */
export const useEveryStart = (open: boolean, conversation: StudioConversation, projectData: ProjectData, moment: StoryMoment, scene: string, talkers: ScenePerson[], self: string, along: string[], center: Tile | undefined) => {
  const [report, setReport] = useState<StartReport | undefined>();
  const groups = useMemo(() => (open ? startGroups(moment, scene, talkers, self, along, center) : []), [open, moment, scene, talkers, self, along, center]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return setReport(undefined);
    setBusy(true);
    const work = tryStarts(conversation, projectData, groups);
    let next = 0;
    const go = () => {
      const until = performance.now() + SLICE;
      let last: StartReport | undefined;
      do {
        const { value, done } = work.next();
        if (done) return setBusy(false);
        last = value ?? last;
      } while (performance.now() < until && !last?.finished);
      if (last?.finished) {
        setReport(last);
        return setBusy(false);
      }
      // the first time one sees it grow; later the old answer stays until there is a new one
      if (last) setReport((now) => (now?.finished ? now : last));
      next = window.setTimeout(go);
      return undefined;
    };
    next = window.setTimeout(go, PAUSE);
    return () => window.clearTimeout(next);
  }, [open, conversation, projectData, groups]);
  return { groups, report, busy };
};
export type EveryStart = ReturnType<typeof useEveryStart>;
