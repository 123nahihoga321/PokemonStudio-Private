import { useEffect, useRef, useState } from 'react';
import type { SceneActions } from '@hooks/useSceneEditing';

/** Words are stored when one pauses this long, or leaves the field: never on every key */
export const PAUSE_MS = 500;

/**
 * A field of the scene page: what is typed stays here until it is stored, so a letter draws only its own field again.
 * `over` is what it was typed over: as soon as the scene has something else (it was stored, or undone) that is shown. The field never
 * goes back to the old words in between, which would throw the cursor to the end of the line.
 */
export const useWords = (field: string, value: string, write: (words: string) => void, act: SceneActions) => {
  const [typed, setTyped] = useState<{ words: string; over: string } | null>(null);
  const words = typed && typed.over === value ? typed.words : value;
  const latest = useRef({ words, value, write });
  latest.current = { words, value, write };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = () => {
    clearTimeout(timer.current);
    return act.pending.delete(field);
  };
  const store = () => {
    const now = latest.current;
    if (stop() && now.words !== now.value) now.write(now.words);
  };
  /** @param later false: this is not for the scene (the menu's "/…") */
  const type = (next: string, later = true) => {
    stop();
    latest.current = { ...latest.current, words: next };
    setTyped({ words: next, over: latest.current.value });
    if (!later) return;
    timer.current = setTimeout(store, PAUSE_MS);
    act.pending.set(field, store);
  };
  /** What is in the field, for an edit that stores it itself */
  const take = () => {
    stop();
    return latest.current.words;
  };
  /** Back to what the scene has */
  const forget = () => {
    stop();
    setTyped(null);
  };
  // the scene has moved on: what was typed over the old words is history, also when an undo brings those back
  useEffect(() => setTyped((now) => (now && now.over !== value ? null : now)), [value]);
  // the field goes away with words that are not stored yet
  useEffect(() => store, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { words, type, take, forget };
};
