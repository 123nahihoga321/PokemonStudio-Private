import React from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, MarkerType, useConnection, useReactFlow, type EdgeProps } from '@xyflow/react';
import styled from 'styled-components';
import { RemoveButton } from './RemoveButton';
import type { ArrowData } from './useArrowDrag';

const Arrow = styled.g<{ $selected: boolean; $color: string }>`
  // three times: stronger than ReactFlow's own colour for a selected arrow
  &&& .react-flow__edge-path {
    stroke: ${({ theme, $selected, $color }) => ($selected ? theme.colors.primaryBase : $color)};
    stroke-width: ${({ $selected }) => ($selected ? 3 : 1.5)};
  }

  &&&:hover .react-flow__edge-path {
    stroke: ${({ theme, $selected }) => ($selected ? theme.colors.primaryHover : theme.colors.text400)};
    stroke-width: ${({ $selected }) => ($selected ? 3 : 2.5)};
  }
`;

const Label = styled.div`
  position: absolute;
  display: flex;
  align-items: center;
  gap: 6px;

  // a label may slide under a block, the delete button may not
  &.over {
    z-index: 1;
  }

  .text {
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 12px;
    white-space: nowrap;
    background: ${({ theme }) => theme.colors.dark12};
    color: ${({ theme }) => theme.colors.text100};
    pointer-events: none;
  }
`;

/** A left-to-right arrow that swings out by `bend`; returns its middle too */
const bentPath = (x1: number, y1: number, x2: number, y2: number, bend: number): [string, number, number] => {
  const reach = Math.max(30, Math.abs(x2 - x1) / 2);
  return [`M${x1},${y1} C${x1 + reach},${y1 + bend} ${x2 - reach},${y2 + bend} ${x2},${y2}`, (x1 + x2) / 2, (y1 + y2) / 2 + bend * 0.75];
};

/** The arrow of every graph: easy to hit, clearly marked when selected, with its own delete button */
export const GraphEdge = ({
  id,
  selected,
  source,
  sourceHandleId,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
  deletable,
}: EdgeProps) => {
  const { single, label, color = '#5b5e68', dashed, bend } = (data ?? {}) as ArrowData;
  const flow = useReactFlow();
  // an arrow picked up from its output follows the mouse: the old one is not drawn meanwhile
  const held = useConnection(
    ({ inProgress, fromHandle }) => !!single && inProgress && fromHandle?.type === 'source' && fromHandle.nodeId === source && (fromHandle.id ?? null) === (sourceHandleId ?? null),
  );
  if (held) return null;
  const [path, labelX, labelY] = bend ? bentPath(sourceX, sourceY, targetX, targetY, bend) : getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const removable = selected && deletable !== false;
  return (
    <>
      <Arrow $selected={!!selected} $color={color}>
        <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={24} style={dashed ? { strokeDasharray: '5 4' } : undefined} />
      </Arrow>
      {(label || removable) && (
        <EdgeLabelRenderer>
          <Label className={removable ? 'over' : undefined} style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}>
            {label && <span className="text">{label}</span>}
            {removable && <RemoveButton title="Delete this arrow (Del)" onClick={() => flow.deleteElements({ edges: [{ id }] })} />}
          </Label>
        </EdgeLabelRenderer>
      )}
    </>
  );
};

/** An arrow head that takes the colour of its arrow and keeps its size when the arrow gets thicker */
export const arrowHead = (color: string, selected: boolean) => ({
  type: MarkerType.ArrowClosed,
  color: selected ? GRAPH_CONNECTION_LINE.stroke : color,
  markerUnits: 'userSpaceOnUse',
  width: 22,
  height: 22,
});

export const GRAPH_EDGE_TYPES = { default: GraphEdge };
export const GRAPH_CONNECTION_LINE = { stroke: 'rgba(101, 98, 248, 1)', strokeWidth: 2 };
