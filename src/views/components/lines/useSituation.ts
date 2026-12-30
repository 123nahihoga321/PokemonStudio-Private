import { useMemo, useState } from 'react';
import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import { LINE_KINDS, type StudioLine, type StudioLineKind } from '@modelEntities/line';
import type { StudioQuest } from '@modelEntities/quest';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { afterSaying, chooseLine, lineCondition, lineFacts, nextWording, NO_MARKS, type LineChoice, type LineMarks, type NotChosen } from '@utils/lines/chooseLine';
import { afterTalk, answerIn, collectFacts, conditionLeaves, whyFalse, withKnowledge, type FactValue, type Situation } from '@utils/lines/situation';

type Moment = { situation: Situation; marks: LineMarks; greeted: boolean; said: { kind: StudioLineKind; key: number; /** which wording */ text: number | null }[] };
const NEW_GAME: Moment = { situation: {}, marks: NO_MARKS, greeted: false, said: [] };

export const REASONS: Record<NotChosen, string> = {
  empty: 'nothing written',
  once: 'already said (only once)',
  daily: 'already said today',
  visit: 'already said this visit',
  when: 'its When is false',
  first: 'an “always first” line fits',
  unheard: 'one never heard comes first',
  turns: 'something else fits',
  facts: 'a more specific line fits',
  round: 'already said this round',
  last: 'it was said last time',
  own: 'their own words come first',
};

export const pickOne = (lines: StudioLine[]) => {
  let at = Math.random() * lines.reduce((sum, line) => sum + line.weight, 0);
  return lines.find((line) => (at -= line.weight) < 0) ?? lines[lines.length - 1];
};

/** A made-up moment of the game and what this speaker would say in it, by the game's own rules */
export const useSituation = (speaker: StudioSpeaker, data: WorldLogicData, quests: Record<string, StudioQuest>) => {
  const [moment, setMoment] = useState<Moment>(NEW_GAME);
  const facts = useMemo(() => collectFacts(speaker.lines.map(lineCondition), data, quests, speakerKey(speaker)), [speaker, data, quests]);
  const { situation, marks } = moment;
  const holds = useMemo(() => answerIn(situation, facts, data), [situation, facts, data]);
  const choices = useMemo(
    () =>
      Object.fromEntries(
        LINE_KINDS.map((kind) => [kind, chooseLine(speaker.lines.filter((line) => line.kind === kind), (line) => holds(lineCondition(line)), (line) => lineFacts(line, data), marks)]),
      ) as Record<StudioLineKind, LineChoice>,
    [speaker.lines, holds, marks, data],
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
    let next = marks;
    const say = (kind: StudioLineKind) => {
      const lines = speaker.lines.filter((line) => line.kind === kind);
      const choice = chooseLine(lines, (line) => holds(lineCondition(line)), (l) => lineFacts(l, data), next);
      if (!choice.best.length) return undefined;
      const line = pickOne(choice.best);
      const text = nextWording(line, next)?.text ?? null;
      next = afterSaying(next, lines.map((l) => l.key), choice, line);
      return { kind, key: line.key, text };
    };
    const said = [moment.greeted ? undefined : say('greeting'), say('talk')].filter((l) => l !== undefined);
    setMoment({
      situation: afterTalk(situation, facts, speakerKey(speaker), said.map((l) => l.key), data.hours),
      marks: next,
      greeted: true,
      said,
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
    set: (id: string, value: FactValue) => setMoment((current) => ({ ...current, situation: withKnowledge(current.situation, id, value) })),
    talk,
    /** what was said "today" becomes "before", what was counted today starts again */
    nextDay: () =>
      setMoment((current) => ({
        ...current,
        greeted: false,
        said: [],
        marks: { ...current.marks, visit: [], heard: Object.fromEntries(Object.keys(current.marks.heard).map((key) => [key, 'before' as const])) },
        situation: Object.fromEntries(Object.entries(current.situation).filter(([id]) => !id.endsWith('|0 days'))),
      })),
    comeBack: () => setMoment((current) => ({ ...current, greeted: false, said: [], marks: { ...current.marks, visit: [] } })),
    reset: () => setMoment(NEW_GAME),
    changed: moment !== NEW_GAME,
  };
};
export type SituationApi = ReturnType<typeof useSituation>;
