import React, { memo, useRef, useState } from 'react';
import { PAGE, type SceneActions } from '@hooks/useSceneEditing';
import type { MenuEntry } from '@utils/dialogue/stepLabels';
import { SpeakerMenu } from './SpeakerMenu';
import { StepMenu, type StepMenuKeys } from './StepMenu';
import { useWords } from './useWords';

type Props = {
  id: string;
  words: string;
  /** who says it, and whose colour the name has */
  speaker: string;
  tone: 'character' | 'player' | 'narrator' | 'name' | 'pokemon';
  /** the line right above is theirs too */
  same: boolean;
  /** emotion, condition, effects: small chips behind the words, separated by line breaks */
  notes: string;
  problem: string;
  /** not in the scene yet */
  empty: boolean;
  picked: boolean;
  /** its settings open below it: there is a button for them */
  gear: boolean;
  drop: '' | 'before' | 'after';
  act: SceneActions;
};

/** "Lyra", "Old man", "Captain O'Neill": what can stand before a colon and be a name */
const NAME = /^[\p{L}][\p{L}\p{M}\d'’.-]*(?: [\p{L}\d][\p{L}\p{M}\d'’.-]*){0,3}$/u;
const EMPTY_HINT = 'Write what is said, or / for anything else';

/** The cursor's way out of a field at its first and last row: to the field before or behind it on the page */
export const leaveByArrow = (e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
  const field = e.currentTarget;
  if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.shiftKey || e.ctrlKey || e.altKey) return;
  const before = field.selectionStart;
  const go = () => {
    // the browser has moved the cursor inside the field, or could not
    if (field.selectionStart !== before && !(field.selectionStart === 0 && before === 0)) return;
    const page = field.closest('[data-scene]');
    const fields = [...(page?.querySelectorAll<HTMLElement>('[data-words], [data-end]') ?? [])];
    const next = fields[fields.indexOf(field) + (e.key === 'ArrowUp' ? -1 : 1)];
    if (next?.hasAttribute('data-end')) next.click();
    else next?.focus();
  };
  requestAnimationFrame(go);
};

/** A line: a name and the words, as text on the page */
export const SceneLine = memo((props: Props) => {
  const { id, words: stored, speaker, tone, same, notes, problem, empty, picked, gear, drop, act } = props;
  const { words, type, take, forget } = useWords(id, stored, (value) => act.write(id, value), act);
  const row = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const menu = useRef<StepMenuKeys>(null);
  const touched = useRef(false);
  /** open: the menu of steps ("/"), the people, or the question who a new name is */
  const [open, setOpen] = useState<'steps' | 'people' | { name: string; rest: string } | undefined>();
  const asked = typeof open === 'object' ? open : undefined;

  /** for an edit that stores the words: leaving the field afterwards must not store them again */
  const hand = () => {
    touched.current = false;
    return take();
  };
  const change = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { value, selectionStart: caret } = e.target;
    touched.current = true;
    if (!words && value === '>') {
      forget();
      return act.answerHere(id);
    }
    const steps = value.startsWith('/') && (open === 'steps' || !words);
    if (steps !== (open === 'steps')) setOpen(steps ? 'steps' : undefined);
    if (steps) return type(value, false);
    // "Lyra: " typed at the start says who speaks
    const typedName = value.length === words.length + 1 && value[caret - 1] === ' ' && /^([^:\n]{1,40}?)(?: \(([a-z0-9_]+)\))?: $/.exec(value.slice(0, caret));
    if (typedName) {
      const [, name, emotion] = typedName;
      const known = act.someone(name);
      const rest = value.slice(caret);
      if (known) {
        act.setSpeaker(id, known);
        if (emotion && known.type === 'character' && !empty) act.update(id, (block) => (block.kind === 'line' ? { ...block, emotion } : block));
        type(rest);
        return act.focus(id, 'start');
      }
      if (NAME.test(name)) setOpen({ name, rest });
    } else if (asked && !value.startsWith(`${asked.name}:`)) setOpen(undefined);
    return type(value);
  };
  const introduce = (asCharacter: boolean) => {
    if (!asked) return;
    setOpen(undefined);
    type(words.slice(asked.name.length + 1).trimStart());
    act.introduce(id, asked.name, asCharacter);
    act.focus(id);
  };
  const pickStep = (entry: MenuEntry) => {
    setOpen(undefined);
    forget();
    const place = act.placeOf(id);
    if (place) act.insert(place, entry, id);
  };

  const keyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    const { selectionStart: start, selectionEnd: end } = e.currentTarget;
    if (open === 'steps' && menu.current?.key(e.key)) return e.preventDefault();
    if (e.ctrlKey || e.metaKey) return undefined;
    if (e.altKey) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return undefined;
      e.preventDefault();
      if (empty && !words.trim()) return undefined;
      act.flush();
      act.choose({ ids: [id], anchor: id });
      return act.move(e.key === 'ArrowUp' ? -1 : 1, { field: id, caret: start });
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (asked) return introduce(false);
      act.enter(id, hand(), start, end);
      return forget();
    }
    if (e.key === 'Tab' && !start && !end) {
      e.preventDefault();
      act.turn(id, e.shiftKey ? -1 : 1);
      return act.focus(id, 'start');
    }
    if (e.key === 'Backspace' && !start && !end) {
      if (words) {
        act.join(id, hand());
        return e.preventDefault();
      }
      e.preventDefault();
      const fields = [...(row.current?.closest('[data-scene]')?.querySelectorAll<HTMLElement>('[data-words]') ?? [])];
      const before = fields[fields.indexOf(e.currentTarget) - 1]?.dataset.words;
      forget();
      act.drop(id);
      return act.focus(before ?? PAGE);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (asked) return setOpen(undefined);
      if (!empty) act.choose({ ids: [id], anchor: id });
      return act.focus(PAGE);
    }
    return leaveByArrow(e);
  };

  return (
    <div
      ref={row}
      data-step={id}
      data-ids={id}
      className={`line ${tone}${same ? ' same' : ''}${picked ? ' picked' : ''}${problem ? ' wrong' : ''}${drop ? ` drop-${drop}` : ''}`}
      onMouseDown={(e) => {
        if (e.shiftKey && !row.current?.contains(document.activeElement)) {
          e.preventDefault();
          return act.extend(id);
        }
        // beside the words counts as the words
        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('say')) {
          e.preventDefault();
          area.current?.focus();
          area.current?.setSelectionRange(words.length, words.length);
        }
        return undefined;
      }}
      onBlur={(e) => {
        if (row.current?.contains(e.relatedTarget) || !document.hasFocus()) return;
        if (open === 'steps') forget();
        const value = open === 'steps' ? '' : take();
        setOpen(undefined);
        act.leave(id, value, touched.current && open !== 'steps');
        forget(); // the scene may keep them in another form: as two lines, as a heading
        touched.current = false;
      }}
    >
      <span
        className="handle"
        draggable={!empty}
        title="Drag to move it. Click to choose it, Shift and click for several"
        onClick={(e) => {
          if (empty || e.shiftKey) return;
          act.choose({ ids: [id], anchor: id });
          act.focus(PAGE);
        }}
      >
        ⋮⋮
      </span>
      <button type="button" tabIndex={-1} className="speaker" aria-label={`Who says it: ${speaker}`} title={`${speaker}. Click to change, or Tab at the start of the line`} onClick={() => setOpen(open === 'people' ? undefined : 'people')}>
        {speaker}
      </button>
      <div className="say">
        <textarea
          ref={area}
          rows={1}
          data-words={id}
          aria-label="Line text"
          className="words"
          placeholder={EMPTY_HINT}
          spellCheck
          value={words}
          onChange={change}
          onKeyDown={keyDown}
          onFocus={() => !empty && act.chooseLine(id)}
        />
        {notes &&
          notes.split('\n').map((note) => (
            <span key={note} className="note" title={note}>
              {note}
            </span>
          ))}
        {problem && words && (
          <span className="mark" title={problem}>
            ⚠
          </span>
        )}
      </div>
      {gear && !empty && (
        <button type="button" tabIndex={-1} className="gear" title="Emotion, when it is said, what it changes" onClick={() => act.choose({ ids: [id], anchor: id, open: true })}>
          ⚙
        </button>
      )}
      {asked && (
        <div className="ask" onMouseDown={(e) => e.preventDefault()}>
          Nobody is called “{asked.name}” yet:{' '}
          <button type="button" className="primary" onClick={() => introduce(false)}>
            Only a name (Enter)
          </button>{' '}
          <button type="button" onClick={() => introduce(true)}>
            New character
          </button>{' '}
          <button type="button" onClick={() => setOpen(undefined)}>
            It is what they say (Esc)
          </button>
        </div>
      )}
      {open === 'steps' && <StepMenu keys={menu} query={words.slice(1)} onPick={pickStep} onClose={() => (setOpen(undefined), forget())} />}
      {open === 'people' && (
        <SpeakerMenu
          onPick={(who) => {
            setOpen(undefined);
            act.setSpeaker(id, who);
            act.focus(id);
          }}
          onIntroduce={(name, asCharacter) => {
            setOpen(undefined);
            act.introduce(id, name, asCharacter);
            act.focus(id);
          }}
          onClose={() => setOpen(undefined)}
        />
      )}
    </div>
  );
});
SceneLine.displayName = 'SceneLine';
