import { useMemo, useState } from 'react';
import type { StudioSpeaker } from '@modelEntities/characterType';
import { LINE_KINDS, type StudioLine, type StudioLineKind } from '@modelEntities/line';
import { pickOne, REASONS } from '@components/lines/useSituation';
import { afterSaying, chooseFrom, lineCondition, lineFacts, nextWording, NO_MARKS, type LineMarks, type SourceChoice } from '@utils/lines/chooseLine';
import { afterTalk, whyFalse } from '@utils/lines/situation';
import type { MapView } from './useMapView';

type Moment = { marks: LineMarks[]; last?: { from: number; key: number }; greeted: boolean; said: { from: number; key: number; /** which wording */ text: number | null }[] };

/**
 * Talking to someone on the map view, by the game's own rules and in the page's "As if" situation: what they would say now
 * and why not the other lines. sources: whose lines they say, their own first.
 */
export const useTalk = (view: MapView, sources: StudioSpeaker[], talkedTo: string) => {
  const [moment, setMoment] = useState<Moment>({ marks: [], greeted: false, said: [] });
  const { holds, data } = view;
  const marksOf = (marks: LineMarks[], from: number) => marks[from] ?? NO_MARKS;
  const choose = (kind: StudioLineKind, marks: LineMarks[], last: Moment['last']): SourceChoice =>
    chooseFrom(sources.map((source, from) => ({ lines: source.lines.filter((line) => line.kind === kind), holds: (line) => holds(lineCondition(line)), facts: (line) => lineFacts(line, data), marks: marksOf(marks, from) })), last);
  const choices = useMemo(
    () => Object.fromEntries(LINE_KINDS.map((kind) => [kind, choose(kind, moment.marks, moment.last)])) as Record<StudioLineKind, SourceChoice>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sources, holds, moment],
  );

  const talk = () => {
    let { marks, last } = moment;
    const said: Moment['said'] = [];
    const say = (kind: StudioLineKind) => {
      const choice = choose(kind, marks, last);
      if (!choice.best.length) return;
      const line = pickOne(choice.best);
      const text = nextWording(line, marksOf(marks, choice.from))?.text ?? null;
      marks = sources.map((source, from) => {
        const keys = source.lines.filter((l) => l.kind === kind).map((l) => l.key);
        const own = marksOf(marks, from);
        if (from === choice.from) return afterSaying(own, keys, choice, line);
        return choice.newRound ? { ...own, round: own.round.filter((key) => !keys.includes(key)) } : own;
      });
      last = { from: choice.from, key: line.key };
      said.push({ ...last, text });
    };
    if (!moment.greeted) say('greeting');
    say('talk');
    setMoment({ marks, last, greeted: true, said });
    if (talkedTo) view.setSituation(afterTalk(view.situation, view.facts.all, talkedTo, said.filter(({ from }) => from === sources.length - 1).map(({ key }) => key), view.data.hours));
  };

  return {
    talk,
    said: moment.said.flatMap(({ from, key, text }) => {
      const line = sources[from]?.lines.find((l) => l.key === key);
      return line ? [{ from, line, text }] : [];
    }),
    talked: moment.said.length > 0 || moment.greeted,
    reset: () => setMoment({ marks: [], greeted: false, said: [] }),
    /** why a line would not be said now; undefined when it can be */
    reason: (from: number, line: StudioLine): string | undefined => {
      const why = choices[line.kind].reasons[from]?.get(line.key);
      if (!why) return undefined;
      const details = why === 'when' ? whyFalse(lineCondition(line), holds, data) : [];
      return details.length ? details.join('; ') : REASONS[why];
    },
  };
};
export type Talk = ReturnType<typeof useTalk>;
