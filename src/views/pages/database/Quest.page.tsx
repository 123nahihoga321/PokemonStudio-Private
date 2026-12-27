import { useTranslation } from 'react-i18next';
import { DataBlockWithAction, DataBlockWrapper } from '@components/database/dataBlocks';
import { DeleteButtonWithIcon } from '@components/buttons';
import { DatabasePageStyle } from '@components/database/DatabasePageStyle';
import { PageContainerStyle, PageDataConstrainerStyle } from './PageContainerStyle';
import { QuestControlBar, QuestEarnings, QuestFrame, QuestGoals } from '@components/database/quest';
import { QuestDesigner } from '@components/database/quest/design/QuestDesigner';
import { QuestProblems, QuestUsedBy } from '@components/database/quest/design/QuestReports';
import { WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { useQuestPage } from '@src/hooks/usePage';
import { useDialogsRef } from '@src/hooks/useDialogsRef';
import { useOpenRequest } from '@src/hooks/useProjectUsage';
import { useQuestProblemContext } from '@src/hooks/useQuestDesign';
import { QuestEditorAndDeletionKeys, QuestEditorOverlay } from '@components/database/quest/editors/QuestEditorOverlay';
import { isClassicQuest, START_NODE } from '@utils/quests/questDesign';
import { questProblems } from '@utils/quests/questProblems';
import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QuestOverview } from '@components/database/quest/QuestOverview';

type Tab = 'quest' | 'stages' | 'used' | 'problems';

/** One quest, or all of them with what needs what */
const ViewSwitch = ({ overview }: { overview: boolean }) => {
  const [, setParams] = useSearchParams();
  return (
    <>
      <button className="tab" disabled={!overview} onClick={() => setParams({}, { replace: true })}>
        One quest
      </button>
      <button className="tab" disabled={overview} title="All quests as a graph: which one needs which" onClick={() => setParams({ view: 'overview' }, { replace: true })}>
        All quests
      </button>
    </>
  );
};

export const QuestPage = () => {
  const [params] = useSearchParams();
  if (params.get('view') !== 'overview') return <OneQuest />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0, height: '100%' }}>
      <WorldShell style={{ flex: 'none', gap: 2, padding: '10px 16px 0' }}>
        <ViewSwitch overview />
      </WorldShell>
      <QuestOverview />
    </div>
  );
};

const OneQuest = () => {
  const dialogsRef = useDialogsRef<QuestEditorAndDeletionKeys>();
  const { quest, cannotDelete } = useQuestPage();
  const { t } = useTranslation();
  const [goalIndex, setGoalIndex] = useState(0);
  const [earningIndex, setEarningIndex] = useState(0);
  const [tab, setTab] = useState<Tab>('quest');
  const [selection, setSelection] = useState({ quest: '', node: START_NODE });
  const context = useQuestProblemContext();
  const problems = useMemo(() => questProblems(quest, context), [quest, context]);
  const uses = context.usage.byQuest.get(quest.dbSymbol) ?? [];
  const warnings = problems.filter((problem) => problem.level === 'warning').length;
  const node = selection.quest === quest.dbSymbol ? selection.node : START_NODE;
  const openNode = (next: string) => {
    setSelection({ quest: quest.dbSymbol, node: next });
    setTab('stages');
  };
  useOpenRequest(({ node: wanted }) => wanted && openNode(wanted));
  const tabs: [Tab, string][] = [
    ['quest', 'Quest'],
    ['stages', 'Stages'],
    ['used', `Used by (${new Set(uses.map((use) => `${use.source} ${use.name}`)).size})`],
    ['problems', warnings ? `⚠ Problems (${warnings})` : 'Problems'],
  ];

  return (
    <DatabasePageStyle>
      <QuestControlBar dialogsRef={dialogsRef} />
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        <WorldShell style={{ flex: 'none', gap: 2, padding: '0 32px 6px' }}>
          {tabs.map(([key, label]) => (
            <button key={key} className="tab" disabled={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
            <ViewSwitch overview={false} />
          </span>
        </WorldShell>
        {tab === 'quest' ? (
          <PageContainerStyle>
            <PageDataConstrainerStyle>
              <DataBlockWrapper>
                <QuestFrame quest={quest} dialogsRef={dialogsRef} />
              </DataBlockWrapper>
              <DataBlockWrapper>
                {isClassicQuest(quest) ? (
                  <QuestGoals quest={quest} dialogsRef={dialogsRef} setGoalIndex={setGoalIndex} />
                ) : (
                  <WorldShell style={{ display: 'block' }}>
                    <WorldSection title={`${t('goals')} (${quest.objectives.length})`} hint="The objectives of this quest are in its stages.">
                      <button className="primary" onClick={() => setTab('stages')}>
                        Open the stages
                      </button>
                    </WorldSection>
                  </WorldShell>
                )}
                <QuestEarnings quest={quest} dialogsRef={dialogsRef} setEarningIndex={setEarningIndex} />
              </DataBlockWrapper>
              <DataBlockWrapper>
                <DataBlockWithAction size="full" title={t('deletion')}>
                  <DeleteButtonWithIcon onClick={() => dialogsRef.current?.openDialog('deletion', true)} disabled={cannotDelete}>
                    {t('delete_this_quest')}
                  </DeleteButtonWithIcon>
                </DataBlockWithAction>
              </DataBlockWrapper>
            </PageDataConstrainerStyle>
          </PageContainerStyle>
        ) : (
          <WorldShell>
            <WorldBoundary key={`${tab} ${quest.dbSymbol}`} title="Quest">
              {tab === 'stages' && (
                <QuestDesigner
                  quest={quest}
                  problems={problems}
                  selected={node}
                  onSelect={openNode}
                  onEditGoal={(index) => {
                    setGoalIndex(index);
                    dialogsRef.current?.openDialog('goal');
                  }}
                />
              )}
              {tab === 'used' && <QuestUsedBy uses={uses} />}
              {tab === 'problems' && <QuestProblems quest={quest.dbSymbol} problems={problems} onOpen={openNode} />}
            </WorldBoundary>
          </WorldShell>
        )}
        <QuestEditorOverlay ref={dialogsRef} goalIndex={goalIndex} earningIndex={earningIndex} />
      </div>
    </DatabasePageStyle>
  );
};
