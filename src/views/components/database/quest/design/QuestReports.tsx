import React from 'react';
import { USAGE_SOURCES, useOpenUsage } from '@hooks/useProjectUsage';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { WorldSection } from '@components/worldLogic/WorldShell';
import { LostLines } from '@components/lines/OwnedLines';
import type { QuestProblem } from '@utils/quests/questProblems';
import { describeUsage, type QuestUsage } from '@utils/quests/questUsage';

/** Everything that starts, changes or asks about the quest, one click away */
export const QuestUsedBy = ({ uses }: { uses: QuestUsage[] }) => {
  const open = useOpenUsage();
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
      {!uses.length && <div className="muted">Nothing uses this quest yet. Start it from a line or a scene with the effect “Quest › start”.</div>}
      {(Object.keys(USAGE_SOURCES) as QuestUsage['source'][]).map((source) => {
        const list = uses.filter((use) => use.source === source);
        if (!list.length) return null;
        const names = [...new Set(list.map((use) => use.name))];
        return (
          <WorldSection key={source} title={USAGE_SOURCES[source].title}>
            {names.map((name) => {
              const own = list.filter((use) => use.name === name);
              return (
                <div key={name} style={{ margin: '4px 0' }}>
                  <button onClick={() => open(own[0])}>{name}</button> <span className="muted">{own.map(describeUsage).join(', ')}</span>
                </div>
              );
            })}
          </WorldSection>
        );
      })}
    </div>
  );
};

export const QuestProblems = ({ quest, problems, onOpen }: { quest: string; problems: QuestProblem[]; onOpen: (node: string) => void }) => {
  const data = useWorldLogicData();
  const sorted = [...problems].sort((a, b) => Number(a.level === 'info') - Number(b.level === 'info'));
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
      <WorldSection title="Problems">
        {!problems.length && <div className="muted">Nothing found: everything in this quest can happen.</div>}
        {sorted.map((problem) => (
          <div key={problem.text} style={{ margin: '4px 0' }} className={problem.level === 'info' ? 'muted' : 'warn'}>
            {problem.level === 'info' ? 'ℹ' : '⚠'} {problem.text} {problem.node && <button onClick={() => onOpen(problem.node as string)}>Show</button>}
          </div>
        ))}
      </WorldSection>
      <LostLines quest={quest} data={data} />
    </div>
  );
};
