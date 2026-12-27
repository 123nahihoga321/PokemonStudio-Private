import React, { useEffect, useMemo, useState } from 'react';
import type { StudioSpeaker } from '@modelEntities/characterType';
import { LINE_KINDS, lineWordings, type StudioLine, type StudioLineKind, type StudioLineOwner } from '@modelEntities/line';
import { useLineApi } from '@hooks/useLineApi';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { ownerId } from '@utils/lines/lineEdits';
import { missingOwner } from '@utils/lines/lineUsage';
import { LINE_KIND_HINTS, LINE_KIND_LABELS, LineCard } from './LineCard';
import { useSituation } from './useSituation';
import { WhyPanel } from './WhyPanel';

const PLURALS: Record<StudioLineKind, string> = { talk: 'Talk', greeting: 'Greetings', bark: 'Barks' };
type Group = { owner: StudioLineOwner | null; lines: StudioLine[] };

/** Everything someone can say, grouped by who the lines belong to, with the Why? panel beside it */
export const LinesTab = ({ speaker: source, onOpenQuest, wanted }: { speaker: StudioSpeaker; onOpenQuest: (owner: StudioLineOwner) => void; /** a line another page asked to show */ wanted?: { key: number } }) => {
  const data = useWorldLogicData();
  const api = useLineApi(source, data);
  const { speaker } = api;
  const now = useSituation(speaker, data, api.quests);
  const [kind, setKind] = useState<StudioLineKind>('talk');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<number | undefined>();
  const [why, setWhy] = useState(true);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  const groups = useMemo(() => {
    const byOwner = new Map<string, Group>([['', { owner: null, lines: [] }]]);
    speaker.lines.forEach((line) => {
      if (line.kind !== kind) return;
      const id = ownerId(line.owner);
      const group = byOwner.get(id) ?? { owner: line.owner, lines: [] };
      group.lines.push(line);
      byOwner.set(id, group);
    });
    // their own first, then quest by quest in the order of its stages and endings
    const place = ({ owner }: Group) => {
      if (!owner) return -1;
      const info = data.questInfo[owner.quest];
      return 'stage' in owner ? (info?.stages.indexOf(owner.stage) ?? 0) : 1000 + (info?.endings.indexOf(owner.ending) ?? 0);
    };
    return [...byOwner.values()].sort((a, b) => (a.owner?.quest ?? '').localeCompare(b.owner?.quest ?? '') || place(a) - place(b));
  }, [speaker.lines, kind, data.questInfo]);
  const matches = (line: StudioLine) => {
    if (!words.length || line.key === open) return true;
    const text = lineWordings(line).map((wording) => api.text(wording.text)).join('\n').toLowerCase();
    return words.every((word) => text.includes(word));
  };

  const openLine = (key: number) => {
    const line = speaker.lines.find((l) => l.key === key);
    if (line) setKind(line.kind);
    setOpen(key);
    requestAnimationFrame(() => document.querySelector(`[data-line="${key}"]`)?.scrollIntoView?.({ block: 'nearest' }));
  };
  useEffect(() => {
    if (wanted) openLine(wanted.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  const add = (owner: StudioLineOwner | null) => {
    const key = api.add(kind, owner);
    if (key !== undefined) openLine(key);
  };
  const about = api.problems.filter((problem) => problem.key === undefined);

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: '8px 12px', alignItems: 'center', borderBottom: '1px solid var(--line)' }}>
          {LINE_KINDS.map((k) => (
            <button key={k} type="button" className="tab" disabled={k === kind} title={LINE_KIND_HINTS[k]} onClick={() => setKind(k)}>
              {PLURALS[k]} {speaker.lines.filter((line) => line.kind === k).length}
            </button>
          ))}
          <input aria-label="Search lines" placeholder="Search" value={query} style={{ width: 110, marginLeft: 'auto' }} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="primary" onClick={() => add(null)}>
            ＋ {LINE_KIND_LABELS[kind]}
          </button>
          {!why && (
            <button type="button" title="Try a situation and see what they would say" onClick={() => setWhy(true)}>
              Why?
            </button>
          )}
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 12px 12px' }}>
          <div className="muted" style={{ margin: '4px 0' }}>
            {LINE_KIND_HINTS[kind]} Each time, among the lines that fit: “always first” ones, then one never heard, then the others taking turns, then “only if nothing else fits”.
          </div>
          {about.map((problem) => (
            <div key={problem.text} className={problem.level === 'info' ? 'muted' : 'warn'}>
              {problem.level === 'info' ? 'ℹ' : '⚠'} {problem.text}
            </div>
          ))}
          {groups.map(({ owner, lines }) => {
            const shown = lines.filter(matches);
            const gone = missingOwner(owner, api.quests);
            if (owner && !shown.length) return null;
            return (
              <div key={ownerId(owner)}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
                  <strong className={gone ? 'warn' : undefined}>{owner ? `From ${data.ownerName(owner)}${gone ? ' (deleted)' : ''}` : `${api.name}'s own`}</strong>
                  {owner && !gone && (
                    <>
                      <button type="button" onClick={() => add(owner)}>
                        ＋
                      </button>
                      <button type="button" onClick={() => onOpenQuest(owner)}>
                        Open the quest
                      </button>
                    </>
                  )}
                </div>
                {!owner && !lines.length && <div className="muted">None yet. Write the first with ＋ {LINE_KIND_LABELS[kind]}.</div>}
                {shown.map((line) => {
                  const reason = now.shortReason(line);
                  return (
                    <LineCard
                      key={line.key}
                      api={api}
                      line={line}
                      open={open === line.key}
                      onToggle={() => setOpen(open === line.key ? undefined : line.key)}
                      onOpened={openLine}
                      mark={why ? { said: reason === undefined, text: reason ?? '' } : undefined}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {why && (
        <div style={{ width: 320, flex: 'none', overflowY: 'auto', borderLeft: '1px solid var(--line)', padding: 12 }}>
          <WhyPanel api={api} now={now} onOpen={openLine} onHide={() => setWhy(false)} />
        </div>
      )}
    </div>
  );
};
