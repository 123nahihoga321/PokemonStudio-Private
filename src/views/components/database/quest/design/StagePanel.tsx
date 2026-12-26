import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useTranslation } from 'react-i18next';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioQuestObjectiveType, StudioQuestRule, StudioQuestStage, StudioQuestTrackKind } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { TextField, WorldSection } from '@components/worldLogic/WorldShell';
import { OwnedLines } from '@components/lines/OwnedLines';
import type { QuestDesignApi } from '@hooks/useQuestDesign';
import { createQuestObjective } from '@utils/entityCreation';
import { addRule, isOtherwise, keyFromText, newStoryObjective, objectiveDesign, removeStage, stageObjectives, uniqueQuestKey } from '@utils/quests/questDesign';
import { EffectsFold, OptionalCondition, Row, TargetSelect, TimeLimitField } from './designFields';
import { ObjectiveCard, PSDK_GOALS, TRACK_LABELS } from './ObjectiveCard';

type Props = {
  api: QuestDesignApi;
  stage: StudioQuestStage;
  data: WorldLogicData;
  stageName: (key: string) => string;
  onEditGoal: (index: number) => void;
  onSelect: (node: string) => void;
};

/** Everything about one stage: journal, objectives, effects, where it leads, how it fails */
export const StagePanel = ({ api, stage, data, stageName, onEditGoal, onSelect }: Props) => {
  const design = api.quest.verdia;
  const objectives = stageObjectives(api.quest, stage.key);
  const owner = useMemo(() => ({ quest: api.quest.dbSymbol, stage: stage.key }), [api.quest.dbSymbol, stage.key]);
  const [created, setCreated] = useState<string | undefined>();
  const change = (mutate: (stage: StudioQuestStage, write: (text: string) => number) => void) =>
    api.change((quest, write) => {
      const target = quest.verdia.stages.find((s) => s.key === stage.key);
      if (target) mutate(target, write);
    });
  const setTextOf = (field: 'name' | 'journal', value: string) =>
    api.setText(stage[field], value, (quest, id) => {
      const target = quest.verdia.stages.find((s) => s.key === stage.key);
      if (target) target[field] = id;
    });
  const setRules = (next: StudioQuestRule[]) => change((target) => void (target.next = next));
  const needed = objectives.filter(({ objective }) => !objective.verdia?.optional);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>Stage: {stageName(stage.key)}</h3>
        <code>{stage.key}</code>
        <button
          className="danger"
          style={{ marginLeft: 'auto' }}
          disabled={design.stages.length <= 1}
          title={design.stages.length <= 1 ? 'A quest has at least one stage' : 'Delete the stage and its objectives'}
          onClick={() => {
            void askConfirm(`Delete stage "${stage.key}" and its ${objectives.length} objective(s)?`).then((ok) => {
              if (!ok) return;
              api.change((quest) => removeStage(quest, stage.key));
              onSelect('start');
            });
          }}
        >
          Delete
        </button>
      </div>
      <Row label="Name">
        <TextField value={api.text(stage.name)} placeholder={`Stage name (${stage.key})`} style={{ flex: 1 }} onCommit={(value) => setTextOf('name', value)} />
      </Row>
      <TextField multiline value={api.text(stage.journal)} placeholder="Journal text while the quest is here (empty = the quest's description)" onCommit={(value) => setTextOf('journal', value)} />

      <WorldSection title={`Objectives (${objectives.length})`} hint="The stage goes on when all of them are done, except the optional ones.">
        {objectives.map(({ objective, index }, i) => (
          <ObjectiveCard
            key={objective.verdia?.key}
            api={api}
            objective={objective}
            index={index}
            data={data}
            stageName={stageName}
            first={i === 0}
            last={i === objectives.length - 1}
            startOpen={objective.verdia?.key === created}
            onEditGoal={onEditGoal}
          />
        ))}
        <AddObjective api={api} stage={stage.key} onCreated={setCreated} />
      </WorldSection>

      <WorldSection
        title="Then go to"
        hint={
          needed.length
            ? 'Tried from the top once the objectives are done. The first rule that holds is taken.'
            : 'Nothing to complete here: the quest leaves when a rule with a condition holds, or when an event moves it.'
        }
      >
        {stage.next.map((rule, i) => (
          <div key={i} style={{ background: 'var(--card)', borderRadius: 8, padding: 6, margin: '6px 0' }}>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <span className="muted">{i + 1}.</span>
              <TargetSelect
                design={design}
                label="Go to"
                none="pick where…"
                stageName={stageName}
                value={rule}
                onChange={(target) => setRules(stage.next.map((r, j) => (j === i ? { when: r.when, ...(target ?? {}) } : r)))}
              />
              <span style={{ marginLeft: 'auto' }}>
                <button title="Move up" disabled={i === 0} onClick={() => setRules(swap(stage.next, i, i - 1))}>
                  ↑
                </button>
                <button title="Move down" disabled={i === stage.next.length - 1} onClick={() => setRules(swap(stage.next, i, i + 1))}>
                  ↓
                </button>
                <button className="danger" title="Remove rule" onClick={() => setRules(stage.next.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </span>
            </div>
            <OptionalCondition
              label="If"
              none={isOtherwise(rule) && i > 0 ? 'Otherwise.' : 'Always.'}
              value={rule.when}
              data={data}
              onChange={(when) => setRules(stage.next.map((r, j) => (j === i ? { ...r, when } : r)))}
            />
          </div>
        ))}
        <TargetSelect design={design} label="Add a way out" none="＋ Add a way out…" stageName={stageName} value={null} onChange={(target) => target && change((s) => addRule(s, target))} />
      </WorldSection>

      <WorldSection title="When it starts">
        <EffectsFold title="Effects" value={stage.effects} onChange={(effects) => change((s) => void (s.effects = effects))} data={data} />
      </WorldSection>

      <OwnedLines
        title="Lines during this stage"
        hint="Said only while the quest is here, before their other lines."
        owner={owner}
        data={data}
        suggested={design.giver}
        onBeforeAdd={() => !api.source.verdia && api.change(() => undefined)}
      />

      <WorldSection title="It fails" hint="Looked at whenever something in the condition changes.">
        <OptionalCondition label="When" none="No condition." value={stage.failWhen} data={data} onChange={(failWhen) => change((s) => void (s.failWhen = failWhen))} />
        <Row label="Time limit">
          <TimeLimitField value={stage.timeLimit} from="entering the stage" onChange={(timeLimit) => change((s) => void (s.timeLimit = timeLimit))} />
        </Row>
        {(stage.failWhen || stage.timeLimit || stage.failTo) && (
          <Row label="Then">
            <TargetSelect
              design={design}
              label="When it fails go to"
              none="the quest fails"
              stageName={stageName}
              value={stage.failTo}
              onChange={(target) => change((s) => void (s.failTo = target?.fail ? null : target))}
            />
          </Row>
        )}
      </WorldSection>
    </>
  );
};

const swap = <T,>(list: T[], a: number, b: number) => {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
};

/** Kind and journal line, then Add: the key comes from the line */
const AddObjective = ({ api, stage, onCreated }: { api: QuestDesignApi; stage: string; onCreated: (key: string) => void }) => {
  const [kind, setKind] = useState<StudioQuestTrackKind | StudioQuestObjectiveType>('talk_to');
  const [line, setLine] = useState('');
  const [state] = useGlobalState();
  const { t } = useTranslation();
  const add = () => {
    const isGoal = kind.startsWith('objective_');
    const key = uniqueQuestKey(api.quest, keyFromText(line, isGoal ? kind.replace('objective_', '') : kind));
    api.change((quest, write) => {
      const objective = isGoal
        ? { ...createQuestObjective(kind as StudioQuestObjectiveType, state.projectData.quests), verdia: objectiveDesign(key, stage) }
        : newStoryObjective(kind as StudioQuestTrackKind, key, stage);
      if (line.trim() && objective.verdia) objective.verdia.text = write(line.trim());
      quest.objectives.push(objective);
    });
    onCreated(key);
    setLine('');
  };
  return (
    <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
      <select aria-label="New objective kind" value={kind} style={{ width: 150 }} onChange={(e) => setKind(e.target.value as typeof kind)}>
        <optgroup label="Story">
          {Object.entries(TRACK_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Pokémon and items">
          {PSDK_GOALS.map((goal) => (
            <option key={goal} value={goal}>
              {t(goal)}
            </option>
          ))}
        </optgroup>
      </select>
      <input aria-label="New objective text" placeholder="journal line (optional)" value={line} style={{ flex: 1 }} onChange={(e) => setLine(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button className="primary" onClick={add}>
        ＋ Objective
      </button>
    </div>
  );
};
