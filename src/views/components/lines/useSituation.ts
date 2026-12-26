import { useMemo, useState } from 'react';
import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import { LINE_KINDS, type StudioLine, type StudioLineKind } from '@modelEntities/line';
import type { StudioQuest } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { chooseLine, lineCondition, type HeardMarks, type LineChoice, type NotChosen } from '@utils/lines/chooseLine';
import { afterTalk, answerIn, collectFacts, conditionLeaves, whyFalse, type FactValue, type Situation } from '@utils/lines/situation';

type Moment = { situation: Situation; heard: HeardMarks; last?: number; greeted: boolean; said: { kind: StudioLineKind; key: number }[] };
const NEW_GAME: Moment = { situation: {}, heard: {}, greeted: false, said: [] };

const REASONS: Record<NotChosen, string> = {
  empty: 'nothing written',
  once: 'already said (only once)',
  daily: 'already said today',
  when: 'its When is false',
  importance: 'something more important fits',
  facts: 'a line that checks more facts fits better',
  heard: 'said before, and another was never said',
  last: 'it was said last time',
};

const pickOne = (lines: StudioLine[]) => {
  let at = Math.random() * lines.reduce((sum, line) => sum + line.weight, 0);
  return lines.find((line) => (at -= line.weight) < 0) ?? lines[lines.length - 1];
};

/** A made-up moment of the game and what this speaker would say in it, by the game's own rules */
export const useSituation = (speaker: StudioSpeaker, data: WorldLogicData, quests: Record<string, StudioQuest>) => {
  const [moment, setMoment] = useState<Moment>(NEW_GAME);
  const facts = useMemo(() => collectFacts(speaker.lines.map(lineCondition), data, quests), [speaker.lines, data, quests]);
  const { situation, heard, last } = moment;
  const holds = useMemo(() => answerIn(situation, facts), [situation, facts]);
  const choices = useMemo(
    () =>
      Object.fromEntries(
        LINE_KINDS.map((kind) => [kind, chooseLine(speaker.lines.filter((line) => line.kind === kind), (line) => holds(lineCondition(line)), heard, last)]),
      ) as Record<StudioLineKind, LineChoice>,
    [speaker.lines, holds, heard, last],
  );

  /** why a line would not be said now; undefined when it would */
  const reason = (line: StudioLine): string | undefined => {
    const why = choices[line.kind].reasons.get(line.key);
    if (!why) return undefined;
    const details = why === 'when' ? whyFalse(lineCondition(line), holds, data) : [];
    return details.length ? details.join('; ') : REASONS[why];
  };

  /** the same for the line's own row, which already shows its When */
  const shortReason = (line: StudioLine): string | undefined => {
    const why = choices[line.kind].reasons.get(line.key);
    if (!why) return undefined;
    return why === 'when' && conditionLeaves(lineCondition(line)).length === 1 ? 'not now' : reason(line);
  };

  const talk = () => {
    const say = (kind: StudioLineKind, marks: HeardMarks, before: number | undefined) => {
      const { best } = chooseLine(speaker.lines.filter((line) => line.kind === kind), (line) => holds(lineCondition(line)), marks, before);
      return best.length ? pickOne(best) : undefined;
    };
    const greeting = moment.greeted ? undefined : say('greeting', heard, last);
    const marks: HeardMarks = greeting ? { ...heard, [greeting.key]: 'today' } : heard;
    const line = say('talk', marks, greeting?.key ?? last);
    const said = [greeting, line].filter((l): l is StudioLine => !!l);
    setMoment({
      situation: afterTalk(situation, facts, speakerKey(speaker), said.map((l) => l.key)),
      heard: line ? { ...marks, [line.key]: 'today' } : marks,
      last: line?.key ?? greeting?.key ?? last,
      greeted: true,
      said: said.map(({ kind, key }) => ({ kind, key })),
    });
  };

  return {
    facts,
    choices,
    reason,
    shortReason,
    said: moment.said,
    greeted: moment.greeted,
    value: (id: string): FactValue => situation[id] ?? facts.find((fact) => fact.id === id)?.start ?? false,
    set: (id: string, value: FactValue) => setMoment((current) => ({ ...current, situation: { ...current.situation, [id]: value } })),
    talk,
    /** what was said "today" becomes "before", what was counted today starts again */
    nextDay: () =>
      setMoment((current) => ({
        ...current,
        greeted: false,
        said: [],
        heard: Object.fromEntries(Object.keys(current.heard).map((key) => [key, 'before' as const])),
        situation: Object.fromEntries(Object.entries(current.situation).filter(([id]) => !id.endsWith('|0 days'))),
      })),
    comeBack: () => setMoment((current) => ({ ...current, greeted: false, said: [] })),
    reset: () => setMoment(NEW_GAME),
    changed: moment !== NEW_GAME,
  };
};
export type SituationApi = ReturnType<typeof useSituation>;
