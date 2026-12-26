import { useMemo } from 'react';
import { useGlobalState, type ProjectData, type ProjectText } from '@src/GlobalStateProvider';
import { walkConversationBlocks, type StudioConversationBlock } from '@modelEntities/conversation';
import { speakerCollection, speakerKey, speakerSymbol, type StudioSpeaker } from '@modelEntities/characterType';
import type { StudioLineOwner } from '@modelEntities/line';
import { QUEST_NAME_TEXT_ID } from '@modelEntities/quest';
import { buildWorldStateRows, type WorldStateRow } from '@utils/worldState/worldStateUtils';

/** What can be picked inside a quest: objectives in order (key: undefined for a quest older than milestone 4) */
export type QuestPickInfo = { objectives: { key?: string; label: string; counter: boolean }[]; stages: string[]; endings: string[] };

/** What memory questions can name (Habitat H1) */
export type MemoryNames = {
  /** everyone who has lines: characters, then background types ("@sailor") */
  speakers: { key: string; name: string }[];
  /** name shown in the game, else the symbol */
  speakerName: (key: string) => string;
  /** a quest's name in the default language, else its symbol */
  questName: (symbol: string) => string;
  /** "Old Rod › Find the rod", "Old Rod › ending returned" */
  ownerName: (owner: StudioLineOwner) => string;
  maps: { id: number; label: string }[];
  trainers: string[];
  conversations: string[];
  /** conversations, and scenes written in a line, that offer choices; read when asked for */
  choiceScenes: () => { id: string; label: string }[];
  /** lines of a speaker, read when asked for */
  lines: (speaker: string) => { key: number; text: string }[];
  /** options of a conversation, or of the scene written in a line ("tomas.4") */
  options: (subject: string) => { id: string; text: string }[];
};

/** What the condition and effect editors offer in their lists */
export type WorldLogicData = MemoryNames & {
  rows: WorldStateRow[];
  quests: string[];
  questInfo: Record<string, QuestPickInfo>;
  items: string[];
  creatures: string[];
};

type LogicSource = Pick<ProjectData, 'worldStates' | 'quests' | 'items' | 'pokemon'>;
type NameSource = Partial<Pick<ProjectData, 'characters' | 'characterTypes' | 'conversations' | 'maps' | 'trainers' | 'quests'>>;

const symbols = (entities: object | undefined) => Object.keys(entities ?? {}).filter((symbol) => symbol !== '__undef__').sort();

const buildLists = (projectData: LogicSource) => ({
  rows: buildWorldStateRows(projectData.worldStates ?? {}),
  quests: Object.keys(projectData.quests ?? {}).sort(),
  questInfo: Object.fromEntries(
    Object.entries(projectData.quests ?? {}).map(([symbol, quest]) => [
      symbol,
      {
        objectives: (quest.objectives ?? []).map((objective, i) => ({
          key: objective.verdia?.key,
          label: objective.verdia?.key ?? `objective ${i + 1}`,
          counter: objective.verdia?.track?.kind === 'count',
        })),
        stages: quest.verdia?.stages.map((stage) => stage.key) ?? [],
        endings: quest.verdia?.endings.map((ending) => ending.key) ?? [],
      },
    ]),
  ),
  items: symbols(projectData.items),
  creatures: symbols(projectData.pokemon),
});

/** Default-language text of a dialog file ('' when it does not exist) */
export const readText = (projectText: ProjectText | undefined, language: string, fileId: number, textId: number) => {
  const file = projectText?.[fileId];
  if (!file) return '';
  return file[textId + 1]?.[Math.max(0, file[0].indexOf(language))] ?? '';
};

export const buildMemoryNames = (source: NameSource, projectText: ProjectText | undefined, language: string): MemoryNames => {
  const text = (fileId: number, textId: number) => readText(projectText, language, fileId, textId);
  const find = (key: string): StudioSpeaker | undefined => source[speakerCollection(key)]?.[speakerSymbol(key)];
  const speakerName = (key: string) => {
    const speaker = find(key);
    return (speaker && text(speaker.csvFileId, 0).trim()) || key || '?';
  };
  const questName = (symbol: string) => {
    const quest = source.quests?.[symbol];
    return (quest && text(QUEST_NAME_TEXT_ID, quest.id).trim()) || symbol || '?';
  };
  const ownerName = (owner: StudioLineOwner) => {
    const design = source.quests?.[owner.quest]?.verdia;
    if ('ending' in owner) return `${questName(owner.quest)} › ending ${owner.ending}`;
    const name = design?.stages.find((stage) => stage.key === owner.stage)?.name;
    return `${questName(owner.quest)} › ${(design && typeof name === 'number' && text(design.textFile, name).trim()) || owner.stage}`;
  };
  const named = (speakers: StudioSpeaker[]) =>
    speakers.map((speaker) => ({ key: speakerKey(speaker), name: text(speaker.csvFileId, 0).trim() || speaker.dbSymbol })).sort((a, b) => a.name.localeCompare(b.name));
  const optionsOf = (blocks: StudioConversationBlock[], fileId: number) => {
    const options: { id: string; text: string }[] = [];
    walkConversationBlocks(blocks, (block) => block.kind === 'choice' && block.options.forEach((option) => options.push({ id: String(option.text), text: text(fileId, option.text) })));
    return options;
  };
  let scenes: { id: string; label: string }[] | undefined;
  return {
    choiceScenes: () => {
      if (scenes) return scenes;
      scenes = symbols(source.conversations).filter((symbol) => optionsOf(source.conversations?.[symbol].blocks ?? [], 0).length).map((id) => ({ id, label: id }));
      [...Object.values(source.characters ?? {}), ...Object.values(source.characterTypes ?? {})].forEach((speaker: StudioSpeaker) =>
        speaker.lines.forEach((line) => {
          if (!line.scene || !('blocks' in line.scene) || !optionsOf(line.scene.blocks, 0).length) return;
          const words = line.text === null ? '' : text(speaker.csvFileId, line.text).split('\n')[0].slice(0, 30);
          scenes?.push({ id: `${speakerKey(speaker)}.${line.key}`, label: `${speakerName(speakerKey(speaker))}: ${words || `line ${line.key}`}` });
        }),
      );
      return scenes;
    },
    speakers: [...named(Object.values(source.characters ?? {})), ...named(Object.values(source.characterTypes ?? {}))],
    speakerName,
    questName,
    ownerName,
    maps: Object.values(source.maps ?? {}).sort((a, b) => a.id - b.id).map((map) => ({ id: map.id, label: `${map.id} — ${map.dbSymbol}` })),
    trainers: symbols(source.trainers),
    conversations: symbols(source.conversations),
    lines: (key) => {
      const speaker = find(key);
      return speaker ? speaker.lines.map((line) => ({ key: line.key, text: line.text === null ? '(scene)' : text(speaker.csvFileId, line.text) })) : [];
    },
    options: (subject) => {
      const conversation = source.conversations?.[subject];
      if (conversation) return optionsOf(conversation.blocks, conversation.csvFileId);
      const dot = subject.lastIndexOf('.');
      const speaker = dot < 0 ? undefined : find(subject.slice(0, dot));
      const scene = speaker?.lines.find((line) => String(line.key) === subject.slice(dot + 1))?.scene;
      return speaker && scene && 'blocks' in scene ? optionsOf(scene.blocks, speaker.csvFileId) : [];
    },
  };
};

/** Editor lists from the open project (rebuilt only when that data changes) */
export const useWorldLogicData = (): WorldLogicData => {
  const [state] = useGlobalState();
  const { worldStates, quests, items, pokemon, characters, characterTypes, conversations, maps, trainers } = state.projectData;
  const language = state.projectConfig?.language_config?.defaultLanguage ?? 'en';
  const lists = useMemo(() => buildLists({ worldStates, quests, items, pokemon }), [worldStates, quests, items, pokemon]);
  const names = useMemo(
    () => buildMemoryNames({ characters, characterTypes, conversations, maps, trainers, quests }, state.projectText, language),
    [characters, characterTypes, conversations, maps, trainers, quests, state.projectText, language],
  );
  return useMemo(() => ({ ...lists, ...names }), [lists, names]);
};
