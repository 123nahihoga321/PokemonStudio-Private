import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { conversationLabels } from '@utils/dialogue/blockTree';
import { directedEntries, findEntries, namedEntries, STEP_MENU, type MenuEntry } from '@utils/dialogue/stepLabels';
import { useScene, useSoundFiles } from './sceneContext';

export type StepMenuKeys = { /** true: the menu used this key */ key: (key: string) => boolean };
type Props = {
  /** what was typed behind "/"; without it the menu has a field of its own */
  query?: string;
  onPick: (entry: MenuEntry) => void;
  onClose: () => void;
  keys?: React.Ref<StepMenuKeys>;
  /** only what can happen at the same time as something else (H5.4) */
  parts?: boolean;
};
/** What asks, takes the player somewhere, or decides what comes next is a step of its own */
const isPart = ({ id, group, special }: MenuEntry) => (group !== 'Change the world' || id === 'effects') && group !== 'Order' && special !== 'answer' && !/^(elsewhere|wait|choose_pokemon)/.test(id);

/** Everything a scene can do: opened by "/" on an empty line and by ＋ */
export const StepMenu = ({ query, onPick, onClose, keys, parts }: Props) => {
  const { scene, names } = useScene();
  const sounds = useSoundFiles();
  const [own, setOwn] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const typed = query ?? own;
  const headings = useMemo(() => conversationLabels(scene.shown), [scene.shown]);
  const searching = !!typed.trim();
  const named = useMemo(() => (searching ? namedEntries(names, sounds, headings) : []), [names, sounds, headings, searching]);
  const found = useMemo(() => {
    const all = searching ? [...STEP_MENU, ...directedEntries(typed, names), ...named] : STEP_MENU;
    const fits = parts ? all.filter(isPart) : all;
    return searching ? findEntries(typed, fits) : fits;
  }, [typed, names, named, searching, parts]);
  const current = Math.min(at, Math.max(0, found.length - 1));
  useEffect(() => setAt(0), [typed]);
  useEffect(() => void box.current?.scrollIntoView?.({ block: 'nearest' }), []);
  useEffect(() => void box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' }), [current]);
  // a click elsewhere closes it
  useEffect(() => {
    const outside = (event: Event) => !(event.target instanceof Node && box.current?.contains(event.target)) && query === undefined && onClose();
    window.addEventListener('mousedown', outside, true);
    return () => window.removeEventListener('mousedown', outside, true);
  }, [onClose, query]);

  const key = (pressed: string) => {
    if (pressed === 'ArrowDown' || pressed === 'ArrowUp') setAt((current + (pressed === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length));
    else if (pressed === 'Enter' || pressed === 'Tab') {
      if (found[current]) onPick(found[current]);
    } else if (pressed === 'Escape') onClose();
    else return false;
    return true;
  };
  useImperativeHandle(keys, () => ({ key }));

  return (
    <div ref={box} className="step-menu" role="listbox" aria-label="Steps" onMouseDown={(e) => !(e.target instanceof HTMLInputElement) && e.preventDefault()}>
      {query === undefined && (
        <input
          autoFocus
          aria-label="Find a step"
          placeholder="Find: walk, dark, knock…"
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (key(e.key)) e.preventDefault();
          }}
        />
      )}
      <div className="found">
        {found.map((entry, i) => (
          <React.Fragment key={entry.id}>
            {!searching && entry.group !== found[i - 1]?.group && <div className="group">{entry.group}</div>}
            <div role="option" aria-selected={i === current} className={i === current ? 'entry current' : 'entry'} onMouseMove={() => i !== current && setAt(i)} onClick={() => onPick(entry)}>
              <span className="icon">{entry.icon}</span> {entry.name}
            </div>
          </React.Fragment>
        ))}
        {!found.length && <div className="muted">Nothing is called that. Esc closes this.</div>}
      </div>
    </div>
  );
};
