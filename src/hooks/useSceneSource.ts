import { useMemo } from 'react';
import { getUntrackedObject } from 'react-tracked';
import type { StudioCharacter } from '@modelEntities/character';
import { speakerCollection, speakerSymbol } from '@modelEntities/characterType';
import type { StudioConversation } from '@modelEntities/conversation';
import { isPlacedKey, splitPlacedKey, type StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { StudioLine } from '@modelEntities/line';
import { pageHistory } from '@components/graph/graphKeys';
import { readText, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { conversationProblems } from '@utils/dialogue/conversationProblems';
import { sceneAsConversation, withScene } from '@utils/lines/lineEdits';
import { readSpeaker, useDialogueData } from './useDialogueData';
import { useGraphHistory, type HistoryCollection } from './useGraphHistory';
import type { LineApi } from './useLineApi';
import { keepCounters, restoredFile } from './useMapHistory';
import type { SceneSource } from './useSceneEditing';

/**
 * The project itself instead of react-tracked's proxy of it. The proxy notes what a page reads and draws it again only for that; a scene
 * is compared, copied and drawn as a whole, so any change of the project counts. And reading is quick: a proxy looks at every row of a
 * dialog file each time it hands out one of its words, which made a scene of 500 steps slow.
 */
const useProject = () => {
  const [state] = useGlobalState();
  const projectData = getUntrackedObject(state.projectData) ?? state.projectData;
  const projectText = getUntrackedObject(state.projectText) ?? state.projectText;
  const language = state.projectConfig.language_config.defaultLanguage || 'en';
  return { projectData, projectText, text: (fileId: number, id: number) => readText(projectText, language, fileId, id) };
};
type Project = ReturnType<typeof useProject>;

/** How characters are called in a scene, and how a new one is made */
const useNames = ({ projectData, text }: Project) => {
  const dialogue = useDialogueData();
  const characters = projectData.characters ?? {};
  const displayName = (character: StudioCharacter) => text(character.csvFileId, 0);
  const characterName = (symbol: string) => {
    const character = characters[symbol];
    const name = character ? displayName(character) : '';
    const unique = name && !/[:()]/.test(name) && Object.values(characters).filter((one) => displayName(one) === name).length === 1;
    return unique ? name : symbol;
  };
  return { dialogue, names: { characters, displayName, characterName, createCharacter: dialogue.createCharacter } };
};

/** A scene of World › Scenes, with an undo of its own */
export const useNamedScene = (conversation: StudioConversation, data: WorldLogicData): SceneSource => {
  const project = useProject();
  const { projectData, projectText } = project;
  const { dialogue, names } = useNames(project);
  const scene = projectData.conversations[conversation.dbSymbol] ?? conversation;
  const { dbSymbol, csvFileId } = scene;
  const text = (id: number) => project.text(csvFileId, id);
  const history = useGraphHistory({ collection: 'conversations', entities: useMemo(() => ({ [dbSymbol]: scene }), [dbSymbol, scene]), scope: dbSymbol, textFile: csvFileId, normalize: keepCounters });
  const problems = useMemo(
    () => conversationProblems(scene, names.characters, text, { ...projectData, nameOf: data.speakerName }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, projectData, projectText],
  );
  return { conversation: scene, change: (edit) => dialogue.changeConversation(dbSymbol, edit), text, data, problems, history, ...names };
};

/** The scene written inside a line: its words are in the file of whoever says the line. The page around it may have an undo: then it is that one */
export const useInlineScene = (api: LineApi, source: StudioLine): SceneSource => {
  const project = useProject();
  const { projectData, projectText } = project;
  const { names } = useNames(project);
  const { key } = api;
  const speaker = readSpeaker(projectData, key) ?? api.speaker;
  const line = speaker.lines.find((one) => one.key === source.key) ?? source;
  const text = (id: number) => project.text(speaker.csvFileId, id);
  const placed = isPlacedKey(key);
  const collection: HistoryCollection = placed ? 'eventPlacements' : speakerCollection(key);
  const symbol = placed ? splitPlacedKey(key)[0] : speakerSymbol(key);
  const kept = projectData[collection]?.[symbol] as object | undefined;
  const own = useGraphHistory<object>({
    collection,
    entities: useMemo((): Record<string, object> => (kept ? { [symbol]: kept } : {}), [symbol, kept]),
    scope: `${key}.${line.key}`,
    textFile: speaker.csvFileId,
    normalize: (wanted, current) => (placed && current ? restoredFile(wanted as StudioEventPlacements, current as StudioEventPlacements) : keepCounters(wanted, current)),
  });
  const { scene } = line;
  const { nextTextId } = speaker;
  const conversation = useMemo(
    () => sceneAsConversation(speaker, line),
    // the rest of the speaker does not matter to the scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, nextTextId, key],
  );
  const problems = useMemo(
    () => conversationProblems(conversation, names.characters, text, { ...projectData, nameOf: api.data.speakerName }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation, projectData, projectText],
  );
  return {
    conversation,
    change: (edit) =>
      api.change((current) => {
        const now = current.lines.find((one) => one.key === line.key);
        const result = now && edit(sceneAsConversation(current, now));
        if (!result) return undefined;
        return { speaker: result.conversation.blocks === (now.scene && 'blocks' in now.scene ? now.scene.blocks : undefined) && result.conversation.cast === (now.scene && 'blocks' in now.scene ? now.scene.cast : undefined) && result.conversation.skip === (now.scene && 'blocks' in now.scene ? now.scene.skip : undefined) && result.conversation.nextTextId === current.nextTextId ? current : withScene(current, line.key, result.conversation), texts: result.texts };
      }),
    text,
    data: api.data,
    problems,
    history: { ...own, undo: () => (pageHistory() ?? own).undo(), redo: () => (pageHistory() ?? own).redo() },
    selfName: speaker.klass === 'CharacterType' ? text(0) : undefined,
    ...names,
  };
};
