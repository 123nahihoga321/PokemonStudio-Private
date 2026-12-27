import { useMemo } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';
import { speakerKey, type StudioSpeaker } from '@modelEntities/characterType';
import type { StudioLine, StudioLineKind, StudioLineOwner } from '@modelEntities/line';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { addGift, addLine, duplicateLine, removeLine, updateLine, withBarkLines, type SpeakerEdit } from '@utils/lines/lineEdits';
import { lineProblems, type LineProblem } from '@utils/lines/lineProblems';
import { useDialogueData } from './useDialogueData';

/** Editing the lines of one character or background type; every call is one change of the project */
export const useLineApi = (source: StudioSpeaker, data: WorldLogicData) => {
  const [state] = useGlobalState();
  const dialogue = useDialogueData();
  const { quests, characters, conversations, maps, trainers } = state.projectData;
  const speaker = useMemo(() => withBarkLines(source), [source]);
  const key = speakerKey(speaker);
  const text = (id: number) => dialogue.text(speaker.csvFileId, id);
  const problems = useMemo(
    () => lineProblems(speaker, { data, quests: quests ?? {}, characters: characters ?? {}, conversations: conversations ?? {}, text, around: state.projectData }),
    // the words are in projectText
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [speaker, data, quests, characters, conversations, maps, trainers, state.projectText, state.textVersion],
  );
  const byLine = useMemo(() => {
    const map = new Map<number, LineProblem[]>();
    problems.forEach((problem) => problem.key !== undefined && map.set(problem.key, [...(map.get(problem.key) ?? []), problem]));
    return map;
  }, [problems]);
  const change = (edit: (speaker: StudioSpeaker) => { speaker: StudioSpeaker; texts?: [number, string][] } | undefined) => dialogue.changeSpeaker(key, edit);
  /** the edits below hand out a key that is known before the state changes, so the new line can be opened */
  const applied = (edit: (SpeakerEdit & { key: number }) | undefined) => {
    if (edit) change(() => edit);
    return edit?.key;
  };
  return {
    speaker,
    key,
    name: data.speakerName(key),
    data,
    quests: quests ?? {},
    characters: characters ?? {},
    conversations: conversations ?? {},
    /** what scenes can name */
    around: state.projectData,
    text,
    setText: (id: number, value: string) => dialogue.writeTexts(speaker.csvFileId, [[id, value]]),
    problems,
    problemsOf: (line: number) => byLine.get(line) ?? [],
    change,
    update: (line: number, patch: Partial<StudioLine>) => change((current) => ({ speaker: updateLine(current, line, patch) })),
    add: (kind: StudioLineKind, owner: StudioLineOwner | null = null) => applied(addLine(speaker, kind, owner)),
    addGift: () => applied(addGift(speaker)),
    duplicate: (line: number) => applied(duplicateLine(speaker, line, text)),
    remove: (line: number) => change((current) => ({ speaker: removeLine(current, line) })),
    makeReusable: (line: StudioLine, dbSymbol: string) => dialogue.makeSceneReusable(key, line, dbSymbol),
  };
};
export type LineApi = ReturnType<typeof useLineApi>;
