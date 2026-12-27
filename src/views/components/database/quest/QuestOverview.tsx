import React, { useEffect, useMemo, useState } from 'react';
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type Connection, type Edge, type EdgeChange, type Node, type NodeProps } from '@xyflow/react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { arrowHead, GRAPH_CONNECTION_LINE, GRAPH_EDGE_TYPES } from '@components/graph/GraphEdge';
import { canDeleteInGraph, DELETE_KEYS, useGraphKeys } from '@components/graph/graphKeys';
import { useGraphMenu } from '@components/graph/GraphMenu';
import { GraphToolbar, historyMenuItems } from '@components/graph/GraphToolbar';
import { selectedOnTop, useArrowDrag } from '@components/graph/useArrowDrag';
import { useGraphHistory } from '@hooks/useGraphHistory';
import { useProjectQuests } from '@hooks/useProjectData';
import { useQuestProblemContext } from '@hooks/useQuestDesign';
import type { StudioQuest } from '@modelEntities/quest';
import { questProblems } from '@utils/quests/questProblems';
import { getEntityNameText } from '@utils/ReadingProjectText';

/** Main, side, character, faction */
const CATEGORY_COLORS: Record<string, string> = { main: '#5b4bb5', side: '#3a3a48', character: '#2f6b5a', faction: '#7a4a2a' };

const Page = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  color: ${({ theme }) => theme.colors.text400};

  .hint {
    padding: 12px 16px;
  }

  .graph {
    flex: 1;
    min-height: 0;
  }
`;

const Box = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  box-sizing: border-box;
  width: 180px;
  height: 48px;
  padding: 0 10px;
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.text100};
  font-size: 14px;

  &[data-selected='true'] {
    outline: 3px solid ${({ theme }) => theme.colors.primaryBase};
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .problems {
    flex: none;
    color: ${({ theme }) => theme.colors.warningBase};
    font-size: 11px;
  }
`;

type QuestBox = Node<{ name: string; color: string; problems: number }, 'quest'>;

const QuestBoxView = ({ data, selected }: NodeProps<QuestBox>) => (
  <Box style={{ background: data.color }} data-selected={selected} title={data.name}>
    <Handle type="target" position={Position.Top} />
    <span className="name">{data.name}</span>
    {data.problems > 0 && <span className="problems">⚠ {data.problems}</span>}
    <Handle type="source" position={Position.Bottom} />
  </Box>
);
const NODE_TYPES = { quest: QuestBoxView };
const arrowId = (required: string, quest: string) => `${required}>${quest}`;

/** Which quest needs which. An arrow from A to B: B becomes available once A is finished */
const Graph = () => {
  const { projectDataValues: quests, setProjectDataValues, setSelectedDataIdentifier, state } = useProjectQuests();
  const navigate = useNavigate();
  const flow = useReactFlow();
  const context = useQuestProblemContext();
  // what would not work in each quest, counted once per change of the project
  const warnings = useMemo(
    () => Object.fromEntries(Object.values(context.quests).map((quest) => [quest.dbSymbol, questProblems(quest, context).filter((p) => p.level === 'warning').length])),
    [context],
  );
  const byId: Record<string, StudioQuest | undefined> = quests;
  const built = useMemo<QuestBox[]>(
    () =>
      Object.values(quests)
        .sort((a, b) => a.id - b.id)
        .map((quest, i) => ({
          id: quest.dbSymbol,
          type: 'quest',
          position: quest.graph ?? { x: 20 + (i % 4) * 230, y: 20 + Math.floor(i / 4) * 100 },
          deletable: false, // quests are deleted on their own page
          data: {
            name: getEntityNameText(quest, state),
            color: CATEGORY_COLORS[quest.verdia?.category ?? (quest.isPrimary ? 'main' : 'side')],
            problems: warnings[quest.dbSymbol] ?? 0,
          },
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quests, warnings, state.projectText],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<QuestBox>(built);
  useEffect(
    () =>
      setNodes((current) => {
        const before = new Map(current.map((node) => [node.id, node]));
        return built.map((node) => ({ ...node, measured: before.get(node.id)?.measured, selected: before.get(node.id)?.selected }));
      }),
    [built, setNodes],
  );

  const [picked, setPicked] = useState<string[]>([]);
  const edges = useMemo<Edge[]>(
    () =>
      Object.values(quests).flatMap((quest) =>
        (quest.requires ?? [])
          .filter((required) => byId[required])
          .map((required) => ({
            id: arrowId(required, quest.dbSymbol),
            source: required,
            target: quest.dbSymbol,
            selected: picked.includes(arrowId(required, quest.dbSymbol)),
            reconnectable: 'target' as const,
            markerEnd: arrowHead('#8b8d98', picked.includes(arrowId(required, quest.dbSymbol))),
            data: { color: '#8b8d98' },
          })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quests, picked],
  );
  const onEdgesChange = (changes: EdgeChange[]) => {
    const selects = changes.filter((change) => change.type === 'select');
    if (!selects.length) return;
    setPicked((ids) => [...ids.filter((id) => !selects.some((change) => change.id === id)), ...selects.filter((change) => change.selected).map(({ id }) => id)]);
  };

  const history = useGraphHistory({ collection: 'quests', entities: byId as Record<string, StudioQuest>, scope: 'quests' });
  useGraphKeys(history);
  const { openMenu, menu } = useGraphMenu();

  /** One call per quest: setProjectDataValues marks only the first quest it gets for saving */
  const setRequires = (changes: Record<string, string[]>) =>
    Object.entries(changes).forEach(([id, requires]) => {
      const quest = byId[id];
      if (quest) setProjectDataValues({ [id]: { ...quest, requires: Array.from(new Set(requires)) as StudioQuest['requires'] } });
    });
  const requiresOf = (id: string): string[] => byId[id]?.requires ?? [];
  const dependsOn = (from: string, target: string, seen = new Set<string>()): boolean => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return requiresOf(from).some((required) => dependsOn(required, target, seen));
  };
  const isValid = ({ source, target }: Connection | Edge) => !dependsOn(source, target); // no loops
  const arrowDrag = useArrowDrag({
    isValid,
    onConnect: ({ source, target }) => setRequires({ [target]: [...requiresOf(target), source] }),
    onMove: (edge, { source, target }) => {
      if (edge.target === target) return;
      setRequires({ [edge.target]: requiresOf(edge.target).filter((id) => id !== source), [target]: [...requiresOf(target), source] });
    },
  });
  const saveMoves = (dragged: Node[]) =>
    dragged.forEach(({ id, position }) => {
      const quest = byId[id];
      const graph = { x: Math.round(position.x), y: Math.round(position.y) };
      const before = built.find((node) => node.id === id)?.position;
      if (quest && (before?.x !== graph.x || before?.y !== graph.y)) setProjectDataValues({ [id]: { ...quest, graph } });
    });
  const open = (id: string) => {
    setSelectedDataIdentifier({ quest: id as StudioQuest['dbSymbol'] });
    navigate('/world/quests');
  };

  return (
    <Page>
      <div className="hint">
        Drag from the bottom of a quest to another quest: that one then needs it to be finished first. Drag the head of an arrow to move it, select it and press
        Delete to remove it. Double-click a quest to open it.
      </div>
      <div className="graph">
        <ReactFlow
          nodes={nodes}
          edges={selectedOnTop(edges)}
          nodeTypes={NODE_TYPES}
          edgeTypes={GRAPH_EDGE_TYPES}
          connectionLineStyle={GRAPH_CONNECTION_LINE}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          {...arrowDrag}
          isValidConnection={isValid}
          deleteKeyCode={DELETE_KEYS}
          onBeforeDelete={async () => canDeleteInGraph()}
          onDelete={({ edges: arrows }) => {
            const changes: Record<string, string[]> = {};
            arrows.forEach(({ source, target }) => (changes[target] = (changes[target] ?? requiresOf(target)).filter((id) => id !== source)));
            setRequires(changes);
            setPicked([]);
          }}
          onNodeDragStop={(_, __, dragged) => saveMoves(dragged)}
          onSelectionDragStop={(_, dragged) => saveMoves(dragged)}
          onNodeDoubleClick={(_, node) => open(node.id)}
          onNodeContextMenu={(event, node) => {
            const arrows = edges.filter((edge) => edge.source === node.id || edge.target === node.id);
            openMenu(event, [
              { label: 'Open quest', keys: 'Double-click', run: () => open(node.id) },
              { label: 'Remove its arrows', danger: true, disabled: !arrows.length, run: () => void flow.deleteElements({ edges: arrows.map(({ id }) => ({ id })) }) },
            ]);
          }}
          onEdgeContextMenu={(event, edge) => {
            setPicked([edge.id]);
            openMenu(event, [{ label: 'Delete arrow', keys: 'Del', danger: true, run: () => void flow.deleteElements({ edges: [{ id: edge.id }] }) }]);
          }}
          onPaneContextMenu={(event) => openMenu(event, [...historyMenuItems(history), { label: 'Show everything', run: () => void flow.fitView() }])}
          zoomOnDoubleClick={false}
          fitView
          minZoom={0.1}
          maxZoom={1.2}
        >
          <GraphToolbar {...history} />
          {menu}
          <Controls position="bottom-right" showInteractive={false} />
          <Background gap={20} color="#33333d" />
        </ReactFlow>
      </div>
    </Page>
  );
};

/** World › Quests, "All quests": which quest needs which (a page of its own until H4.4) */
export const QuestOverview = () => (
  <ReactFlowProvider>
    <Graph />
  </ReactFlowProvider>
);
