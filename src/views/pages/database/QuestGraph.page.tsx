import React, { useMemo, useState } from 'react';
import { useProjectQuests } from '@hooks/useProjectData';
import { getEntityNameText } from '@utils/ReadingProjectText';
import type { StudioQuest } from '@modelEntities/quest';
import { useQuestProblemContext, useStoryEventsFile } from '@hooks/useQuestDesign';
import { questProblems } from '@utils/quests/questProblems';
import { useNavigate } from 'react-router-dom';

const W = 180;
const H = 48;

/** Main, side, character, faction */
const CATEGORY_COLORS: Record<string, string> = { main: '#5b4bb5', side: '#3a3a48', character: '#2f6b5a', faction: '#7a4a2a' };

/** Visual quest dependency editor. Drag to arrange; Shift+click A then B to make B require A; double-click to open one. */
export const QuestGraphPage = () => {
  const { projectDataValues: quests, setProjectDataValues, setSelectedDataIdentifier, state } = useProjectQuests();
  const navigate = useNavigate();
  const context = useQuestProblemContext(useStoryEventsFile());
  // what would not work in each quest, counted once per change of the project
  const warnings = useMemo(
    () => Object.fromEntries(Object.values(context.quests).map((quest) => [quest.dbSymbol, questProblems(quest, context).filter((p) => p.level === 'warning').length])),
    [context],
  );
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const list = Object.values(quests).sort((a, b) => a.id - b.id);
  const byId: Record<string, StudioQuest | undefined> = quests;

  const position = (quest: StudioQuest) => {
    if (drag?.id === quest.dbSymbol) return drag;
    const i = list.indexOf(quest);
    return quest.graph ?? { x: 20 + (i % 4) * 230, y: 20 + Math.floor(i / 4) * 100 };
  };
  const update = (quest: StudioQuest) => setProjectDataValues({ [quest.dbSymbol]: quest });
  const dependsOn = (from: string, target: string, seen = new Set<string>()): boolean => {
    if (from === target) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return (byId[from]?.requires ?? []).some((r) => dependsOn(r, target, seen));
  };
  const link = (quest: StudioQuest) => {
    if (!source) return setSource(quest.dbSymbol), setMessage('Now Shift+click the quest that needs it.');
    setSource(null);
    if (dependsOn(source, quest.dbSymbol)) return setMessage('That link would make a loop.');
    update({ ...quest, requires: Array.from(new Set([...(quest.requires ?? []), source])) as StudioQuest['requires'] });
    setMessage('Linked. Click an arrow to remove it.');
  };
  const drop = () => {
    const quest = drag && byId[drag.id];
    if (drag && quest) update({ ...quest, graph: { x: drag.x, y: drag.y } });
    setDrag(null);
  };
  const width = Math.max(900, ...list.map((q) => position(q).x + W + 40));
  const height = Math.max(600, ...list.map((q) => position(q).y + H + 40));

  return (
    <div style={{ flex: 1, overflow: 'auto', color: '#eee', padding: 16 }}>
      <div>{message || 'Drag quests to arrange them. Shift+click one quest, then another, to link them. Double-click a quest to open it.'}</div>
      <svg
        width={width}
        height={height}
        style={{ userSelect: 'none' }}
        onMouseMove={(e) => {
          if (!drag) return;
          const box = e.currentTarget.getBoundingClientRect();
          setDrag({ ...drag, x: Math.max(0, e.clientX - box.left - drag.dx), y: Math.max(0, e.clientY - box.top - drag.dy) });
        }}
        onMouseUp={drop}
        onMouseLeave={drop}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="#aaa" />
          </marker>
        </defs>
        {list.flatMap((quest) =>
          (quest.requires ?? []).map((required) => {
            const from = byId[required];
            if (!from) return null;
            const a = position(from);
            const b = position(quest);
            return (
              <line
                key={`${required}-${quest.dbSymbol}`}
                x1={a.x + W / 2}
                y1={a.y + H}
                x2={b.x + W / 2}
                y2={b.y}
                stroke="#aaa"
                strokeWidth={3}
                markerEnd="url(#arrow)"
                style={{ cursor: 'pointer' }}
                onClick={() => update({ ...quest, requires: quest.requires?.filter((r) => r !== required) })}
              />
            );
          })
        )}
        {list.map((quest) => {
          const p = position(quest);
          return (
            <g
              key={quest.dbSymbol}
              transform={`translate(${p.x} ${p.y})`}
              style={{ cursor: 'grab' }}
              onDoubleClick={() => {
                setSelectedDataIdentifier({ quest: quest.dbSymbol });
                navigate('/database/quests');
              }}
              onMouseDown={(e) => {
                if (e.shiftKey) return link(quest);
                const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
                setDrag({ id: quest.dbSymbol, x: p.x, y: p.y, dx: e.clientX - box.left - p.x, dy: e.clientY - box.top - p.y });
              }}
            >
              <rect width={W} height={H} rx={8} fill={CATEGORY_COLORS[quest.verdia?.category ?? (quest.isPrimary ? 'main' : 'side')]} stroke={source === quest.dbSymbol ? '#fc0' : 'none'} strokeWidth={3} />
              <text x={10} y={29} fill="#fff" fontSize={14}>
                {getEntityNameText(quest, state).slice(0, 22)}
              </text>
              {warnings[quest.dbSymbol] > 0 && (
                <text x={W - 8} y={14} fill="#f5ab3d" fontSize={11} textAnchor="end">
                  ⚠ {warnings[quest.dbSymbol]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
