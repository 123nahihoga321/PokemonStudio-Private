import React, { useMemo, useState } from 'react';
import {
  CHARACTER_DESCRIPTION_TEXT_ID,
  CHARACTER_NAME_TEXT_ID,
  CHARACTER_VALIDATOR,
  SUGGESTED_EMOTIONS,
  type StudioCharacter,
  type StudioCharacterBark,
  type StudioCharacterPortrait,
} from '@modelEntities/character';
import { walkConversationBlocks } from '@modelEntities/conversation';
import { ALWAYS } from '@modelEntities/worldLogic';
import { useDialogueData } from '@hooks/useDialogueData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { CommitInput, TextField, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';

const SYMBOL = /^[a-z_][a-z0-9_]*$/;
/** PSDK message colours by index (name box); 0 is the window's default */
const NAME_COLORS = ['default', 'blue', 'red', 'green', 'cyan', 'magenta', 'yellow', 'gray', 'white'];

const newCharacter = (id: number, dbSymbol: string, csvFileId: number): StudioCharacter => CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId });

const Characters = () => {
  const { characters, conversations, selectedCharacter, save, remove, select, allocate, text, writeTexts } = useDialogueData();
  const [query, setQuery] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [status, setStatus] = useState('');
  const list = useMemo(() => Object.values(characters).sort((a, b) => a.dbSymbol.localeCompare(b.dbSymbol)), [characters]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return list;
    return list.filter((c) => {
      const hay = `${c.dbSymbol} ${text(c.csvFileId, CHARACTER_NAME_TEXT_ID)} ${c.tags.join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, query]);
  const character = characters[selectedCharacter] ?? list[0];

  const create = () => {
    const symbol = newSymbol.trim().toLowerCase();
    if (!SYMBOL.test(symbol)) return setStatus('Type an id first: lowercase letters, digits and _ (e.g. lyra)');
    if (characters[symbol]) return setStatus(`${symbol} already exists`);
    const { id, csvFileId } = allocate('characters', symbol);
    const name = symbol.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
    save('characters', newCharacter(id, symbol, csvFileId), [
      [CHARACTER_NAME_TEXT_ID, name],
      [CHARACTER_DESCRIPTION_TEXT_ID, ''],
    ], true);
    setNewSymbol('');
    setStatus(`${symbol} created (texts in dialog file ${csvFileId}). Remember to save.`);
    return undefined;
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 280, borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <input placeholder="Search id, name or tag" aria-label="Search characters" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input
            placeholder="new id, e.g. lyra"
            aria-label="New character id"
            value={newSymbol}
            style={{ flex: 1 }}
            onChange={(e) => setNewSymbol(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && create()}
          />
          <button className="primary" onClick={create}>
            ＋ Character
          </button>
        </div>
        <div className="muted">{status || `${list.length} characters`}</div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <VirtualList
            items={shown}
            rowHeight={26}
            height="100%"
            getKey={(c) => c.dbSymbol}
            scrollToIndex={shown.findIndex((c) => c.dbSymbol === character?.dbSymbol)}
            renderRow={(c) => (
              <div
                role="button"
                onClick={() => select('characters', c.dbSymbol)}
                style={{
                  cursor: 'pointer',
                  padding: '4px 6px',
                  borderRadius: 6,
                  background: c.dbSymbol === character?.dbSymbol ? 'var(--primary-soft)' : undefined,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {text(c.csvFileId, CHARACTER_NAME_TEXT_ID) || c.dbSymbol} <span className="muted">{c.dbSymbol}</span>
              </div>
            )}
          />
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        {character ? (
          <CharacterEditor
            key={character.dbSymbol}
            character={character}
            text={(id) => text(character.csvFileId, id)}
            onChange={(next, texts) => save('characters', next, texts)}
            onText={(id, value) => writeTexts(character.csvFileId, [[id, value]])}
            onDelete={() => {
              if (window.confirm(`Delete ${character.dbSymbol} and its texts? Events and conversations that use it will show a problem.`))
                remove('characters', character.dbSymbol);
            }}
            usedBy={usageOf(character.dbSymbol, conversations)}
          />
        ) : (
          <div className="muted">No character yet. Type an id on the left and press ＋ Character.</div>
        )}
      </div>
    </div>
  );
};

/** Events and conversations that use a character */
const usageOf = (symbol: string, conversations: ReturnType<typeof useDialogueData>['conversations']) =>
  Object.values(conversations)
    .filter((c) => {
      if (c.character === symbol) return true;
      let found = false;
      walkConversationBlocks(c.blocks, (block) => {
        if (block.kind === 'line' && block.speaker.type === 'character' && block.speaker.character === symbol) found = true;
      });
      return found;
    })
    .map((c) => c.dbSymbol);

type EditorProps = {
  character: StudioCharacter;
  text: (id: number) => string;
  onChange: (next: StudioCharacter, texts?: [number, string][]) => void;
  onText: (id: number, value: string) => void;
  onDelete: () => void;
  usedBy: string[];
};

const CharacterEditor = ({ character, text, onChange, onText, onDelete, usedBy }: EditorProps) => {
  const [state] = useGlobalState();
  const data = useWorldLogicData();
  const set = (patch: Partial<StudioCharacter>) => onChange({ ...character, ...patch });
  const events = useMemo(
    () =>
      Object.values(state.projectData.events ?? {})
        .filter((e) => 'character' in e && e.character === character.dbSymbol)
        .map((e) => e.dbSymbol),
    [state.projectData.events, character.dbSymbol],
  );
  const maps = useMemo(() => Object.values(state.projectData.maps ?? {}).sort((a, b) => a.id - b.id), [state.projectData.maps]);
  const emotions = character.portraits.map((p) => p.emotion);
  const duplicate = emotions.filter((e, i) => emotions.indexOf(e) !== i);

  const setPortrait = (index: number, patch: Partial<StudioCharacterPortrait>) =>
    set({ portraits: character.portraits.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  const addPortrait = () => {
    const free = [...SUGGESTED_EMOTIONS].find((e) => !emotions.includes(e)) ?? '';
    set({ portraits: [...character.portraits, { emotion: free, image: '', side: 'left', mirror: false }] });
  };
  const setBark = (index: number, patch: Partial<StudioCharacterBark>) => set({ barks: character.barks.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
  const addBark = () =>
    onChange({ ...character, barks: [...character.barks, { text: character.nextTextId, weight: 1, cooldown: 10 }], nextTextId: character.nextTextId + 1 }, [
      [character.nextTextId, ''],
    ]);
  const [openBark, setOpenBark] = useState<number | undefined>();

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>{text(CHARACTER_NAME_TEXT_ID) || character.dbSymbol}</h3>
        <code>{character.dbSymbol}</code>
        <span className="muted">dialog file {character.csvFileId}</span>
        <button className="danger" style={{ marginLeft: 'auto' }} onClick={onDelete}>
          Delete
        </button>
      </div>
      <WorldSection title="Who" hint="The name shows in the message box; both texts are translated like any dialog file.">
        <Row label="Name">
          <TextField value={text(CHARACTER_NAME_TEXT_ID)} placeholder="Name" onCommit={(v) => onText(CHARACTER_NAME_TEXT_ID, v)} style={{ flex: 1 }} />
        </Row>
        <Row label="Description">
          <TextField multiline value={text(CHARACTER_DESCRIPTION_TEXT_ID)} placeholder="Description" onCommit={(v) => onText(CHARACTER_DESCRIPTION_TEXT_ID, v)} />
        </Row>
        <Row label="Tags">
          <CommitInput
            ariaLabel="Tags"
            value={character.tags.join(', ')}
            placeholder="verdale, main"
            style={{ flex: 1 }}
            onCommit={(v) => set({ tags: v.split(',').map((t) => t.trim()).filter(Boolean) })}
          />
        </Row>
        <Row label="Name colour">
          <select aria-label="Name colour" value={character.nameColor} onChange={(e) => set({ nameColor: Number(e.target.value) })}>
            {NAME_COLORS.map((name, i) => (
              <option key={name} value={i}>
                {i} — {name}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Home map">
          <select aria-label="Home map" value={character.homeMap} onChange={(e) => set({ homeMap: Number(e.target.value) })}>
            <option value={0}>none</option>
            {maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.dbSymbol}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Notes">
          <CommitInput ariaLabel="Notes" value={character.notes} placeholder="For the team; not shown in game" style={{ flex: 1 }} onCommit={(v) => set({ notes: v })} />
        </Row>
      </WorldSection>

      <WorldSection title="Look" hint="Events that are this character use this sprite unless their state sets one.">
        <Row label="Sprite">
          <ProjectFileField label="Sprite" folder="graphics/characters" extensions={['.png']} value={character.sprite} onChange={(sprite) => set({ sprite })} />
        </Row>
      </WorldSection>

      <WorldSection
        title={`Portraits (${character.portraits.length})`}
        hint="One per emotion, from graphics/battlers. A line asking for a missing emotion shows the neutral portrait, else none."
      >
        {character.portraits.map((p, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
            <input
              aria-label="Emotion"
              list="verdia-emotions"
              value={p.emotion}
              style={{ width: 120, borderColor: duplicate.includes(p.emotion) || !/^[a-z0-9_]*$/.test(p.emotion) ? 'var(--warning)' : undefined }}
              onChange={(e) => setPortrait(i, { emotion: e.target.value.trim().toLowerCase() })}
            />
            <ProjectFileField label="Portrait" folder="graphics/battlers" extensions={['.png']} value={p.image} onChange={(image) => setPortrait(i, { image })} />
            <select aria-label="Side" value={p.side} onChange={(e) => setPortrait(i, { side: e.target.value as 'left' | 'right' })}>
              <option value="left">left</option>
              <option value="right">right</option>
            </select>
            <label title="Mirror the image">
              <input type="checkbox" checked={p.mirror} onChange={(e) => setPortrait(i, { mirror: e.target.checked })} /> mirror
            </label>
            <button title="Remove portrait" onClick={() => set({ portraits: character.portraits.filter((_, j) => j !== i) })}>
              ✕
            </button>
          </div>
        ))}
        <datalist id="verdia-emotions">
          {SUGGESTED_EMOTIONS.map((e) => (
            <option key={e} value={e} />
          ))}
        </datalist>
        {duplicate.length > 0 && <div className="warn">⚠ Emotion used twice: {[...new Set(duplicate)].join(', ')} (the first one is used)</div>}
        {character.portraits.length > 0 && !emotions.includes('neutral') && (
          <div className="warn">⚠ No neutral portrait: lines without an emotion show no portrait.</div>
        )}
        <button onClick={addPortrait}>＋ Portrait</button>
      </WorldSection>

      <WorldSection title="Voice" hint="A short sound played as letters appear. Players can turn it down or off in the options (Voice sounds).">
        <Row label="Sound">
          <ProjectFileField
            label="Voice sound"
            folder="audio/se"
            extensions={['.ogg', '.wav', '.mp3']}
            value={character.voice.sound}
            onChange={(sound) => set({ voice: { ...character.voice, sound } })}
          />
        </Row>
        <Row label="Volume">
          <NumberInput label="Volume" min={0} max={100} value={character.voice.volume} onChange={(v) => set({ voice: { ...character.voice, volume: v } })} />
        </Row>
        <Row label="Pitch">
          <NumberInput label="Pitch" min={50} max={150} value={character.voice.pitch} onChange={(v) => set({ voice: { ...character.voice, pitch: v } })} />
        </Row>
      </WorldSection>

      <WorldSection title={`Barks (${character.barks.length})`} hint="Short lines over the character's head when the player walks by. Never during messages, events or battles.">
        <Row label="Distance">
          <NumberInput label="Bark distance" min={1} max={15} value={character.barkDistance} onChange={(v) => set({ barkDistance: v })} />
          <span className="muted">tiles from the player</span>
        </Row>
        {character.barks.map((bark, i) => (
          <div key={bark.text} style={{ background: 'var(--card)', borderRadius: 8, padding: 6, margin: '6px 0' }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <TextField value={text(bark.text)} placeholder="What they say" onCommit={(v) => onText(bark.text, v)} style={{ flex: 1 }} />
              <span className="muted">weight</span>
              <NumberInput label="Weight" min={1} max={100} value={bark.weight} onChange={(v) => setBark(i, { weight: v })} />
              <span className="muted">every</span>
              <NumberInput label="Cooldown" min={1} max={3600} value={bark.cooldown} onChange={(v) => setBark(i, { cooldown: v })} />
              <span className="muted">s</span>
              <button onClick={() => setOpenBark(openBark === i ? undefined : i)}>{bark.condition ? 'When…' : '＋ When'}</button>
              <button title="Remove bark" onClick={() => set({ barks: character.barks.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>
            {!text(bark.text).trim() && <div className="warn">⚠ Empty line</div>}
            {bark.condition && openBark !== i && <div className="muted">When {describeCondition(bark.condition, data)}</div>}
            {openBark === i && (
              <div style={{ marginTop: 6 }}>
                <ConditionEditor value={bark.condition ?? ALWAYS} onChange={(condition) => setBark(i, { condition })} data={data} />
                {bark.condition && <button onClick={() => setBark(i, { condition: undefined })}>Always (remove the condition)</button>}
              </div>
            )}
          </div>
        ))}
        <button onClick={addBark}>＋ Bark</button>
      </WorldSection>

      <WorldSection title="Used by">
        <div className="muted">Events: {events.length ? events.join(', ') : 'none'}</div>
        <div className="muted">Conversations: {usedBy.length ? usedBy.join(', ') : 'none'}</div>
      </WorldSection>
    </>
  );
};

/** Number saved when the field is left, clamped to its range */
const NumberInput = ({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange: (v: number) => void }) => (
  <CommitInput
    type="number"
    ariaLabel={label}
    title={`${label} (${min}–${max})`}
    value={String(value)}
    style={{ width: 70 }}
    onCommit={(text) => {
      const n = Number(text);
      if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
    }}
  />
);

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
    <span className="muted" style={{ width: 100, flex: 'none' }}>
      {label}
    </span>
    {children}
  </div>
);

export const CharactersPage = () => (
  <WorldShell>
    <WorldBoundary title="Characters">
      <Characters />
    </WorldBoundary>
  </WorldShell>
);
