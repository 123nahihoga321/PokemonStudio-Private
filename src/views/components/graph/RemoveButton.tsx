import React from 'react';
import { useReactFlow } from '@xyflow/react';
import styled from 'styled-components';

const Round = styled.button`
  && {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 2px solid ${({ theme }) => theme.colors.dark8};
    border-radius: 100%;
    background: ${({ theme }) => theme.colors.dangerBase};
    color: ${({ theme }) => theme.colors.text100};
    font-size: 11px;
    line-height: 1;
    cursor: pointer;
    pointer-events: all;
  }

  &&:hover {
    background: ${({ theme }) => theme.colors.dangerBase};
    color: ${({ theme }) => theme.colors.text100};
    filter: brightness(1.2);
  }

  &&.corner {
    position: absolute;
    top: -11px;
    right: -11px;
    z-index: 2;
  }
`;

type Props = { title: string; onClick: () => void; className?: string };

export const RemoveButton = ({ title, onClick, className }: Props) => (
  <Round
    type="button"
    className={`nodrag nopan ${className ?? ''}`}
    title={title}
    aria-label={title}
    onClick={(event) => {
      event.stopPropagation();
      onClick();
    }}
    onDoubleClick={(event) => event.stopPropagation()}
  >
    ✕
  </Round>
);

/** ✕ on the corner of a selected block. The page's onBeforeDelete and onDelete decide, as with the Delete key */
export const NodeRemoveButton = ({ nodeId, title }: { nodeId: string; title: string }) => {
  const flow = useReactFlow();
  return <RemoveButton className="corner" title={title} onClick={() => flow.deleteElements({ nodes: [{ id: nodeId }] })} />;
};
