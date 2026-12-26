import { useEffect } from 'react';
import type { GraphHistory } from '@hooks/useGraphHistory';

/** ReactFlow only knows Backspace by default */
export const DELETE_KEYS = ['Delete', 'Backspace'];

/** Is this a field one types in? (it keeps its own keys) */
export const isTextField = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA') return true;
  return target.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range', 'color'].includes((target as HTMLInputElement).type);
};

/** A node editor or a dialog is open over the page */
export const isDialogOpen = () => !!document.querySelector('#dialogs')?.textContent;

/**
 * May the graph delete something now? Not under an open dialog, and not while the focus is on a control of a side panel:
 * the Delete key is meant for that control then.
 */
export const canDeleteInGraph = () => {
  if (isDialogOpen()) return false;
  const focused = document.activeElement;
  return !focused || focused === document.body || !!focused.closest('.react-flow');
};

/** Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z (a text field keeps its own undo); pressing the mouse on the canvas gives it the keyboard */
export const useGraphKeys = ({ undo, redo }: Pick<GraphHistory, 'undo' | 'redo'>) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(event.target) || isDialogOpen()) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    };
    // the canvas swallows the mouse press, so the browser would leave the focus on the side panel control used last
    const onMouseDown = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.react-flow')) return;
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused !== document.body && !focused.closest('.react-flow')) focused.blur();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown, true);
    };
  }, [undo, redo]);
};
