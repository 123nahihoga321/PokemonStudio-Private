import React from 'react';
import { NEW_MOMENT, type StudioMoment, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { Row } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { TextField, WorldSection } from '@components/worldLogic/WorldShell';
import type { MemoryEdits } from '@hooks/useMemoryEdits';
import { asLines, gameSentence, LINE_LETTERS, NOTED, strangeWords, withExamples, type StudioMomentKind, type StudioMomentSentence } from '@utils/memory/pokemonMoments';

type Text = (id: number | null) => string;
const withMoment = (entry: StudioWorldStateEntry, patch: Partial<StudioMoment>): StudioWorldStateEntry => ({ ...entry, moment: { ...(entry.moment ?? NEW_MOMENT), ...patch } });

/** The line as the page of the Pokémon shows it */
export const PageLine = ({ day, sentence }: { day: string; sentence: string }) => (
  <div aria-label="Example" style={{ display: 'inline-flex', gap: 12, background: '#fff', color: '#222', borderRadius: 4, padding: '4px 10px', fontFamily: 'monospace', fontSize: 13 }}>
    <span style={{ minWidth: 48 }}>{day}</span>
    <span>
      {asLines(withExamples(sentence)).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </span>
  </div>
);

const TooLong = ({ sentence }: { sentence: string }) =>
  asLines(withExamples(sentence)).length > 1 ? <div className="warn">Longer than about {LINE_LETTERS} letters: it takes a second line on the page.</div> : null;

/** Something a Pokémon can remember (P1.1): its sentence, and whether the player reads it */
export const MomentEditor = ({ entry, edits, text }: { entry: StudioWorldStateEntry; edits: MemoryEdits; text: Text }) => {
  const moment = entry.moment ?? NEW_MOMENT;
  const own = text(moment.text);
  const sentence = own.trim() || entry.label || entry.key;
  return (
    <WorldSection title="On its page" hint="Facts are what the player knows. Moments are what a Pokémon lived through. It remembers this once, when a Then says so: “It will remember this”, or “Give Pokémon” for something from before.">
      <Row label="Player reads it">
        <select aria-label="Player reads it" value={moment.see ? 'yes' : 'no'} onChange={(e) => edits.change(entry.uid, (current) => withMoment(current, { see: e.target.value === 'yes' }))}>
          <option value="yes">yes, in the life story of the Pokémon</option>
          <option value="no">no, only the game knows it</option>
        </select>
      </Row>
      {moment.see && (
        <>
          <Row label="Sentence">
            <TextField
              ariaLabel="Sentence on its page"
              placeholder={entry.label || entry.key}
              value={own}
              style={{ width: 340 }}
              onCommit={(value) => edits.setText(entry.uid, moment.text, value, (current, id) => withMoment(current, { text: id }))}
            />
          </Row>
          <PageLine day="Day 40" sentence={sentence} />
          <TooLong sentence={sentence} />
          <div className="muted" style={{ marginTop: 4 }}>
            About the Pokémon, short: “Was there the night the camp burned”. {'{it}'} is its name.
          </div>
        </>
      )}
    </WorldSection>
  );
};

/** What the game notes by itself: each kind on or off, with its sentences */
export const GameMoments = ({ edits, text, language }: { edits: MemoryEdits; text: Text; language: string }) => {
  const { off, texts, long } = edits.moments;
  const toggle = (kind: StudioMomentKind, on: boolean) => edits.setMoments({ off: on ? off.filter((one) => one !== kind) : [...off, kind] });
  const own = (sentence: StudioMomentSentence) => text(texts[sentence] ?? null);
  return (
    <div style={{ padding: 16, overflowY: 'auto', flex: 1, minWidth: 0 }} data-memory="noted">
      <h3 style={{ marginTop: 0 }}>What the game notes by itself</h3>
      <div className="muted" style={{ maxWidth: 620 }}>
        Every Pokémon of the player has a life story: one page more in its summary, one press to the left of the first. The game fills it with what is told here, in order of time; 24 lines are kept. Ordinary battles are only counted, and the
        player never sees the counts. Write your own words over a sentence to change it; empty is the game’s own.
      </div>
      {NOTED.map(({ kind, title, when, sentences }) => {
        const on = !kind || !off.includes(kind);
        return (
          <WorldSection key={title} title={title}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
              {kind && <input type="checkbox" aria-label={`Note: ${title}`} checked={on} onChange={(e) => toggle(kind, e.target.checked)} />}
              <span className="muted">{when}</span>
            </div>
            {on && kind === 'back' && (
              <Row label="A long time">
                <NumberField label="Days in a box" value={long} min={1} max={999} onChange={(days) => edits.setMoments({ long: days ?? 1 })} /> <span className="muted">days of the game</span>
              </Row>
            )}
            {on &&
              sentences.map(([sentence, about]) => {
                const words = own(sentence);
                const strange = strangeWords(sentence, words);
                return (
                  <div key={sentence}>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0' }}>
                      <span className="muted" style={{ width: 250, flex: 'none' }}>
                        {about || 'Sentence'}
                      </span>
                      <TextField ariaLabel={`Sentence: ${sentence}`} placeholder={gameSentence(sentence, language)} value={words} style={{ width: 340 }} onCommit={(value) => edits.setMomentText(sentence, value)} />
                    </label>
                    {words.trim() && <PageLine day="Day 40" sentence={words} />}
                    {strange.length > 0 && <div className="warn">{strange.map((word) => `{${word}}`).join(', ')} is not known in this sentence.</div>}
                    {words.trim() && <TooLong sentence={words} />}
                  </div>
                );
              })}
          </WorldSection>
        );
      })}
    </div>
  );
};
