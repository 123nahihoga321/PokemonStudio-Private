import React, { useMemo, useState } from 'react';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { situationWhen } from '@modelEntities/worldState';
import { useMemoryEdits } from '@hooks/useMemoryEdits';
import { situationProblem } from '@utils/memory/situations';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { askConfirm } from './askConfirm';
import { PickSelect } from './PickSelect';
import type { WorldLogicData } from './worldLogicData';

/** Which situation, with what is in it */
export const SituationSelect = ({ value, onChange, data, without = [] }: { value: number; onChange: (uid: number) => void; data: WorldLogicData; /** would lead back to themselves */ without?: number[] }) => {
  const options = useMemo(() => data.situations.filter(({ entry }) => !without.includes(entry.uid)).map(({ entry, name }) => ({ id: String(entry.uid), label: name })), [data.situations, without]);
  const row = data.row(value);
  return (
    <>
      <PickSelect label="Situation" required none="pick a situation…" options={options} value={row ? String(value) : ''} onChange={(id) => onChange(Number(id) || NO_SITUATION)} />
      {row ? (
        <span className="muted" title="Changed on World › Memory; everything that uses it follows">
          = {describeCondition(situationWhen(row.entry), data)}
        </span>
      ) : (
        !options.length && <span className="muted">There is none yet: build a When and give it a name.</span>
      )}
    </>
  );
};
/** Stands for "not picked yet": ids of situations are small numbers that are never used again */
export const NO_SITUATION = 999_999_999;

/** "Give this When a name": it becomes a situation, here and, if wanted, everywhere the same When was written */
export const SaveAsSituation = ({ condition, onSaved, data }: { condition: StudioCondition; onSaved: (uid: number) => void; data: WorldLogicData }) => {
  const { create, countSame, replaceSame } = useMemoryEdits();
  const [name, setName] = useState<string | null>(null);
  const problem = situationProblem(condition, data);
  const save = async () => {
    if (!name?.trim()) return;
    const others = countSame(condition) - 1; // this one is in the project too
    const { uid } = create({ kind: 'situation', name, when: condition });
    onSaved(uid);
    setName(null);
    if (others > 0 && (await askConfirm(`${others} other place${others === 1 ? ' has' : 's have'} exactly the same When. Use “${name.trim()}” there too?`, 'Use it there too'))) replaceSame(condition, uid);
  };
  if (name === null)
    return (
      <button type="button" title={problem ?? 'It gets a name and can be used in every When; change it once and everything follows'} disabled={!!problem} onClick={() => setName('')}>
        ◆ Save as a situation…
      </button>
    );
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      <input
        autoFocus
        aria-label="Name of the situation"
        placeholder="The harbour is under attack"
        value={name}
        style={{ width: 220 }}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
          if (e.key === 'Escape') setName(null);
        }}
      />
      <button type="button" className="primary" disabled={!name.trim()} onClick={() => void save()}>
        Save
      </button>
      <button type="button" onClick={() => setName(null)}>
        Cancel
      </button>
    </span>
  );
};
