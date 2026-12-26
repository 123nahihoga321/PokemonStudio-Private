import React, { useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { useTranslation } from 'react-i18next';
import { useGlobalState } from '@src/GlobalStateProvider';
import type { StudioQuestObjective, StudioQuestObjectiveDesign, StudioQuestObjectiveType, StudioQuestTrack, StudioQuestTrackKind } from '@modelEntities/quest';
import { KNOWN_SIGNALS } from '@modelEntities/worldLogic';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { NumberField, SymbolInput } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { CommitInput, TextField } from '@components/worldLogic/WorldShell';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import type { QuestDesignApi } from '@hooks/useQuestDesign';
import { buildGoalText } from '@utils/QuestUtils';
import { moveObjective, newTrack, removeObjective } from '@utils/quests/questDesign';
import { EffectsFold, Row } from './designFields';

/** "Reach a spot or area" is a signal the map view gives a name to (Habitat H2) */
const REACH_PLACE = 'reach_place';
const isPlaceTrack = (track: StudioQuestTrack | null | undefined) => track?.kind === 'signal' && track.signal === 'place.entered';

export const TRACK_LABELS: Record<StudioQuestTrackKind, string> = {
  talk_to: 'Talk to a character',
  defeat_trainer: 'Defeat a trainer',
  reach_map: 'Reach a map',
  have_item: 'Have items in the bag',
  condition: 'A condition becomes true',
  signal: 'A signal is seen',
  count: 'A counter fed by events',
  manual: 'An event says so',
};
/** PSDK's own goals that count by themselves */
export const PSDK_GOALS: StudioQuestObjectiveType[] = [
  'objective_catch_pokemon', 'objective_beat_pokemon', 'objective_see_pokemon', 'objective_obtain_item', 'objective_obtain_egg', 'objective_hatch_egg',
];

/** What an objective asks for, in words (used when it has no text of its own) */
export const describeTrack = (track: StudioQuestTrack, data: WorldLogicData): string => {
  switch (track.kind) {
    case 'talk_to':
      return `Talk to ${track.character || '?'}`;
    case 'defeat_trainer':
      return `Defeat ${track.trainer || '?'}`;
    case 'reach_map':
      return `Reach map ${track.map || '?'}`;
    case 'have_item':
      return `Have ${track.count} ${track.item || '?'}`;
    case 'condition':
      return describeCondition(track.condition, data);
    case 'signal':
      if (isPlaceTrack(track)) return `Reach ${data.places.find((place) => place.id === track.subject)?.label ?? (track.subject || 'a named spot or area')}`;
      return `${track.signal}${track.subject ? ` ${track.subject}` : ''}${track.count > 1 ? ` ×${track.count}` : ''}`;
    case 'count':
      return `Counter up to ${track.count}`;
    case 'manual':
      return 'Completed by an event';
  }
};

const TrackFields = ({ value, onChange, data }: { value: StudioQuestTrack; onChange: (value: StudioQuestTrack) => void; data: WorldLogicData }) => {
  const [state] = useGlobalState();
  const { characters, trainers, maps } = state.projectData;
  const count = (track: StudioQuestTrack & { count: number }) => <NumberField label="Count" value={track.count} min={1} onChange={(n) => onChange({ ...track, count: n ?? 1 } as StudioQuestTrack)} />;
  switch (value.kind) {
    case 'talk_to':
      return <SymbolInput label="Character" list={Object.keys(characters ?? {}).sort()} value={value.character} onChange={(character) => onChange({ ...value, character })} />;
    case 'defeat_trainer':
      return (
        <>
          <SymbolInput label="Trainer" list={Object.keys(trainers ?? {})} value={value.trainer} onChange={(trainer) => onChange({ ...value, trainer })} />
          <label title="Trainers rarely fight twice: without this, one already beaten leaves the quest stuck">
            <input type="checkbox" checked={value.past} onChange={(e) => onChange({ ...value, past: e.target.checked })} /> counts if already beaten
          </label>
        </>
      );
    case 'reach_map':
      return (
        <select aria-label="Map" value={value.map} onChange={(e) => onChange({ ...value, map: Number(e.target.value) })}>
          <option value={0}>pick a map…</option>
          {Object.values(maps ?? {})
            .sort((a, b) => a.id - b.id)
            .map((map) => (
              <option key={map.id} value={map.id}>
                {map.id} — {map.dbSymbol}
              </option>
            ))}
        </select>
      );
    case 'have_item':
      return (
        <>
          {count(value)}× <SymbolInput label="Item" list={data.items} value={value.item} onChange={(item) => onChange({ ...value, item })} />
        </>
      );
    case 'condition':
      return (
        <div style={{ flexBasis: '100%' }}>
          <ConditionEditor value={value.condition} onChange={(condition) => onChange({ ...value, condition })} data={data} />
        </div>
      );
    case 'signal':
      if (isPlaceTrack(value)) return <PickSelect label="Spot or area" required options={data.places} value={value.subject} onChange={(subject) => onChange({ ...value, subject })} />;
      return (
        <>
          <SymbolInput label="Signal" list={[...KNOWN_SIGNALS]} value={value.signal} onChange={(signal) => onChange({ ...value, signal })} free />
          <CommitInput ariaLabel="Subject" placeholder="about (optional)" value={value.subject} style={{ width: 110 }} onCommit={(subject) => onChange({ ...value, subject: subject.trim() })} />
          {count(value)} times
        </>
      );
    case 'count':
      return <>reaches {count(value)}</>;
    case 'manual':
      return <span className="muted">effect “Quest › complete objective”</span>;
  }
};

type Props = {
  api: QuestDesignApi;
  objective: StudioQuestObjective & { verdia?: StudioQuestObjectiveDesign };
  index: number;
  data: WorldLogicData;
  stageName: (key: string) => string;
  first: boolean;
  last: boolean;
  startOpen: boolean;
  /** opens PSDK's own goal editor (what to catch, how many…) */
  onEditGoal: (index: number) => void;
};

export const ObjectiveCard = ({ api, objective, index, data, stageName, first, last, startOpen, onEditGoal }: Props) => {
  const [open, setOpen] = useState(startOpen);
  const [state] = useGlobalState();
  const { t } = useTranslation();
  const design = objective.verdia;
  if (!design) return null;
  const { track } = design;
  const goal = buildGoalText(objective, state, t);
  const automatic = track ? describeTrack(track, data) : `${t(objective.objectiveMethodName)}: ${Array.isArray(goal) ? goal.join(', ') : goal}`;
  const set = (patch: Partial<StudioQuestObjectiveDesign>) =>
    api.change((quest) => {
      const target = quest.objectives[index].verdia;
      if (target) Object.assign(target, patch);
    });
  const notes = [design.optional && 'optional', objective.hiddenByDefault && 'hidden', design.group && `or: ${design.group}`, design.effects.length > 0 && 'has effects'].filter(Boolean);
  return (
    <div style={{ background: 'var(--card)', borderRadius: 8, padding: 6, margin: '6px 0' }}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          {api.text(design.text) || automatic} <code title="Its key: events and conditions name it so. It never changes.">{design.key}</code>{' '}
          <span className="muted">{notes.join(', ')}</span>
        </span>
        <button title="Move up" disabled={first} onClick={() => api.change((quest) => moveObjective(quest, index, -1))}>
          ↑
        </button>
        <button title="Move down" disabled={last} onClick={() => api.change((quest) => moveObjective(quest, index, 1))}>
          ↓
        </button>
        <button onClick={() => setOpen(!open)}>{open ? 'Close' : 'Edit'}</button>
        <button
          className="danger"
          title="Delete objective"
          onClick={() => void askConfirm(`Delete objective "${design.key}"? Events that complete it will show a problem.`).then((ok) => ok && api.change((quest) => removeObjective(quest, index)))}
        >
          ✕
        </button>
      </div>
      {open && (
        <>
          <Row label="In the journal">
            <TextField
              value={api.text(design.text)}
              placeholder={automatic}
              style={{ flex: 1 }}
              onCommit={(value) => api.setText(design.text, value, (quest, id) => Object.assign(quest.objectives[index].verdia ?? {}, { text: id }))}
            />
          </Row>
          <Row label="Done when">
            {track ? (
              <>
                <select
                  aria-label="Done when"
                  value={isPlaceTrack(track) ? REACH_PLACE : track.kind}
                  onChange={(e) => set({ track: e.target.value === REACH_PLACE ? ({ ...newTrack('signal'), signal: 'place.entered', subject: '' } as StudioQuestTrack) : newTrack(e.target.value as StudioQuestTrackKind) })}
                >
                  {Object.entries(TRACK_LABELS).map(([kind, label]) => (
                    <option key={kind} value={kind}>
                      {label}
                    </option>
                  ))}
                  <option value={REACH_PLACE}>Reach a spot or area</option>
                </select>
                <TrackFields value={track} onChange={(next) => set({ track: next })} data={data} />
              </>
            ) : (
              <>
                {automatic} <button onClick={() => onEditGoal(index)}>Change…</button>
              </>
            )}
          </Row>
          <Row label="Stage">
            <select aria-label="Objective stage" value={design.stage} onChange={(e) => set({ stage: e.target.value })}>
              {api.quest.verdia.stages.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stageName(stage.key)}
                </option>
              ))}
            </select>
            <label title="The stage goes on without it">
              <input type="checkbox" aria-label="Optional" checked={design.optional} onChange={(e) => set({ optional: e.target.checked })} /> optional
            </label>
            <label title={track ? 'Not in the journal until it is done or an event reveals it. It still counts.' : 'Not in the journal, and does not count until an event reveals it (PSDK rule).'}>
              <input
                type="checkbox"
                aria-label="Hidden"
                checked={objective.hiddenByDefault}
                onChange={(e) => api.change((quest) => void (quest.objectives[index].hiddenByDefault = e.target.checked))}
              />{' '}
              hidden
            </label>
          </Row>
          <Row label={'"Or" group'}>
            <CommitInput
              ariaLabel="Or group"
              placeholder="none"
              value={design.group ?? ''}
              style={{ width: 90 }}
              onCommit={(group) => set({ group: group.trim() || null })}
            />
            <span className="muted">objectives with the same word: one of them is enough</span>
          </Row>
          <EffectsFold title="When it is done" value={design.effects} onChange={(effects) => set({ effects })} data={data} />
        </>
      )}
    </div>
  );
};
