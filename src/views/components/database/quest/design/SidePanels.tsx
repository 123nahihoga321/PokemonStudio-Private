import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { QUEST_DESIGN_CATEGORIES, type StudioQuestDesign, type StudioQuestEnding } from '@modelEntities/quest';
import type { StudioWorldStateType } from '@modelEntities/worldState';
import { SymbolInput, NumberField } from '@components/worldLogic/fields';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { TextField, WorldSection } from '@components/worldLogic/WorldShell';
import { OwnedLines } from '@components/lines/OwnedLines';
import type { QuestDesignApi } from '@hooks/useQuestDesign';
import { useWorldStates } from '@hooks/useWorldStates';
import { addTurnInStage, removeEnding } from '@utils/quests/questDesign';
import { createStateGroup, createWorldStateEntry, uniqueKey, WorldStateIdAllocator } from '@utils/worldState/worldStateUtils';
import { EffectsFold, OptionalCondition, RewardList, Row, TimeLimitField } from './designFields';

const CATEGORY_LABELS: Record<(typeof QUEST_DESIGN_CATEGORIES)[number], string> = { main: 'Main', side: 'Side', character: 'Character', faction: 'Faction' };

type PanelProps = { api: QuestDesignApi; data: WorldLogicData };

/** The whole quest: who gives it, how it starts, what it gives, whether it repeats */
export const SetupPanel = ({ api, data, characters, onSelect }: PanelProps & { characters: string[]; onSelect: (node: string) => void }) => {
  const { quest } = api;
  const design = quest.verdia;
  const set = (patch: Partial<StudioQuestDesign>) => api.change((draft) => void Object.assign(draft.verdia, patch));
  return (
    <>
      <h3>The quest</h3>
      <WorldSection title="Who and what">
        <Row label="Kind">
          <select aria-label="Category" value={design.category} onChange={(e) => set({ category: e.target.value as StudioQuestDesign['category'] })}>
            {QUEST_DESIGN_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          <span className="muted">Main quests have their own journal tab, the others share one.</span>
        </Row>
        <Row label="Given by">
          <SymbolInput label="Giver" list={characters} optional value={design.giver} onChange={(giver) => set({ giver })} />
          <span className="muted">shown in the journal; “this character” in its effects</span>
        </Row>
        <Row label="Turned in to">
          <SymbolInput label="Turn-in" list={characters} optional value={design.turnIn} onChange={(turnIn) => set({ turnIn })} />
          {design.turnIn && (
            <button
              onClick={() => {
                api.change((draft) => addTurnInStage(draft));
                onSelect('start');
              }}
            >
              ＋ Last stage: talk to {design.turnIn}
            </button>
          )}
        </Row>
      </WorldSection>

      <WorldSection title="How it starts" hint="Quests it requires are set in the Quest graph.">
        <Row label="Started by">
          <select aria-label="Started by" value={design.start} onChange={(e) => set({ start: e.target.value as StudioQuestDesign['start'] })}>
            <option value="by_event">an event or a conversation</option>
            <option value="when_available">itself, as soon as it is available</option>
          </select>
        </Row>
        <OptionalCondition label="Available when" none="Available once its required quests are finished." value={design.availableWhen} data={data} onChange={(availableWhen) => set({ availableWhen })} />
        <EffectsFold title="When it starts" value={design.outcomes.start} data={data} onChange={(start) => set({ outcomes: { ...design.outcomes, start } })} />
        <Row label="Repeatable">
          <input type="checkbox" aria-label="Repeatable" checked={!!design.repeatable} onChange={(e) => set({ repeatable: e.target.checked ? { max: 0 } : null })} />
          {design.repeatable && (
            <>
              <NumberField label="Times" value={design.repeatable.max} min={0} onChange={(max) => set({ repeatable: { max: max ?? 0 } })} />
              <span className="muted">times in all (0 = no limit)</span>
            </>
          )}
        </Row>
      </WorldSection>

      <WorldSection title="Rewards of every ending" hint="Money, items and Pokémon with an icon are in the Quest tab. Changes here are hidden from the player unless shown.">
        <Row label="Given">
          <select aria-label="Rewards given" value={design.rewards} onChange={(e) => set({ rewards: e.target.value as StudioQuestDesign['rewards'] })}>
            <option value="on_finish">automatically when it finishes</option>
            <option value="by_event">by an event (effect “give rewards”)</option>
          </select>
        </Row>
        <RewardList
          value={design.outcomes.finish}
          data={data}
          text={api.text}
          onChange={(finish) => set({ outcomes: { ...design.outcomes, finish } })}
          onLabel={(i, label) => api.setText(design.outcomes.finish[i].label, label, (draft, id) => void (draft.verdia.outcomes.finish[i].label = id))}
        />
      </WorldSection>
      <QuestValues symbol={quest.dbSymbol} data={data} />
    </>
  );
};

/** World state each quest has a copy of (scope "quest") */
const QuestValues = ({ symbol, data }: { symbol: string; data: WorldLogicData }) => {
  const { groups, ids, update } = useWorldStates();
  const [name, setName] = useState('');
  const [type, setType] = useState<StudioWorldStateType>('number');
  const rows = data.rows.filter((row) => row.entry.scope === 'quest');
  const add = () => {
    if (!name.trim()) return;
    const allocator = new WorldStateIdAllocator(ids);
    const group = groups.quests ?? { ...createStateGroup(groups, 'quests'), description: 'Values every quest has its own copy of' };
    const entry = { ...createWorldStateEntry(allocator, uniqueKey(group, name), type, 'quest'), owner: { kind: 'quest' as const, dbSymbol: symbol } };
    update({ changed: { [group.dbSymbol]: { ...group, entries: [...group.entries, entry] } }, ids: allocator.ids });
    setName('');
  };
  return (
    <WorldSection title="Values of its own" hint="Counted separately for each quest; “this quest” in its conditions and effects.">
      <div className="muted">{rows.length ? rows.map((row) => row.fullName).join(', ') : 'None yet.'}</div>
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
        <input aria-label="New value" placeholder="e.g. lies_told" value={name} style={{ flex: 1 }} onChange={(e) => setName(e.target.value)} />
        <select aria-label="New value type" value={type} onChange={(e) => setType(e.target.value as StudioWorldStateType)}>
          <option value="number">number</option>
          <option value="flag">on / off</option>
          <option value="text">text</option>
        </select>
        <button onClick={add}>＋ Value</button>
      </div>
    </WorldSection>
  );
};

/** One way the quest can finish */
export const EndingPanel = ({ api, data, ending, onSelect }: PanelProps & { ending: StudioQuestEnding; onSelect: (node: string) => void }) => {
  const find = (draft: QuestDesignApi['quest']) => draft.verdia.endings.find((e) => e.key === ending.key);
  const owner = useMemo(() => ({ quest: api.quest.dbSymbol, ending: ending.key }), [api.quest.dbSymbol, ending.key]);
  const single = api.quest.verdia.endings.length <= 1;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>Ending</h3>
        <code>{ending.key}</code>
        <button
          className="danger"
          style={{ marginLeft: 'auto' }}
          disabled={single}
          title={single ? 'A quest has at least one ending' : 'Delete the ending'}
          onClick={() => {
            void askConfirm(`Delete ending "${ending.key}"? Rules that lead to it are removed.`).then((ok) => {
              if (!ok) return;
              api.change((draft) => removeEnding(draft, ending.key));
              onSelect('start');
            });
          }}
        >
          Delete
        </button>
      </div>
      <div className="muted">Events, conversations and event states can ask whether the quest “finished with ending {ending.key}”.</div>
      <WorldSection title="Journal" hint="Shown once the quest is finished this way.">
        <TextField
          multiline
          value={api.text(ending.journal)}
          placeholder="How it ended (empty = the last stage's text)"
          onCommit={(value) =>
            api.setText(ending.journal, value, (draft, id) => {
              const target = find(draft);
              if (target) target.journal = id;
            })
          }
        />
      </WorldSection>
      <OwnedLines
        title="Lines after this ending"
        hint="Said any time after the quest finished this way, before their other lines."
        owner={owner}
        data={data}
        suggested={api.quest.verdia.giver}
        onBeforeAdd={() => !api.source.verdia && api.change(() => undefined)}
      />
      <WorldSection title="Rewards of this ending" hint="Given after the common ones. Hidden from the player unless shown; shown ones appear once the quest is finished.">
        <RewardList
          value={ending.rewards}
          data={data}
          text={api.text}
          onChange={(rewards) =>
            api.change((draft) => {
              const target = find(draft);
              if (target) target.rewards = rewards;
            })
          }
          onLabel={(i, label) =>
            api.setText(ending.rewards[i].label, label, (draft, id) => {
              const target = find(draft)?.rewards[i];
              if (target) target.label = id;
            })
          }
        />
      </WorldSection>
    </>
  );
};

/** What makes the whole quest fail, at any stage */
export const FailPanel = ({ api, data }: PanelProps) => {
  const design = api.quest.verdia;
  const set = (patch: Partial<StudioQuestDesign>) => api.change((draft) => void Object.assign(draft.verdia, patch));
  return (
    <>
      <h3>Failing the quest</h3>
      <WorldSection title="At any stage, it fails" hint="A stage can also fail on its own and lead somewhere else: see the stage.">
        <OptionalCondition label="When" none="No condition." value={design.failWhen} data={data} onChange={(failWhen) => set({ failWhen })} />
        <Row label="Time limit">
          <TimeLimitField value={design.timeLimit} from="its start" onChange={(timeLimit) => set({ timeLimit })} />
        </Row>
      </WorldSection>
      <WorldSection title="When it has failed">
        <EffectsFold title="Effects" value={design.outcomes.fail} data={data} onChange={(fail) => set({ outcomes: { ...design.outcomes, fail } })} />
      </WorldSection>
    </>
  );
};
