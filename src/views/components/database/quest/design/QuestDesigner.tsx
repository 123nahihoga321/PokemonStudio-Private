import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioQuest } from '@modelEntities/quest';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { useQuestDesign } from '@hooks/useQuestDesign';
import { buildGoalText } from '@utils/QuestUtils';
import type { QuestProblem } from '@utils/quests/questProblems';
import { FAIL_NODE, isClassicQuest, keyFromText, newStage, START_NODE, uniqueQuestKey } from '@utils/quests/questDesign';
import { describeTrack } from './ObjectiveCard';
import { EndingPanel, FailPanel, SetupPanel } from './SidePanels';
import { StageGraph } from './StageGraph';
import { StagePanel } from './StagePanel';

type Props = { quest: StudioQuest; problems: QuestProblem[]; selected: string; onSelect: (node: string) => void; onEditGoal: (index: number) => void };

/** Stages tab: the graph on the left, the card of what is selected on the right */
export const QuestDesigner = ({ quest, problems, selected, onSelect, onEditGoal }: Props) => {
  const api = useQuestDesign(quest);
  const data = useWorldLogicData();
  const [state] = useGlobalState();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const design = api.quest.verdia;
  const characters = useMemo(() => Object.keys(state.projectData.characters ?? {}).sort(), [state.projectData.characters]);
  const stageName = (key: string) => api.text(design.stages.find((s) => s.key === key)?.name) || key;
  const objectiveName = (index: number) => {
    const objective = api.quest.objectives[index];
    if (!objective.verdia) return '';
    const goal = objective.verdia.track ? describeTrack(objective.verdia.track, data) : buildGoalText(objective, state, t);
    return api.text(objective.verdia.text) || (Array.isArray(goal) ? goal.join(', ') : goal) || objective.verdia.key;
  };

  const addStage = () => {
    const key = uniqueQuestKey(api.quest, keyFromText(name, 'stage'));
    api.change((draft, write) => {
      const stage = newStage(key);
      if (name.trim()) stage.name = write(name.trim());
      draft.verdia.stages.push(stage);
    });
    setName('');
    onSelect(`stage:${key}`);
  };
  const addEnding = () => {
    const key = uniqueQuestKey(api.quest, keyFromText(name, 'ending'));
    api.change((draft) => draft.verdia.endings.push({ key, journal: null, rewards: [] }));
    setName('');
    onSelect(`ending:${key}`);
  };

  const [kind, key] = selected.split(':');
  const stage = kind === 'stage' ? design.stages.find((s) => s.key === key) : undefined;
  const ending = kind === 'ending' ? design.endings.find((e) => e.key === key) : undefined;
  const own = problems.filter((p) => p.node === selected);
  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 6, padding: 8, alignItems: 'center', borderBottom: '1px solid var(--line)' }}>
          <input aria-label="New stage or ending" placeholder="name, e.g. Gather planks" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addStage()} />
          <button className="primary" onClick={addStage}>
            ＋ Stage
          </button>
          <button onClick={addEnding}>＋ Ending</button>
          <span className="muted">
            {isClassicQuest(quest)
              ? 'This quest has no stages yet: it plays as shown. Any change here gives it stages.'
              : 'Click a box to edit it. Drag from its right side to another box to connect them. Drag the head of an arrow to move it, right-click for more.'}
          </span>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <StageGraph api={api} data={data} problems={problems} selected={selected} onSelect={onSelect} stageName={stageName} objectiveName={objectiveName} />
        </div>
      </div>
      <div style={{ width: 460, flex: 'none', overflowY: 'auto', borderLeft: '1px solid var(--line)', padding: 12 }}>
        {own.length > 0 && (
          <div className="warn" style={{ marginBottom: 8 }}>
            {own.map((p) => (
              <div key={p.text} className={p.level === 'info' ? 'muted' : undefined}>
                {p.level === 'info' ? 'ℹ' : '⚠'} {p.text}
              </div>
            ))}
          </div>
        )}
        {stage ? (
          <StagePanel key={stage.key} api={api} stage={stage} data={data} stageName={stageName} onEditGoal={onEditGoal} onSelect={onSelect} />
        ) : ending ? (
          <EndingPanel key={ending.key} api={api} ending={ending} data={data} onSelect={onSelect} />
        ) : selected === FAIL_NODE ? (
          <FailPanel api={api} data={data} />
        ) : (
          <SetupPanel api={api} data={data} characters={characters} onSelect={(node) => onSelect(node || START_NODE)} />
        )}
      </div>
    </div>
  );
};
