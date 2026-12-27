// The global state handed out the way Studio does it (react-tracked): a page draws again after its own state has, in a second step.
// With the simple store of world_stub.tsx mistakes in that order would not show.
import { useState } from 'react';
import { createContainer } from 'react-tracked';

type AnyState = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let state: AnyState = {};
let apply: ((next: AnyState) => void) | undefined;
export const setTestState = (next: AnyState) => {
  state = next;
  apply?.(next);
};
export const getTestState = () => state;
const useMyState = () => {
  const [now, set] = useState<AnyState>(() => state);
  apply = set;
  state = now;
  return [now, set] as const;
};
export const { Provider: TestProvider, useTracked: useGlobalState } = createContainer(useMyState);
