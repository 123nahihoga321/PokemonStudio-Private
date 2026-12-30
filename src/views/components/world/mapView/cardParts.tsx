import React, { useEffect, useState } from 'react';
import type { StudioSpeaker } from '@modelEntities/characterType';
import type { StudioEventStateMovement } from '@modelEntities/event/event';
import type { StudioDirection } from '@modelEntities/eventPlacements';
import { LINE_KINDS, type StudioLineKind } from '@modelEntities/line';
import { unknownRouteWords } from '@modelEntities/event/worldCommands/worldCommands';
import { LINE_KIND_HINTS, LINE_KIND_LABELS, LineCard } from '@components/lines/LineCard';
import { Fold } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { useLineApi } from '@hooks/useLineApi';
import type { MapProblem } from '@utils/map/mapProblems';
import type { MapView } from './useMapView';
import type { Talk } from './useTalk';

export const Part = ({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) => (
  <section aria-label={title} style={{ background: 'var(--panel)', borderRadius: 10, padding: 10, marginBottom: 8 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
      <h3 style={{ margin: 0, flex: 1 }}>{title}</h3>
      {extra}
    </div>
    {children}
  </section>
);

export const Problems = ({ problems, onPick }: { problems: MapProblem[]; onPick?: (id: string) => void }) => (
  <>
    {problems.map(({ id, text, level }, i) => (
      <div key={`${id}${i}`} className={level === 'info' ? 'muted' : 'warn'} role={onPick ? 'button' : undefined} style={{ margin: '3px 0', cursor: onPick ? 'pointer' : undefined }} onClick={() => onPick?.(id)}>
        {level === 'info' ? 'ℹ' : '⚠'} {text}
      </div>
    ))}
  </>
);

const FACES: [StudioDirection, string, string][] = [
  [4, '←', 'left'],
  [8, '↑', 'up'],
  [2, '↓', 'down'],
  [6, '→', 'right'],
];
export const Facing = ({ value, onChange }: { value: number; onChange: (direction: StudioDirection) => void }) => (
  <span role="group" aria-label="Facing" style={{ display: 'inline-flex', gap: 2 }}>
    {FACES.map(([direction, arrow, label]) => (
      <button key={direction} type="button" aria-label={`Face ${label}`} aria-pressed={value === direction} className={value === direction ? 'primary' : undefined} style={{ padding: '3px 8px' }} onClick={() => onChange(direction)}>
        {arrow}
      </button>
    ))}
  </span>
);

export const STILL: StudioEventStateMovement = { moveType: 0, moveSpeed: 3, moveFrequency: 3, route: '', walkAnime: true, stepAnime: false, directionFix: false, through: false, alwaysOnTop: false };
const LOOK_AROUND = 'face_random, wait 60';
export type Way = 'still' | 'look' | 'wander' | 'route' | 'toward';
/** M2's movement in five words. What people do since H3.1 is beside it: WhatTheyDo.tsx */
export const WAYS: [Way, string, Partial<StudioEventStateMovement>][] = [
  ['still', 'stands', { moveType: 0, route: '' }],
  ['look', 'stands and looks around', { moveType: 3, route: LOOK_AROUND }],
  ['wander', 'wanders, anywhere', { moveType: 1, route: '' }],
  ['route', 'walks a route in words', { moveType: 3, route: '' }],
  ['toward', 'walks toward the player', { moveType: 2, route: '' }],
];
export const wayOf = (moves: StudioEventStateMovement | null): Way =>
  !moves ? 'still' : moves.moveType === 1 ? 'wander' : moves.moveType === 2 ? 'toward' : moves.moveType === 3 ? (moves.route === LOOK_AROUND ? 'look' : 'route') : 'still';
type MovementProps = { value: StudioEventStateMovement; onChange: (value: StudioEventStateMovement) => void };

/** Words of a route, speed and how often */
export const MovementDetails = ({ way, value, onChange }: MovementProps & { way: Way }) => {
  const set = (change: Partial<StudioEventStateMovement>) => onChange({ ...value, ...change });
  const unknown = unknownRouteWords(value.route);
  if (way === 'still') return null;
  return (
    <>
      {way === 'route' && (
        <>
          <CommitInput ariaLabel="Route" placeholder="left 2, wait 30, right 2" value={value.route} style={{ width: '100%', marginTop: 4, boxSizing: 'border-box' }} onCommit={(route) => set({ route })} />
          {unknown.length > 0 && <div className="warn">Unknown words: {unknown.join(', ')}</div>}
        </>
      )}
      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
        <label className="muted">
          speed <NumberField label="Speed" value={value.moveSpeed} min={1} max={6} onChange={(moveSpeed) => set({ moveSpeed: moveSpeed ?? 3 })} />
        </label>
        <label className="muted">
          how often <NumberField label="Frequency" value={value.moveFrequency} min={1} max={6} onChange={(moveFrequency) => set({ moveFrequency: moveFrequency ?? 3 })} />
        </label>
      </div>
    </>
  );
};

export const MovementMore = ({ value, onChange }: MovementProps) => (
  <Fold title="More" summary={[value.stepAnime && 'animates standing', value.directionFix && 'keeps its direction', value.through && 'walk through', value.alwaysOnTop && 'always on top'].filter(Boolean).join(', ')}>
    {(
      [
        ['walkAnime', 'walking animation'],
        ['stepAnime', 'animates standing'],
        ['directionFix', 'keeps its direction'],
        ['through', 'the player can walk through'],
        ['alwaysOnTop', 'always on top'],
      ] as const
    ).map(([key, label]) => (
      <label key={key} style={{ display: 'block' }}>
        <input type="checkbox" checked={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.checked })} /> {label}
      </label>
    ))}
  </Fold>
);

/** The lines of one file, as cards: someone's own words, or what everyone of their type says */
export const LinesOf = ({ view, speaker, title, hint, talk, from, folded, onlyTalk, request }: { view: MapView; speaker: StudioSpeaker; title: string; hint?: string; talk: Talk; from: number; folded?: boolean; onlyTalk?: boolean; /** a line to open, picked elsewhere on the card */ request?: { key: number } }) => {
  const api = useLineApi(speaker, view.data);
  const [open, setOpen] = useState<number | undefined>(() => (api.speaker.lines.length === 1 && api.speaker.klass === 'PlacedPerson' && !api.text(api.speaker.lines[0].text ?? 0) ? api.speaker.lines[0].key : undefined));
  const [shown, setShown] = useState(!folded);
  const [kind, setKind] = useState<StudioLineKind>('talk');
  useEffect(() => {
    if (!request) return;
    setShown(true);
    setOpen(request.key);
  }, [request]);
  const add = (next: StudioLineKind) => {
    setShown(true);
    const key = api.add(next);
    if (key !== undefined) setOpen(key);
  };
  const lines = [...api.speaker.lines].sort((a, b) => LINE_KINDS.indexOf(a.kind) - LINE_KINDS.indexOf(b.kind));
  return (
    <div data-lines={api.key} style={{ marginBottom: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" aria-expanded={shown} style={{ flex: 1, textAlign: 'left' }} onClick={() => setShown(!shown)}>
          {shown ? '▾' : '▸'} {title} <span className="muted">({lines.length})</span>
        </button>
        {!onlyTalk && (
          <select aria-label={`Kind of new line: ${title}`} title={LINE_KIND_HINTS[kind]} value={kind} onChange={(e) => setKind(e.target.value as StudioLineKind)}>
            {LINE_KINDS.map((k) => (
              <option key={k} value={k}>
                {LINE_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="primary" aria-label={`Add a line: ${title}`} onClick={() => add(onlyTalk ? 'talk' : kind)}>
          ＋
        </button>
      </div>
      {shown && hint && <div className="muted" style={{ margin: '4px 0' }}>{hint}</div>}
      {shown &&
        lines.map((line) => {
          const reason = talk.reason(from, line);
          return (
            <div key={line.key} style={{ position: 'relative' }}>
              {line.kind !== 'talk' && <span className="muted" style={{ fontSize: 11 }}>{LINE_KIND_LABELS[line.kind]}</span>}
              <LineCard api={api} line={line} open={open === line.key} onToggle={() => setOpen(open === line.key ? undefined : line.key)} onOpened={setOpen} mark={{ said: reason === undefined, text: reason ?? '' }} />
            </div>
          );
        })}
    </div>
  );
};

/** Press to hear them, in the situation of "As if" */
export const TryTalk = ({ talk, name, words }: { talk: Talk; name: string; words: (from: number, text: number | null) => string }) => (
  <div style={{ marginBottom: 6 }}>
    <button type="button" title="What they would say now, by the game's rules. Nothing here changes the project." onClick={talk.talk}>
      💬 Talk to {name}
    </button>{' '}
    {talk.talked && (
      <button type="button" onClick={talk.reset}>
        Start over
      </button>
    )}
    {talk.talked && (
      <div aria-label="They said" style={{ background: 'var(--field)', borderRadius: 8, padding: 8, marginTop: 4, whiteSpace: 'pre-wrap' }}>
        {talk.said.length ? talk.said.map(({ from, line, text }, i) => <div key={i}>{words(from, text) || '(scene)'}{line.scene && <span className="muted"> ▶ then a scene plays</span>}</div>) : <span className="muted">They say nothing.</span>}
      </div>
    )}
  </div>
);
