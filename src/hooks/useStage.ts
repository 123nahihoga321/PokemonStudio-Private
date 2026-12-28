import { useLocation, useNavigate } from 'react-router-dom';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { OpenRequest } from './useProjectUsage';

// The stage (Habitat H5.3): the map view opened on a scene. Which scene is part of the address, like what a page is asked to open.

/** A scene of World › Scenes (who: who plays it, when that is known), or the one written in a line */
export type StageTarget = { scene: string; who?: string } | { speaker: string; line: number };
export type StageRequest = {
  target: StageTarget;
  /** the step to begin with */
  step?: string;
  /** where it was opened: ✕ goes back there. The map view itself: only its map */
  back: { path?: string; open?: OpenRequest; map: string };
};

export const useStage = () => {
  const { state, pathname, search } = useLocation() as { state: { stage?: StageRequest } | null; pathname: string; search: string };
  const [{ selectedDataIdentifier }, setState] = useGlobalState();
  const navigate = useNavigate();
  const stage = pathname === '/world/view' ? state?.stage : undefined;
  return {
    stage,
    /** @param from how the page it is opened from finds the place again */
    open: (target: StageTarget, step?: string, from?: OpenRequest) =>
      navigate('/world/view', { state: { stage: { target, step, back: { ...(pathname !== '/world/view' && { path: `${pathname}${search}`, open: from }), map: selectedDataIdentifier.map as string } } satisfies StageRequest } }),
    /** @param step the step chosen last: the page of the scene shows it */
    close: (step?: string) => {
      if (!stage) return;
      const { path, open, map } = stage.back;
      setState((now) => (now.selectedDataIdentifier.map === map ? now : { ...now, selectedDataIdentifier: { ...now.selectedDataIdentifier, map: map as typeof now.selectedDataIdentifier.map } }));
      navigate(path ?? '/world/view', { replace: true, state: path && open ? { open: { ...open, ...(step && 'scene' in stage.target && { block: step }) } } : null });
    },
  };
};
export const stageKey = (target: StageTarget) => ('scene' in target ? `scene:${target.scene}` : `line:${target.speaker}.${target.line}`);
