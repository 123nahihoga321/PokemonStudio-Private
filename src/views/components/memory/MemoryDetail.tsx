import React, { useMemo } from 'react';
import {
  situationWhen, WORLD_STATE_REF_KINDS, type StudioStateGroup, type StudioWorldStateEntry, type StudioWorldStateRefKind, type StudioWorldStateScope, type StudioWorldStateType,
} from '@modelEntities/worldState';
import { NEW_METER, stateGroupNamespace, toWorldStateKey } from '@modelEntities/worldState';
import { EffectsFold, Fold, Row } from '@components/database/quest/design/designFields';
import { ScenePick } from '@components/dialogue/ScenePick';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { StateValueInput } from '@components/worldLogic/fields';
import { NobodyChosen } from '@components/worldLogic/PokemonQuestion';
import { KIND_NAMES, memoryMark } from '@components/worldLogic/StatePicker';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { CommitInput, WorldSection } from '@components/worldLogic/WorldShell';
import type { MemoryEdits } from '@hooks/useMemoryEdits';
import type { MemoryProblem } from '@utils/memory/memoryProblems';
import { leadsTo } from '@utils/memory/situations';
import type { MemoryUse } from '@utils/quests/questUsage';
import { assignStorage, changeEntryType, uniqueKey, type WorldStateIdAllocator, type WorldStateRow } from '@utils/worldState/worldStateUtils';
import { FactEditor } from './FactEditor';
import { MeterEditor } from './MeterEditor';
import { MomentEditor } from './MomentEditor';
import { NamedEditor } from './NamedEditor';
import { UsedBy } from './UsedBy';

const KEPT: Record<StudioWorldStateScope, string> = { global: 'once for the game', character: 'for each character', map: 'for each map', quest: 'for each quest', event: 'for each event', pokemon: 'for each Pokémon of the player' };
const TYPES: Exclude<StudioWorldStateType, 'situation' | 'fact' | 'moment' | 'named'>[] = ['flag', 'number', 'choice', 'text', 'reference'];
const TYPE_NAMES: Record<string, string> = { ...KIND_NAMES, reference: 'a reference (item, Pokémon…)' };

const whole = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text.trim()) : undefined);
/** The starting value stays inside the limits */
const withLimit = (entry: StudioWorldStateEntry, which: 'min' | 'max', value: number | undefined): StudioWorldStateEntry => {
  const next = { ...entry, [which]: value };
  if (value === undefined) delete next[which];
  if (next.min !== undefined && next.max !== undefined && next.min > next.max) next[which === 'min' ? 'max' : 'min'] = value;
  next.default = Math.min(next.max ?? Infinity, Math.max(next.min ?? -Infinity, Number(next.default)));
  return next;
};
/** What is kept for each Pokémon does not change by itself each day (P1.2) */
const withScope = (entry: StudioWorldStateEntry, scope: StudioWorldStateScope, allocator: WorldStateIdAllocator) =>
  assignStorage({ ...entry, scope, ...(scope === 'pokemon' && entry.meter && { meter: { ...entry.meter, daily: null, show: { ...entry.meter.show, who: [] } } }) }, allocator);
const storage = (entry: StudioWorldStateEntry) =>
  entry.switchId !== undefined ? `switch ${entry.switchId}` : entry.variableId !== undefined ? `variable ${entry.variableId}` : entry.type === 'situation' ? 'nothing: it follows from its When' : entry.type === 'named' ? 'the game: the Pokémon itself' : entry.type === 'moment' ? 'each Pokémon that lived through it' : entry.scope === 'pokemon' ? 'each Pokémon itself: it goes with it into a box and through evolution' : 'a value of its own in the save';

type Props = {
  row: WorldStateRow;
  groups: Record<string, StudioStateGroup>;
  data: WorldLogicData;
  edits: MemoryEdits;
  uses: MemoryUse[];
  problems: MemoryProblem[];
  text: (id: number | null) => string;
  onDeleted: () => void;
};

/** Everything about one thing in Memory */
export const MemoryDetail = (props: Props) => {
  const { row, groups, data, edits, uses, problems, onDeleted } = props;
  const { entry, group } = row;
  const isMeter = !!entry.meter;
  const change = (patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry) => edits.change(entry.uid, patch);
  const remove = async () => {
    const count = uses.length;
    if (await askConfirm(`Delete “${row.name}”?${count ? ` It is used in ${count} place${count === 1 ? '' : 's'}: ${count === 1 ? 'a question about it is' : 'questions about it are'} false then, and changes do nothing.` : ''}`)) {
      edits.remove(entry.uid);
      onDeleted();
    }
  };
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1, minWidth: 0 }} data-memory={entry.uid}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 18 }}>{memoryMark(entry)}</span>
        <CommitInput ariaLabel="Name" value={row.entry.label ?? entry.key} style={{ fontSize: 17, fontWeight: 600, flex: 1 }} onCommit={(label) => label.trim() && change((e) => ({ ...e, label: label.trim() }))} />
        <span className="muted">{isMeter ? 'meter' : TYPE_NAMES[entry.type]}</span>
      </div>
      <CommitInput ariaLabel="Note" placeholder="Note for yourself" value={entry.description} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 10 }} onCommit={(description) => change((e) => ({ ...e, description }))} />
      {problems.map((problem) => (
        <div key={problem.text} className={problem.level === 'warning' ? 'warn' : 'muted'} style={{ marginBottom: 4 }}>
          {problem.level === 'warning' ? '⚠' : 'ℹ'} {problem.text}
        </div>
      ))}
      {entry.type === 'situation' ? <Situation {...props} /> : entry.type === 'fact' ? <FactEditor entry={entry} edits={edits} data={data} text={props.text} /> : entry.type === 'named' ? <NamedEditor entry={entry} edits={edits} /> : entry.type === 'moment' ? <MomentEditor entry={entry} edits={edits} text={props.text} /> : <Value {...props} />}
      {isMeter && <MeterEditor entry={entry} edits={edits} data={data} uses={uses} text={props.text} />}
      <UsedBy uses={uses} data={data} situation={entry.type === 'situation'} />
      <Fold title="Details" summary={`${stateGroupNamespace(group)} · ${storage(entry)}`}>
        <Row label="Folder">
          <CommitInput
            ariaLabel="Folder"
            value={group.path || group.dbSymbol}
            title="folder, or folder/sub_folder; a new name makes a new folder"
            onCommit={(text) => {
              const folder = text.split('/').map((part) => part.trim()).filter(Boolean).map((part) => toWorldStateKey(part)).join('/');
              if (folder) edits.move(entry.uid, folder);
            }}
          />
          <span className="muted">Moving it changes its name in scripts, nothing else.</span>
        </Row>
        <Row label="In scripts">
          <code>{row.fullName}</code>
          <CommitInput
            ariaLabel="Key"
            value={entry.key}
            onCommit={(text) => {
              const own = groups[group.dbSymbol];
              const key = uniqueKey({ entries: own.entries.filter((e) => e.uid !== entry.uid) }, toWorldStateKey(text));
              change((e) => ({ ...e, key }));
            }}
          />
          <span className="muted">in texts: {entry.type === 'named' ? `{named:${entry.key}}` : `{state:${row.fullName}}`}</span>
        </Row>
        <Row label="Kept in">
          <span>{storage(entry)}</span>
          <span className="muted">number {entry.uid}, never used again</span>
        </Row>
        <Row label="Tags">
          <CommitInput
            ariaLabel="Tags"
            placeholder="comma separated"
            value={entry.tags.join(', ')}
            onCommit={(text) => change((e) => ({ ...e, tags: [...new Set(text.split(',').map((tag) => toWorldStateKey(tag)).filter((tag) => tag !== 'unnamed'))] }))}
          />
        </Row>
      </Fold>
      <button type="button" className="danger" style={{ marginTop: 8 }} onClick={() => void remove()}>
        Delete
      </button>
    </div>
  );
};

/** Kind, whose it is, where it starts and its limits */
const Value = ({ row: { entry }, edits, uses }: Props) => {
  const change = (patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry) => edits.change(entry.uid, patch);
  const limit = (which: 'min' | 'max', placeholder: string) => (
    <CommitInput
      ariaLabel={which === 'min' ? 'Lowest' : 'Highest'}
      placeholder={placeholder}
      style={{ width: 80 }}
      value={entry[which] === undefined ? '' : String(entry[which])}
      onCommit={(text) => {
        const value = whole(text);
        if (value !== undefined || !text.trim()) change((e) => withLimit(e, which, value));
      }}
    />
  );
  const setType = async (type: StudioWorldStateType) => {
    if (uses.length && !(await askConfirm(`It is used in ${uses.length} place${uses.length === 1 ? '' : 's'} as ${TYPE_NAMES[entry.type]}. Those questions and changes have to be made again. Change it?`, 'Change it'))) return;
    edits.change(entry.uid, (e, _, allocator) => changeEntryType(e, type, allocator));
  };
  return (
    <WorldSection title={entry.meter ? 'Number' : 'Value'}>
      {!entry.meter && (
        <Row label="Kind">
          <select aria-label="Kind" value={entry.type} onChange={(e) => void setType(e.target.value as StudioWorldStateType)}>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_NAMES[type]}
              </option>
            ))}
          </select>
          {entry.type === 'number' && (
            <button type="button" title="Named ranges, a change per day, something the player can see" onClick={() => change((e) => ({ ...e, meter: NEW_METER }))}>
              ◐ Make it a meter
            </button>
          )}
        </Row>
      )}
      <Row label="Kept">
        <select aria-label="Kept" value={entry.scope} onChange={(e) => edits.change(entry.uid, (current, _, allocator) => withScope(current, e.target.value as StudioWorldStateScope, allocator))}>
          {(Object.keys(KEPT) as StudioWorldStateScope[]).filter((scope) => scope !== 'event' || entry.scope === 'event').map((scope) => (
            <option key={scope} value={scope}>
              {KEPT[scope]}
            </option>
          ))}
        </select>
        {entry.scope !== 'global' && <span className="muted">{entry.scope === 'pokemon' ? 'made once, every Pokémon has its own; ask about it with “A Pokémon…”' : `made once, every ${entry.scope} has its own`}</span>}
      </Row>
      {entry.type === 'number' && (
        <Row label="From">
          {limit('min', 'no limit')} to {limit('max', 'no limit')}
        </Row>
      )}
      {entry.type === 'choice' && (
        <Row label="Choices">
          <CommitInput
            ariaLabel="Choices"
            placeholder="calm, angry, sad"
            title="Comma separated. They are kept by position: add new ones at the end"
            style={{ flex: 1, minWidth: 200 }}
            value={(entry.choices ?? []).join(', ')}
            onCommit={(text) => {
              const choices = text.split(',').map((choice) => choice.trim()).filter(Boolean);
              if (choices.length) change((e) => ({ ...e, choices, default: Math.min(Number(e.default), choices.length - 1) }));
            }}
          />
        </Row>
      )}
      {entry.type === 'reference' && (
        <Row label="To">
          <select aria-label="Refers to" value={entry.refKind} onChange={(e) => change((current) => ({ ...current, refKind: e.target.value as StudioWorldStateRefKind }))}>
            {WORLD_STATE_REF_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </Row>
      )}
      <Row label="Starts as">
        <StateValueInput
          entry={entry}
          value={entry.default}
          onChange={(value) => !Array.isArray(value) && change((e) => ({ ...e, default: e.type === 'choice' ? Math.max(0, (e.choices ?? []).indexOf(String(value))) : value }))}
        />
      </Row>
      {entry.meter && !entry.meter.bands.length && !entry.meter.daily && entry.meter.show.see === 'never' && (
        <button
          type="button"
          onClick={() =>
            change((e) => {
              const { meter: _, ...plain } = e;
              return plain;
            })
          }
        >
          Back to a plain number
        </button>
      )}
    </WorldSection>
  );
};

const Situation = ({ row: { entry }, edits, data }: Props) => {
  const change = (patch: (entry: StudioWorldStateEntry) => StudioWorldStateEntry) => edits.change(entry.uid, patch);
  // neither itself nor what is built from it
  const circle = useMemo(() => data.situations.filter((other) => other.entry.uid === entry.uid || leadsTo(situationWhen(other.entry), entry.uid, data)).map((other) => other.entry.uid), [data, entry.uid]);
  return (
    <>
      <WorldSection title="It is true when" hint="The same for everyone: no luck, and no “this character”.">
        <NobodyChosen.Provider value>
          <ConditionEditor value={situationWhen(entry)} onChange={(when) => change((e) => ({ ...e, when }))} data={data} unnamed without={circle} />
        </NobodyChosen.Provider>
      </WorldSection>
      <WorldSection title="When it becomes true, then" hint="Optional. No person, quest or place is needed: the game watches it by itself.">
        <EffectsFold silent title="Then" value={entry.then ?? []} data={data} onChange={(then) => change((e) => ({ ...e, then }))} />
        <Row label="Play">
          <ScenePick
            none="no scene"
            value={entry.scene ?? ''}
            options={data.conversations}
            suggested={entry.key}
            onChange={(scene) =>
              change(({ scene: _, ...plain }) => ({ ...plain, ...(scene && { scene }) }))
            }
          />
          {entry.scene && <span className="muted">at the next quiet moment: no message, no battle, the player stands still</span>}
        </Row>
        {(!!entry.then?.length || !!entry.scene) && (
          <select aria-label="How often" value={entry.repeat ?? 'once'} onChange={(e) => change((current) => ({ ...current, repeat: e.target.value as 'once' | 'every' }))}>
            <option value="once">only the first time</option>
            <option value="every">every time it becomes true</option>
          </select>
        )}
      </WorldSection>
    </>
  );
};
