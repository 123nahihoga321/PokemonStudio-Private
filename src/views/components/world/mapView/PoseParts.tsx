import React from 'react';
import styled from 'styled-components';
import type { StudioActivityPose } from '@modelEntities/activity';
import { Sprite } from './Sprite';

// A part of a picture with 4 × 4 of them, picked by looking at it: for poses in scenes (H5.2) and for what people do where they are (H3.1).

export const POSE_MOTIONS = { still: 'stays still', loop: 'moves again and again', once: 'moves once, then stays' } as const;
export type PoseMotion = keyof typeof POSE_MOTIONS;
export type PoseValue = Omit<StudioActivityPose, 'motion'> & { motion: PoseMotion };
const ROWS = [2, 4, 6, 8] as const;

const Parts = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 48px);
  gap: 2px;
  margin: 6px 0;
  & button {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    width: 48px;
    height: 48px;
    padding: 2px;
    opacity: 0.6;
  }
  & button[aria-pressed='true'] {
    opacity: 1;
    border-color: var(--primary);
  }
`;

type Props<T extends PoseValue> = {
  value: T;
  set: (change: Partial<Pick<PoseValue, 'direction' | 'column'>> & { motion?: T['motion'] }) => void;
  motions?: readonly T['motion'][];
  /** how long the row takes, when it moves */
  time: React.ReactNode;
  children?: React.ReactNode;
};
export const PoseParts = <T extends PoseValue>({ value, set, motions = ['still', 'loop', 'once'], time, children }: Props<T>) => {
  const { picture, direction, column, motion } = value;
  return (
    <>
      {picture && (
        <Parts role="group" aria-label="Parts of the picture" className="poses">
          {ROWS.map((row) =>
            [1, 2, 3, 4].map((part) => {
              const shown = (direction === 0 || direction === row) && (motion !== 'still' || part === column);
              return (
                <button key={`${row}${part}`} type="button" aria-label={`Row ${row / 2}, part ${part}`} aria-pressed={shown} onClick={() => set({ column: part, ...(direction !== 0 && { direction: row }) })}>
                  <Sprite name={picture} direction={row} column={part - 1} fit={40} />
                </button>
              );
            }),
          )}
        </Parts>
      )}
      <div className="form" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select aria-label="Which row" value={direction ? 'one' : 'side'} onChange={(e) => set({ direction: e.target.value === 'one' ? 2 : 0 })}>
          <option value="side">the row of the side they look to</option>
          <option value="one">always the same row: click it above</option>
        </select>
        <select aria-label="How it moves" value={motion} onChange={(e) => set({ motion: e.target.value as T['motion'] })}>
          {motions.map((key) => (
            <option key={key} value={key}>
              {POSE_MOTIONS[key]}
            </option>
          ))}
        </select>
        {motion !== 'still' && (
          <>
            <span className="muted">the row in</span> {time}
          </>
        )}
        {children}
      </div>
    </>
  );
};
