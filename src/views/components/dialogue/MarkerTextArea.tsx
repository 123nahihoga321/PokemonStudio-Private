import React, { useRef, useState } from 'react';

const TEXT_VARIABLES = ['{player}', '{money}', '{state:…}', '{item:…}', '{pokemon:…}', '{character:…}', '{chosen}', '{chosen:species}', '{named:…}'];
const ABOUT: Record<string, string> = { '{chosen}': 'The name of the Pokémon the When found, or the player chose', '{chosen:species}': 'The species of the Pokémon the When found, or the player chose', '{named:…}': 'How the Pokémon with this name in the story is called now, for example {named:growlithe} (World › Memory › Pokémon)' };
const keep = (e: React.MouseEvent) => e.preventDefault(); // the text keeps its focus and selection

/** Buttons for PSDK's text markers and variables; they never take the focus from the text */
export const TextMarkers = ({ onInsert }: { onInsert: (before: string, after?: string) => void }) => (
  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
    <button type="button" onMouseDown={keep} onClick={() => onInsert('\\s[b]', '\\s[r]')} title="Bold">
      <b>B</b>
    </button>
    <button type="button" onMouseDown={keep} onClick={() => onInsert('\\s[i]', '\\s[r]')} title="Italic">
      <i>I</i>
    </button>
    {[1, 2, 3, 4, 5, 6].map((n) => (
      <button type="button" key={n} onMouseDown={keep} onClick={() => onInsert(`\\c[${n}]`, '\\c[0]')} title={`Colour ${n}`}>
        c{n}
      </button>
    ))}
    <button type="button" onMouseDown={keep} onClick={() => onInsert('[WAIT 30]')} title="Pause half a second">
      pause
    </button>
    <button type="button" onMouseDown={keep} onClick={() => onInsert('\\spd[1]', '\\spd[0]')} title="Slow text">
      slow
    </button>
    {TEXT_VARIABLES.map((variable) => (
      <button type="button" key={variable} onMouseDown={keep} onClick={() => onInsert(variable)} title={ABOUT[variable] ?? 'Replaced in the game'}>
        {variable}
      </button>
    ))}
  </div>
);

/** The words of a line card with the buttons below while one writes */
export const MarkerTextArea = ({ value, onCommit, placeholder = "What is said. {player} shows the player's name." }: { value: string; onCommit: (v: string) => void; placeholder?: string }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const current = draft ?? value;
  const wrap = (before: string, after = '') => {
    const area = ref.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const next = current.slice(0, start) + before + current.slice(start, end) + after + current.slice(end);
    setDraft(next);
    requestAnimationFrame(() => area.setSelectionRange(start + before.length, end + before.length));
  };
  return (
    <div style={{ marginTop: 4 }}>
      <textarea
        ref={ref}
        aria-label="Line text"
        rows={2}
        placeholder={placeholder}
        value={current}
        onFocus={() => setFocused(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setFocused(false);
          if (draft !== null && draft !== value) onCommit(draft);
          setDraft(null);
        }}
      />
      {focused && <TextMarkers onInsert={wrap} />}
    </div>
  );
};
