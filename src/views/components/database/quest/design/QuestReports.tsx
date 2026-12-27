import React, { useMemo, useState } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';
import { USAGE_SOURCES, useOpenUsage } from '@hooks/useProjectUsage';
import { SavingMap } from '@utils/SavingUtils';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { WorldSection } from '@components/worldLogic/WorldShell';
import { LostLines } from '@components/lines/OwnedLines';
import { importStoryOutcomes } from '@utils/quests/importStoryOutcomes';
import type { QuestProblem } from '@utils/quests/questProblems';
import { describeUsage, type QuestUsage } from '@utils/quests/questUsage';

/** Everything that starts, changes or asks about the quest, one click away */
export const QuestUsedBy = ({ uses }: { uses: QuestUsage[] }) => {
  const open = useOpenUsage();
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
      {!uses.length && <div className="muted">Nothing uses this quest yet. Start it from an event or a conversation with the effect “Quest › start”.</div>}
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

export const QuestProblems = ({ quest, problems, storyEvents, onOpen }: { quest: string; problems: QuestProblem[]; storyEvents: string; onOpen: (node: string) => void }) => {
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
      <StoryImport storyEvents={storyEvents} />
    </div>
  );
};

/** One button for the whole project: Story events' quest outcomes become effects of the quests */
const StoryImport = ({ storyEvents }: { storyEvents: string }) => {
  const [state, setState] = useGlobalState();
  const { rows } = useWorldLogicData();
  const [report, setReport] = useState<string[]>([]);
  const has = useMemo(() => {
    try {
      const quests = (JSON.parse(storyEvents || '{}').quests ?? {}) as Record<string, Record<string, unknown[]>>;
      return Object.values(quests).some((phases) => Object.values(phases).some((steps) => steps?.length));
    } catch {
      return false;
    }
  }, [storyEvents]);
  if (!has) return null;
  const run = () => {
    const { changed, problems } = importStoryOutcomes(storyEvents, state.projectData.quests, rows);
    setState((current) => {
      const savingData = new SavingMap(current.savingData.map);
      Object.keys(changed).forEach((id) => savingData.set({ key: 'quests', id }, 'UPDATE'));
      return { ...current, projectData: { ...current.projectData, quests: { ...current.projectData.quests, ...changed } }, savingData };
    });
    setReport([`${Object.keys(changed).length} quest(s) copied. Remember to save.`, ...problems]);
  };
  return (
    <WorldSection
      title="Quest outcomes from Story events (all quests)"
      hint="Copies what Story events does when quests start, finish or fail into the quests themselves. The game then uses these and skips the Story events ones, so nothing happens twice."
    >
      <button onClick={run}>Import from Story events</button>
      {report.map((line) => (
        <div key={line} className="muted">
          {line}
        </div>
      ))}
    </WorldSection>
  );
};
