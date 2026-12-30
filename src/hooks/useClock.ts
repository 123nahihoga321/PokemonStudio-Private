import { useGlobalState } from '@src/GlobalStateProvider';
import { NEW_CLOCK, type StudioClock } from '@modelEntities/clock';

/** The game's clock and its changes (Habitat H3.2a) */
export const useClock = () => {
  const [state, setState] = useGlobalState();
  const clock: StudioClock = state.worldStateIds?.clock ?? NEW_CLOCK;
  const change = (patch: Partial<StudioClock>) =>
    setState((current) => ({ ...current, worldStateIds: { ...current.worldStateIds, clock: { ...(current.worldStateIds.clock ?? NEW_CLOCK), ...patch } }, savingWorldStateIds: true }));
  return { clock, change };
};
