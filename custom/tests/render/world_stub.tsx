// Minimal global state for the World state render test: a real store, so edits go through setState like in Studio
import { useSyncExternalStore } from 'react';

type AnyState = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let state: AnyState = {};
const listeners = new Set<() => void>();
export const setTestState = (next: AnyState) => {
  state = next;
  listeners.forEach((listener) => listener());
};
export const getTestState = () => state;
const setState = (update: AnyState | ((current: AnyState) => AnyState)) => setTestState(typeof update === 'function' ? update(state) : update);
export const useGlobalState = () => {
  const current = useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    () => state,
  );
  return [current, setState] as const;
};
/** Studio's state sits in a provider (see tracked_stub.tsx); this one needs none */
export const TestProvider = ({ children }: { children: React.ReactNode }) => children;
