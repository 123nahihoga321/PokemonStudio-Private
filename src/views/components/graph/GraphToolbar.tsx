import React from 'react';
import { Panel } from '@xyflow/react';
import styled from 'styled-components';
import type { GraphHistory } from '@hooks/useGraphHistory';
import type { GraphMenuItem } from './GraphMenu';

const Bar = styled.div`
  display: flex;
  gap: 4px;

  && button {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 6px;
    background: ${({ theme }) => theme.colors.dark16};
    color: ${({ theme }) => theme.colors.text100};
    font-size: 18px;
    line-height: 1;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: ${({ theme }) => theme.colors.dark22};
    }

    &:disabled {
      color: ${({ theme }) => theme.colors.text600};
      cursor: default;
    }
  }
`;

/** Undo and redo buttons on the canvas */
export const GraphToolbar = ({ undo, redo, canUndo, canRedo }: GraphHistory) => (
  <Panel position="top-left">
    <Bar>
      <button type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={undo}>
        ↶
      </button>
      <button type="button" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onClick={redo}>
        ↷
      </button>
    </Bar>
  </Panel>
);

export const historyMenuItems = ({ undo, redo, canUndo, canRedo }: GraphHistory): GraphMenuItem[] => [
  { label: 'Undo', keys: 'Ctrl+Z', disabled: !canUndo, run: undo },
  { label: 'Redo', keys: 'Ctrl+Y', disabled: !canRedo, run: redo },
];
