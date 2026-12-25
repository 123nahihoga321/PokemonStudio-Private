import { useCallback, useRef } from 'react';
import { useReactFlow, type Connection, type Edge, type FinalConnectionState, type OnConnectStart } from '@xyflow/react';

/**
 * `single`: the output this arrow leaves from holds one arrow, so dragging from that output picks the arrow up.
 * `bend`: pixels an arrow is bent down (or up), to tell two arrows between the same blocks apart
 */
export type ArrowData = { single?: boolean; label?: string; color?: string; dashed?: boolean; bend?: number };

/** Several arrows can end on one point: the selected one is drawn last, so its head is the one the mouse takes */
export const selectedOnTop = (edges: Edge[]) => (edges.some((edge) => edge.selected) ? [...edges].sort((a, b) => Number(!!a.selected) - Number(!!b.selected)) : edges);

/** Screen pixels the mouse has to travel before letting go on empty space takes an arrow off */
const DETACH_DISTANCE = 30;

type Options = {
  isValid: (connection: Connection) => boolean;
  onConnect: (connection: Connection) => void;
  /** The head of an arrow was dropped on another block */
  onMove: (edge: Edge, connection: Connection) => void;
};

const clientPosition = (event: MouseEvent | TouchEvent) => {
  const point = 'changedTouches' in event ? (event.changedTouches[0] ?? event.touches[0]) : event;
  return { x: point.clientX, y: point.clientY };
};

/**
 * Dragging arrows, the same in every graph: drop on a block (anywhere on it) to connect, drag the head of an arrow to
 * move it, let go on empty space to take it off. Spread the result on <ReactFlow>.
 */
export const useArrowDrag = ({ isValid, onConnect, onMove }: Options) => {
  const flow = useReactFlow();
  const start = useRef({ x: 0, y: 0 });
  const moving = useRef<Edge | undefined>(undefined);

  const finish = (event: MouseEvent | TouchEvent, { isValid: done, fromHandle: from }: FinalConnectionState, moved?: Edge) => {
    if (done || !from || !(event.target instanceof Element)) return; // done: dropped on a handle, already connected
    const nodeId = event.target.closest('.react-flow__node')?.getAttribute('data-id');
    if (nodeId) {
      if (nodeId === from.nodeId) return;
      const forward = from.type === 'source';
      const handles = flow.getInternalNode(nodeId)?.internals.handleBounds?.[forward ? 'target' : 'source'] ?? [];
      if (handles.length !== 1) return; // several outputs: which one is meant is not clear
      const handle = handles[0].id ?? null;
      const own = from.id ?? null;
      const connection: Connection = forward
        ? { source: from.nodeId, sourceHandle: own, target: nodeId, targetHandle: handle }
        : { source: nodeId, sourceHandle: handle, target: from.nodeId, targetHandle: own };
      if (!isValid(connection)) return;
      if (moved) onMove(moved, connection);
      else onConnect(connection);
      return;
    }
    // false: let go next to a handle that does not take the arrow. That is a miss, not a wish to remove it
    if (done === false || !event.target.closest('.react-flow__pane')) return;
    const end = clientPosition(event);
    if (Math.hypot(end.x - start.current.x, end.y - start.current.y) < DETACH_DISTANCE) return;
    const held =
      moved ??
      (from.type === 'source'
        ? flow.getEdges().find((edge) => (edge.data as ArrowData | undefined)?.single && edge.source === from.nodeId && (edge.sourceHandle ?? null) === (from.id ?? null))
        : undefined);
    if (held) flow.deleteElements({ edges: [{ id: held.id }] });
  };

  const onConnectStart: OnConnectStart = useCallback((event) => {
    start.current = clientPosition(event as MouseEvent | TouchEvent);
  }, []);

  return {
    onConnect,
    onConnectStart,
    onConnectEnd: (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (!moving.current) finish(event, state); // moving an arrow ends in onReconnectEnd
    },
    onReconnect: onMove,
    onReconnectStart: (_: unknown, edge: Edge) => {
      moving.current = edge;
    },
    onReconnectEnd: (event: MouseEvent | TouchEvent, edge: Edge, _type: unknown, state: FinalConnectionState) => {
      moving.current = undefined;
      finish(event, state, edge);
    },
    reconnectRadius: 12,
  };
};
