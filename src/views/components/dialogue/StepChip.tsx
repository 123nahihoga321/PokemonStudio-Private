import React, { memo } from 'react';
import { PAGE, type SceneActions } from '@hooks/useSceneEditing';

type Props = {
  /** ids of its blocks, joined */
  ids: string;
  icon: string;
  text: string;
  problem: string;
  picked: boolean;
  drop: '' | 'before' | 'after' | 'onto';
  act: SceneActions;
};

/** A step that says nothing: its icon and the shortest words for it */
export const StepChip = memo(({ ids, icon, text, problem, picked, drop, act }: Props) => {
  const all = ids.split(',');
  return (
    <button
      type="button"
      tabIndex={-1}
      draggable
      data-step={all[0]}
      data-ids={ids}
      aria-pressed={picked}
      className={`chip${problem ? ' wrong' : ''}${picked ? ' picked' : ''}${drop ? ` drop-${drop}` : ''}`}
      title={problem ? `${text}\n⚠ ${problem}` : text}
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
      onClick={(e) => {
        if (e.shiftKey) return act.extend(all[all.length - 1]);
        act.choose({ ids: all, anchor: all[0], open: true });
        return act.focus(PAGE);
      }}
    >
      <span className="icon">{icon}</span> {text}
    </button>
  );
});
StepChip.displayName = 'StepChip';
