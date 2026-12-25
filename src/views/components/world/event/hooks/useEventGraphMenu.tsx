import { useGraphMenu, type GraphMenuItem } from '@components/graph/GraphMenu';
import { historyMenuItems } from '@components/graph/GraphToolbar';
import type { GraphHistory } from '@hooks/useGraphHistory';
import type { StudioEventCommandType } from '@modelEntities/event/command';
import { getEventClipboard } from '@utils/events/EventClipboard';
import { useReactFlow, type Edge, type Node } from '@xyflow/react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { CommandDialogsRef } from '../commands/editors/CommandEditorOverlay';
import { useEventActions } from '../common/EventContext';

type Options = {
  dialogsRef?: CommandDialogsRef;
  history: GraphHistory;
  onCopy: () => void;
  onPaste: (at?: { x: number; y: number }) => void;
};

/** Right-click menu of the event graph: blocks, arrows and the empty canvas */
export const useEventGraphMenu = ({ dialogsRef, history, onCopy, onPaste }: Options) => {
  const flow = useReactFlow();
  const { openMenu, menu } = useGraphMenu();
  const { setCurrentEditedNode } = useEventActions();

  const blockItems = (nodes: Node[]): GraphMenuItem[] => {
    const ids = new Set(nodes.map(({ id }) => id));
    const arrows = flow.getEdges().filter((edge) => ids.has(edge.source) || ids.has(edge.target));
    const [first] = nodes;
    const many = nodes.length > 1;
    return [
      ...(many
        ? []
        : [
            {
              label: 'Edit',
              keys: 'Double-click',
              run: () => {
                setCurrentEditedNode(first.id);
                dialogsRef?.current?.openDialog(first.type as StudioEventCommandType);
              },
            },
          ]),
      { label: many ? `Copy ${nodes.length} blocks` : 'Copy', keys: 'Ctrl+C', run: onCopy },
      { label: 'Remove its arrows', disabled: !arrows.length, run: () => void flow.deleteElements({ edges: arrows.map(({ id }) => ({ id })) }) },
      { label: many ? `Delete ${nodes.length} blocks` : 'Delete', keys: 'Del', danger: true, run: () => void flow.deleteElements({ nodes: nodes.map(({ id }) => ({ id })) }) },
    ];
  };
  const selectOnly = (kind: 'node' | 'edge', id: string) => {
    const pick = <T extends Node | Edge>(items: T[], selected: boolean) =>
      items.map((item) => (!!item.selected === (selected && item.id === id) ? item : { ...item, selected: selected && item.id === id }));
    flow.setNodes((nodes) => pick(nodes, kind === 'node'));
    flow.setEdges((edges) => pick(edges, kind === 'edge'));
  };

  return {
    menu,
    onNodeContextMenu: (event: ReactMouseEvent, node: Node) => {
      const selected = flow.getNodes().filter((other) => other.selected && !other.hidden);
      const inSelection = selected.some(({ id }) => id === node.id);
      if (!inSelection) selectOnly('node', node.id);
      openMenu(event, blockItems(inSelection ? selected : [node]));
    },
    onSelectionContextMenu: (event: ReactMouseEvent, nodes: Node[]) => openMenu(event, blockItems(nodes)),
    onEdgeContextMenu: (event: ReactMouseEvent, edge: Edge) => {
      selectOnly('edge', edge.id);
      openMenu(event, [{ label: 'Delete arrow', keys: 'Del', danger: true, run: () => void flow.deleteElements({ edges: [{ id: edge.id }] }) }]);
    },
    onPaneContextMenu: (event: MouseEvent | ReactMouseEvent) => {
      const at = { x: event.clientX, y: event.clientY };
      openMenu(event, [
        { label: 'Paste here', keys: 'Ctrl+V', disabled: !getEventClipboard()?.entries.length, run: () => onPaste(at) },
        ...historyMenuItems(history),
        { label: 'Show everything', run: () => void flow.fitView() },
      ]);
    },
  };
};
