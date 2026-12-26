import React, { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Background, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type Connection, type Edge, type EdgeChange, type Node, type NodeProps } from '@xyflow/react';
import { arrowHead, GRAPH_CONNECTION_LINE, GRAPH_EDGE_TYPES } from '@components/graph/GraphEdge';
import { canDeleteInGraph, DELETE_KEYS, useGraphKeys } from '@components/graph/graphKeys';
import { useGraphMenu, type GraphMenuItem } from '@components/graph/GraphMenu';
import { GraphToolbar, historyMenuItems } from '@components/graph/GraphToolbar';
import { NodeRemoveButton } from '@components/graph/RemoveButton';
import { selectedOnTop, useArrowDrag, type ArrowData } from '@components/graph/useArrowDrag';
import { useCompanions, useGraphHistory } from '@hooks/useGraphHistory';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import type { QuestDesignApi } from '@hooks/useQuestDesign';
import type { QuestProblem } from '@utils/quests/questProblems';
import {
  addRule,
  ensureQuestDesign,
  FAIL_NODE,
  isOtherwise,
  moveArrow,
  questGraphEdges,
  questGraphLayout,
  removeFromGraph,
  stageObjectives,
  START_NODE,
  targetFromKey,
} from '@utils/quests/questDesign';

type QuestNodeData = { title: string; lines: string[]; color: string; problems: number; input: boolean; output: boolean | 'fixed'; open?: boolean };
type QuestNode = Node<QuestNodeData, 'quest'>;

const QuestNodeView = ({ id, data, selected, deletable }: NodeProps<QuestNode>) => (
  <div
    style={{
      width: 200,
      background: 'var(--card)',
      borderStyle: 'solid',
      borderWidth: '2px 2px 2px 5px',
      borderColor: `${selected || data.open ? 'var(--primary) var(--primary) var(--primary)' : 'var(--line) var(--line) var(--line)'} ${data.color}`,
      borderRadius: 8,
      padding: '6px 8px',
      cursor: 'pointer',
      boxShadow: selected ? '0 0 0 3px var(--primary-soft), 0 0 0 1px var(--primary)' : undefined,
    }}
  >
    {selected && deletable && <NodeRemoveButton nodeId={id} title="Delete this box (Del)" />}
    {data.input && <Handle type="target" position={Position.Left} />}
    <div style={{ color: 'var(--text)', fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      {data.title} {data.problems > 0 && <span className="warn">⚠ {data.problems}</span>}
    </div>
    {data.lines.map((line, i) => (
      <div key={i} className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {line}
      </div>
    ))}
    {data.output && <Handle type="source" position={Position.Right} isConnectable={data.output !== 'fixed'} />}
  </div>
);
const NODE_TYPES = { quest: QuestNodeView };
const COLORS = { start: 'rgba(101, 98, 248, 1)', stage: 'rgba(145, 145, 161, 1)', ending: 'rgba(53, 221, 131, 1)', fail: 'rgba(245, 61, 92, 1)' };
const short = (text: string, max = 34) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

type Props = {
  api: QuestDesignApi;
  data: WorldLogicData;
  problems: QuestProblem[];
  selected: string;
  onSelect: (node: string) => void;
  stageName: (key: string) => string;
  objectiveName: (index: number) => string;
};

/** The shape of the quest: stages, endings and what leads where. Drag from one box to another to connect them */
const Graph = ({ api, data, problems, selected, onSelect, stageName, objectiveName }: Props) => {
  const { quest } = api;
  const design = quest.verdia;
  const source = api.source;
  const built = useMemo<QuestNode[]>(() => {
    const layout = questGraphLayout(design);
    const count = (node: string) => problems.filter((p) => p.node === node && p.level === 'warning').length;
    const node = (id: string, color: string, title: string, lines: string[], input: boolean, output: QuestNodeData['output'], draggable = true): QuestNode => ({
      id,
      type: 'quest',
      position: layout[id],
      draggable,
      // a quest keeps at least one stage and one ending
      deletable: (id.startsWith('stage:') && design.stages.length > 1) || (id.startsWith('ending:') && design.endings.length > 1),
      data: { title, lines, color, problems: count(id), input, output },
    });
    return [
      node(START_NODE, COLORS.start, 'Start', [design.start === 'when_available' ? 'starts by itself' : 'started by an event', ...(design.giver ? [`given by ${design.giver}`] : [])], false, 'fixed', false),
      ...design.stages.map((stage) => {
        const objectives = stageObjectives(quest, stage.key);
        const lines = objectives.slice(0, 4).map(({ objective, index }) => `${objective.verdia?.optional ? '○' : '•'} ${objectiveName(index)}`);
        if (objectives.length > 4) lines.push(`… ${objectives.length - 4} more`);
        if (!objectives.length) lines.push('no objective: waits for an event');
        if (stage.timeLimit) lines.push(`⏱ ${stage.timeLimit.days} day(s)`);
        return node(`stage:${stage.key}`, COLORS.stage, stageName(stage.key), lines, true, true);
      }),
      ...design.endings.map((ending) =>
        node(`ending:${ending.key}`, COLORS.ending, `Finished: ${ending.key}`, ending.rewards.length ? [`${ending.rewards.length} reward(s) of its own`] : [], true, false),
      ),
      node(FAIL_NODE, COLORS.fail, 'Failed', [
        ...(design.failWhen ? [`any stage: ${short(describeCondition(design.failWhen, data))}`] : []),
        ...(design.timeLimit ? [`⏱ ${design.timeLimit.days} day(s) in all`] : []),
      ], true, false, false),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quest, problems, data]);
  const [nodes, setNodes, onNodesChange] = useNodesState<QuestNode>(built);
  const [picked, setPicked] = useState<string[]>([]);
  // clicking an arrow opens the card of its stage without selecting the box, so Delete removes the arrow only
  const arrowClicked = useRef(false);
  useEffect(() => {
    const byArrow = arrowClicked.current;
    arrowClicked.current = false;
    setNodes((nodes) => nodes.map((node) => ({ ...node, selected: !byArrow && node.id === selected, data: { ...node.data, open: node.id === selected } })));
  }, [selected, setNodes]);
  useEffect(
    () =>
      setNodes((nodes) => {
        const before = new Map(nodes.map((node) => [node.id, node]));
        return built.map((node) => {
          const old = before.get(node.id);
          // a box that is new here is the one just added or brought back
          return { ...node, measured: old?.measured, selected: old ? old.selected : node.id === selected, data: { ...node.data, open: node.id === selected } };
        });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [built, setNodes],
  );

  const edges = useMemo<Edge[]>(
    () =>
      questGraphEdges(design).map((edge, _, all) => {
        const twins = all.filter((other) => other.from === edge.from && other.to === edge.to);
        const bend = twins.length > 1 ? (twins.indexOf(edge) - (twins.length - 1) / 2) * 70 : 0;
        const stage = design.stages.find((s) => s.key === edge.stage);
        const rule = stage && edge.rule !== undefined ? stage.next[edge.rule] : undefined;
        const label =
          edge.kind === 'fail' ? 'if it fails' : rule?.when && !isOtherwise(rule) ? short(`if ${describeCondition(rule.when, data)}`) : rule && stage && stage.next.length > 1 ? 'otherwise' : undefined;
        const color = edge.kind === 'fail' ? COLORS.fail : '#6c707b';
        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          selected: picked.includes(edge.id),
          // a quest always starts somewhere, and a stage that can fail always leads somewhere: these are moved, not deleted
          deletable: edge.kind === 'rule' || (edge.kind === 'fail' && edge.to !== FAIL_NODE),
          reconnectable: 'target' as const,
          data: { label, color, dashed: edge.kind === 'fail', bend } satisfies ArrowData,
          markerEnd: arrowHead(color, picked.includes(edge.id)),
        };
      }),
    [design, data, picked],
  );
  const onEdgesChange = (changes: EdgeChange[]) => {
    const selects = changes.filter((change) => change.type === 'select');
    if (!selects.length) return;
    setPicked((ids) => [...ids.filter((id) => !selects.some((change) => change.id === id)), ...selects.filter((change) => change.selected).map(({ id }) => id)]);
  };

  const flow = useReactFlow();
  const history = useGraphHistory({
    collection: 'quests',
    entities: useMemo(() => ({ [source.dbSymbol]: source }), [source]),
    scope: source.dbSymbol,
    textFile: design.textFile,
    // the lines of its stages are in the speakers' files
    also: useCompanions(),
    // an older quest got its stages and keys at the first change; events may name those keys by now, so they stay
    normalize: ensureQuestDesign,
  });
  useGraphKeys(history);

  const isValid = ({ source: from, target: to }: Connection | Edge) =>
    from === START_NODE ? to.startsWith('stage:') : from.startsWith('stage:') && to !== START_NODE;
  const arrowDrag = useArrowDrag({
    isValid,
    onConnect: ({ source: from, target: to }) => {
      if (!from.startsWith('stage:')) return;
      api.change((draft) => {
        const stage = draft.verdia.stages.find((s) => `stage:${s.key}` === from);
        if (stage) addRule(stage, targetFromKey(to));
      });
      onSelect(from);
    },
    onMove: (edge, { target }) => {
      if (edge.target !== target) api.change((draft) => moveArrow(draft, edge.id, target));
    },
  });

  const saveMoves = (dragged: Node[]) => {
    const moved = dragged.flatMap(({ id, position }) => {
      const at = { x: Math.round(position.x), y: Math.round(position.y) };
      const before = built.find((n) => n.id === id)?.position;
      return before && before.x === at.x && before.y === at.y ? [] : [{ id, at }]; // a click, not a drag
    });
    if (!moved.length) return;
    api.change((draft) =>
      moved.forEach(({ id, at }) => {
        const [kind, key] = id.split(':');
        const target = kind === 'stage' ? draft.verdia.stages.find((s) => s.key === key) : draft.verdia.endings.find((e) => e.key === key);
        if (target) target.graph = at;
      }),
    );
  };

  const { openMenu, menu } = useGraphMenu();
  const openCard = (edge: Edge) => {
    arrowClicked.current = edge.source !== selected;
    onSelect(edge.source);
  };
  const onNodeMenu = (event: ReactMouseEvent, node: Node) => {
    const chosen = nodes.filter((other) => other.selected);
    const group = node.selected && chosen.length > 1 ? chosen : [node];
    if (group.length === 1) {
      setNodes((all) => all.map((other) => ({ ...other, selected: other.id === node.id })));
      setPicked([]);
      onSelect(node.id);
    }
    const ids = group.map(({ id }) => id);
    const leaving = edges.filter((edge) => ids.includes(edge.source) && edge.deletable);
    const items: GraphMenuItem[] = [
      { label: 'Remove the arrows that leave it', disabled: !leaving.length, run: () => void flow.deleteElements({ edges: leaving.map(({ id }) => ({ id })) }) },
      {
        label: group.length > 1 ? `Delete ${group.length} boxes` : 'Delete',
        keys: 'Del',
        danger: true,
        disabled: !group.some(({ deletable }) => deletable),
        run: () => void flow.deleteElements({ nodes: ids.map((id) => ({ id })) }),
      },
    ];
    openMenu(event, items);
  };

  return (
    <ReactFlow
      nodes={nodes}
      edges={selectedOnTop(edges)}
      nodeTypes={NODE_TYPES}
      edgeTypes={GRAPH_EDGE_TYPES}
      connectionLineStyle={GRAPH_CONNECTION_LINE}
      onNodesChange={(changes) => onNodesChange(changes.filter((change) => change.type !== 'remove'))} // the quest decides what goes
      onEdgesChange={onEdgesChange}
      {...arrowDrag}
      isValidConnection={isValid}
      onBeforeDelete={async ({ nodes: boxes, edges: arrows }) => {
        if (!canDeleteInGraph()) return false;
        // everything is selected: the first stage and the first ending stay, with the arrows between what stays
        const all = boxes.map(({ id }) => id);
        const keep = [design.stages.map((s) => `stage:${s.key}`), design.endings.map((e) => `ending:${e.key}`)].flatMap((ids) => (ids.every((id) => all.includes(id)) ? [ids[0]] : []));
        const gone = all.filter((id) => !keep.includes(id));
        const touches = (edge: Edge, ids: string[]) => ids.includes(edge.source) || ids.includes(edge.target);
        return {
          nodes: boxes.filter(({ id }) => gone.includes(id)),
          edges: arrows.filter((edge) => edge.selected || touches(edge, gone) || !touches(edge, keep)),
        };
      }}
      onDelete={({ nodes: boxes, edges: arrows }) => {
        const ids = boxes.map(({ id }) => id);
        api.change((draft) => removeFromGraph(draft, ids, arrows.map(({ id }) => id)));
        setPicked([]);
        if (ids.includes(selected)) onSelect(START_NODE);
      }}
      onNodeContextMenu={onNodeMenu}
      onSelectionContextMenu={(event, chosen) => chosen[0] && onNodeMenu(event, chosen[0])}
      onEdgeContextMenu={(event, edge) => {
        setNodes((all) => all.map((node) => ({ ...node, selected: false })));
        setPicked([edge.id]);
        openCard(edge);
        openMenu(event, [
          { label: 'Delete arrow', keys: 'Del', danger: true, disabled: !edge.deletable, run: () => void flow.deleteElements({ edges: [{ id: edge.id }] }) },
        ]);
      }}
      onPaneContextMenu={(event) => openMenu(event, [...historyMenuItems(history), { label: 'Show everything', run: () => void flow.fitView() }])}
      onNodeClick={(_, node) => onSelect(node.id)}
      onEdgeClick={(_, edge) => openCard(edge)}
      onPaneClick={() => onSelect(START_NODE)}
      onNodeDragStop={(_, __, dragged) => saveMoves(dragged)}
      onSelectionDragStop={(_, dragged) => saveMoves(dragged)}
      deleteKeyCode={DELETE_KEYS}
      fitView
      minZoom={0.2}
      maxZoom={1.2}
    >
      <GraphToolbar {...history} />
      {menu}
      <Controls position="bottom-right" showInteractive={false} />
      <Background gap={20} color="#33333d" />
    </ReactFlow>
  );
};

export const StageGraph = (props: Props) => (
  <ReactFlowProvider>
    <Graph {...props} />
  </ReactFlowProvider>
);
