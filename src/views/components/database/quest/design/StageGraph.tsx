import React, { useEffect, useMemo } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useNodesState, type Edge, type Node, type NodeProps } from '@xyflow/react';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import type { QuestDesignApi } from '@hooks/useQuestDesign';
import type { QuestProblem } from '@utils/quests/questProblems';
import { addRule, FAIL_NODE, isOtherwise, questGraphEdges, questGraphLayout, stageObjectives, START_NODE, targetFromKey } from '@utils/quests/questDesign';

type QuestNodeData = { title: string; lines: string[]; color: string; problems: number; input: boolean; output: boolean | 'fixed' };
type QuestNode = Node<QuestNodeData, 'quest'>;

const QuestNodeView = ({ data, selected }: NodeProps<QuestNode>) => (
  <div
    style={{
      width: 200,
      background: 'var(--card)',
      borderStyle: 'solid',
      borderWidth: '2px 2px 2px 5px',
      borderColor: `${selected ? 'var(--primary) var(--primary) var(--primary)' : 'var(--line) var(--line) var(--line)'} ${data.color}`,
      borderRadius: 8,
      padding: '6px 8px',
      cursor: 'pointer',
    }}
  >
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
  const built = useMemo<QuestNode[]>(() => {
    const layout = questGraphLayout(design);
    const count = (node: string) => problems.filter((p) => p.node === node && p.level === 'warning').length;
    const node = (id: string, color: string, title: string, lines: string[], input: boolean, output: QuestNodeData['output'], draggable = true): QuestNode => ({
      id,
      type: 'quest',
      position: layout[id],
      draggable,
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
  useEffect(() => setNodes(built.map((node) => ({ ...node, selected: node.id === selected }))), [built, selected, setNodes]);

  const edges = useMemo<Edge[]>(
    () =>
      questGraphEdges(design).map((edge) => {
        const stage = design.stages.find((s) => s.key === edge.stage);
        const rule = stage && edge.rule !== undefined ? stage.next[edge.rule] : undefined;
        const label =
          edge.kind === 'fail' ? 'if it fails' : rule?.when && !isOtherwise(rule) ? short(`if ${describeCondition(rule.when, data)}`) : rule && stage && stage.next.length > 1 ? 'otherwise' : undefined;
        const color = edge.kind === 'fail' ? COLORS.fail : '#6c707b';
        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          label,
          style: { stroke: color, strokeWidth: 1.5, ...(edge.kind === 'fail' ? { strokeDasharray: '5 4' } : {}) },
          labelStyle: { fill: 'rgba(244, 244, 245, 1)', fontSize: 12 },
          labelBgStyle: { fill: 'rgba(29, 28, 34, 1)' },
          markerEnd: { type: MarkerType.ArrowClosed, color },
        };
      }),
    [design, data],
  );

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => onSelect(node.id)}
      onEdgeClick={(_, edge) => onSelect(edge.source)}
      onPaneClick={() => onSelect(START_NODE)}
      onNodeDragStop={(_, node) => {
        const position = { x: Math.round(node.position.x), y: Math.round(node.position.y) };
        const before = built.find((n) => n.id === node.id)?.position;
        if (before && before.x === position.x && before.y === position.y) return; // a click, not a drag
        api.change((draft) => {
          const [kind, key] = node.id.split(':');
          const target = kind === 'stage' ? draft.verdia.stages.find((s) => s.key === key) : draft.verdia.endings.find((e) => e.key === key);
          if (target) target.graph = position;
        });
      }}
      onConnect={({ source, target }) => {
        if (!source?.startsWith('stage:') || !target || target === START_NODE) return;
        api.change((draft) => {
          const stage = draft.verdia.stages.find((s) => `stage:${s.key}` === source);
          if (stage) addRule(stage, targetFromKey(target));
        });
        onSelect(source);
      }}
      deleteKeyCode={null}
      fitView
      minZoom={0.2}
      maxZoom={1.2}
    >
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
