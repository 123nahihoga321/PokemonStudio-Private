import React from 'react';
import { NEW_FACT, type StudioFact, type StudioFactText, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { EffectsFold, OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { PersonSelect } from '@components/worldLogic/FactFields';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { TextField, WorldSection } from '@components/worldLogic/WorldShell';
import type { MemoryEdits } from '@hooks/useMemoryEdits';

type Props = { entry: StudioWorldStateEntry; edits: MemoryEdits; data: WorldLogicData; text: (id: number | null) => string };

const withFact = (entry: StudioWorldStateEntry, patch: Partial<StudioFact>): StudioWorldStateEntry => ({ ...entry, fact: { ...(entry.fact ?? NEW_FACT), ...patch } });
const area = { width: '100%', boxSizing: 'border-box' as const };

/** Something the player can know: its words in the journal, what learning it does, who knows it anyway */
export const FactEditor = ({ entry, edits, data, text }: Props) => {
  const fact = entry.fact ?? NEW_FACT;
  const { show, knownBy } = fact;
  const change = (patch: Partial<StudioFact>) => edits.change(entry.uid, (current) => withFact(current, patch));
  const setShow = (patch: Partial<StudioFact['show']>) => edits.change(entry.uid, (current) => withFact(current, { show: { ...(current.fact ?? NEW_FACT).show, ...patch } }));
  const words = (word: StudioFactText, label: string, placeholder: string) => (
    <label style={{ display: 'block', margin: '6px 0' }}>
      <span className="muted">{label}</span>
      <TextField multiline ariaLabel={label} placeholder={placeholder} value={text(fact[word])} style={area} onCommit={(value) => edits.setText(entry.uid, fact[word], value, (current, id) => withFact(current, { [word]: id }))} />
    </label>
  );
  const hidden = show.see === 'never';
  const title = text(fact.title).trim() || entry.label || entry.key;
  return (
    <>
      <WorldSection title="In the journal" hint={hidden ? 'The game and every line can ask about it; the player never sees it written down.' : 'The player reads it in the journal, behind Y.'}>
        <Row label="Player sees it">
          <select aria-label="Player sees it" value={show.see} onChange={(e) => setShow({ see: e.target.value as typeof show.see, ...(e.target.value === 'when' && !show.when && { when: { all: [] } }) })}>
            <option value="always">once they know it</option>
            <option value="when">once they know it, while…</option>
            <option value="never">never</option>
          </select>
        </Row>
        {show.see === 'when' && <OptionalCondition label="While" none="" value={show.when ?? { all: [] }} data={data} onChange={(when) => (when ? setShow({ when }) : setShow({ see: 'always', when: null }))} />}
        {!hidden && (
          <>
            <Row label="Title">
              <TextField ariaLabel="Title in the journal" placeholder={entry.label || entry.key} value={text(fact.title)} style={{ width: 280 }} onCommit={(value) => edits.setText(entry.uid, fact.title, value, (current, id) => withFact(current, { title: id }))} />
            </Row>
            {words('heard', 'When the player hears it', 'The rebels meet at the old mill. {player} shows the player’s name.')}
            {words('confirmed', 'Once they know it is true, instead', 'Only if it should say something else then')}
            {words('refuted', 'Once they know it is false, instead', 'Only if it should say something else then')}
            <label>
              <input type="checkbox" checked={show.message} onChange={(e) => setShow({ message: e.target.checked })} /> short message in the corner when it is new
            </label>
            {show.message && (
              <div style={{ marginTop: 6 }}>
                <span aria-label="Example" style={{ background: '#fff', color: '#222', borderRadius: 4, padding: '2px 8px' }}>
                  New in your journal: {title}
                </span>
              </div>
            )}
          </>
        )}
      </WorldSection>
      <WorldSection title="When the player learns it, then" hint="Optional, once. “This person” is whoever told them.">
        <EffectsFold silent title="Then" value={entry.then ?? []} data={data} onChange={(then) => edits.change(entry.uid, (current) => ({ ...current, then }))} />
      </WorldSection>
      <WorldSection title="Who else knows it from the start" hint="Whoever tells it to the player, or is told by the player, knows it from then on. News does not travel by itself: a Then can make it known to someone.">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {knownBy.map((who) => (
            <button key={who} type="button" title="Does not know it" onClick={() => change({ knownBy: knownBy.filter((other) => other !== who) })}>
              {data.speakerName(who)} ✕
            </button>
          ))}
          <PersonSelect label="Who knows it" none={knownBy.length ? '＋ and…' : 'nobody (or…)'} value="" without={knownBy} data={data} onChange={(who) => who && change({ knownBy: [...knownBy, who] })} />
        </div>
      </WorldSection>
    </>
  );
};
