import { useGlobalState, type State } from '@src/GlobalStateProvider';
import { CHARACTER_START_CSV_FILE_ID, type StudioCharacter } from '@modelEntities/character';
import {
  CHARACTER_TYPE_START_CSV_FILE_ID,
  speakerCollection,
  speakerSymbol,
  type SpeakerCollection,
  type StudioCharacterType,
  type StudioSpeaker,
} from '@modelEntities/characterType';
import { CONVERSATION_START_CSV_FILE_ID, type StudioConversation } from '@modelEntities/conversation';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import type { StudioLine } from '@modelEntities/line';
import { sceneToConversation } from '@utils/lines/lineEdits';
import { getProjectTextChange } from './updateProjectText';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';
import { findFirstAvailableCsvFileId, findFirstAvailableId } from '@utils/ModelUtils';

type DialogueKey = SpeakerCollection | 'conversations';
type Entity<K extends DialogueKey> = K extends 'characters' ? StudioCharacter : K extends 'characterTypes' ? StudioCharacterType : StudioConversation;
const FIRST_FILE: Record<DialogueKey, number> = {
  characters: CHARACTER_START_CSV_FILE_ID,
  characterTypes: CHARACTER_TYPE_START_CSV_FILE_ID,
  conversations: CONVERSATION_START_CSV_FILE_ID,
};
/** Characters and background types share one list, so they share one selection ("@sailor") */
const selection = (key: DialogueKey, dbSymbol: string) =>
  key === 'conversations' ? { conversation: dbSymbol } : { character: key === 'characterTypes' ? `@${dbSymbol}` : dbSymbol };

/** Text changes of one dialog file: [text id, text in the default language] */
export type TextWrites = { fileId: number; texts: [number, string][] };

/** Writes texts into the state (creating the file when it does not exist yet) and marks the file for saving */
export const applyTexts = (current: State, writes: TextWrites[]): Pick<State, 'projectText' | 'savingText' | 'textVersion'> => {
  let projectText = current.projectText;
  const savingText = new SavingTextMap(current.savingText.map);
  const language = current.projectConfig.language_config.defaultLanguage;
  writes.forEach(({ fileId, texts }) => {
    if (!projectText[fileId]) {
      const header = current.projectStudio.languagesTranslation.map(({ code }) => code);
      projectText = { ...projectText, [fileId]: [header.length ? header : [language || 'en']] };
    }
    texts.forEach(([textId, text]) => {
      const [, file] = getProjectTextChange(language, textId, fileId, text, projectText);
      projectText = { ...projectText, [fileId]: file as string[][] };
    });
    savingText.set(fileId, 'UPDATE');
  });
  return { projectText, savingText, textVersion: current.textVersion + (writes.length ? 1 : 0) };
};

/**
 * Characters and conversations (milestone 3). Each has a dialog file of its own; data and texts change in one state
 * update so a new character never exists without its name file, and a deleted one takes its file with it.
 */
export const useDialogueData = () => {
  const [state, setState] = useGlobalState();

  const save = <K extends DialogueKey>(key: K, entity: Entity<K>, texts: [number, string][] = [], select = false) =>
    setState((current) => {
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key, id: entity.dbSymbol }, 'UPDATE');
      return {
        ...current,
        ...applyTexts(current, texts.length ? [{ fileId: entity.csvFileId, texts }] : []),
        projectData: { ...current.projectData, [key]: { ...current.projectData[key], [entity.dbSymbol]: entity } },
        savingData,
        selectedDataIdentifier: select ? { ...current.selectedDataIdentifier, ...selection(key, entity.dbSymbol) } : current.selectedDataIdentifier,
      };
    });

  const remove = (key: DialogueKey, dbSymbol: string) =>
    setState((current) => {
      const entities = { ...current.projectData[key] } as Record<string, StudioSpeaker | StudioConversation>;
      const entity = entities[dbSymbol];
      if (!entity) return current;
      delete entities[dbSymbol];
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key, id: dbSymbol }, 'DELETE');
      const savingText = new SavingTextMap(current.savingText.map);
      savingText.set(entity.csvFileId, 'DELETE');
      const projectText = { ...current.projectText };
      delete projectText[entity.csvFileId];
      const next = Object.values(entities).sort((a, b) => a.id - b.id)[0]?.dbSymbol ?? '__undef__';
      return {
        ...current,
        projectData: { ...current.projectData, [key]: entities },
        savingData,
        savingText,
        projectText,
        textVersion: current.textVersion + 1,
        selectedDataIdentifier: { ...current.selectedDataIdentifier, ...selection(key, next) },
      };
    });

  const select = (key: DialogueKey, dbSymbol: string) =>
    setState((current) => ({
      ...current,
      selectedDataIdentifier: { ...current.selectedDataIdentifier, ...selection(key, dbSymbol) },
    }));

  /** id, dbSymbol and dialog file of a new entity */
  const allocate = (key: DialogueKey, dbSymbol: string) => {
    const all = (state.projectData[key] ?? {}) as Record<string, { id: number; csvFileId: number }>;
    const start = FIRST_FILE[key];
    const csvFileIds = Object.values(all).map((e) => e.csvFileId);
    let csvFileId = findFirstAvailableCsvFileId(all, start);
    // a text file can outlive its entity (deleted, not yet saved): never reuse one still in the state
    while (state.projectText[csvFileId] || csvFileIds.includes(csvFileId)) csvFileId++;
    return { id: findFirstAvailableId(all, 1), dbSymbol: dbSymbol as DbSymbol, csvFileId };
  };

  /** Default-language text of a dialog file ('' when the file or the text does not exist yet) */
  const text = (fileId: number, textId: number) => {
    const file = state.projectText[fileId];
    if (!file) return '';
    const column = Math.max(0, file[0].indexOf(state.projectConfig.language_config.defaultLanguage || 'en'));
    return file[textId + 1]?.[column] ?? '';
  };
  const writeTexts = (fileId: number, texts: [number, string][]) => setState((current) => ({ ...current, ...applyTexts(current, [{ fileId, texts }]) }));

  /** One step: change a character or background type as it is now, with texts of its file */
  const changeSpeaker = (key: string, change: (speaker: StudioSpeaker) => { speaker: StudioSpeaker; texts?: [number, string][] } | undefined) =>
    setState((current) => {
      const collection = speakerCollection(key);
      const symbol = speakerSymbol(key);
      const source = current.projectData[collection]?.[symbol];
      const result = source && change(source);
      if (!result) return current;
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key: collection, id: symbol }, 'UPDATE');
      return {
        ...current,
        ...applyTexts(current, result.texts?.length ? [{ fileId: source.csvFileId, texts: result.texts }] : []),
        projectData: { ...current.projectData, [collection]: { ...current.projectData[collection], [symbol]: result.speaker } },
        savingData,
      };
    });

  /** "Make reusable": the scene of a line becomes a conversation; its texts move in every language */
  const makeSceneReusable = (key: string, line: StudioLine, dbSymbol: string) => {
    const target = allocate('conversations', dbSymbol);
    setState((current) => {
      const collection = speakerCollection(key);
      const source = current.projectData[collection]?.[speakerSymbol(key)];
      const result = source && sceneToConversation(source, line, target);
      if (!result) return current;
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key: collection, id: speakerSymbol(key) }, 'UPDATE');
      savingData.set({ key: 'conversations', id: dbSymbol }, 'UPDATE');
      const savingText = new SavingTextMap(current.savingText.map);
      savingText.set(target.csvFileId, 'UPDATE');
      const rows = current.projectText[source.csvFileId] ?? [['en']];
      const file = [[...rows[0]], ...result.moved.map((id) => rows[0].map((_, column) => rows[id + 1]?.[column] ?? ''))];
      return {
        ...current,
        projectText: { ...current.projectText, [target.csvFileId]: file },
        savingText,
        textVersion: current.textVersion + 1,
        projectData: {
          ...current.projectData,
          [collection]: { ...current.projectData[collection], [speakerSymbol(key)]: result.speaker },
          conversations: { ...current.projectData.conversations, [dbSymbol]: result.conversation },
        },
        savingData,
      };
    });
  };

  /** Deletes a dialog file that belongs to something deleted (a quest); nothing happens when it does not exist */
  const removeTextFile = (fileId: number) =>
    setState((current) => {
      if (!current.projectText[fileId]) return current;
      const projectText = { ...current.projectText };
      delete projectText[fileId];
      const savingText = new SavingTextMap(current.savingText.map);
      savingText.set(fileId, 'DELETE');
      return { ...current, projectText, savingText, textVersion: current.textVersion + 1 };
    });

  return {
    text,
    writeTexts,
    removeTextFile,
    changeSpeaker,
    makeSceneReusable,
    characters: state.projectData.characters ?? {},
    characterTypes: state.projectData.characterTypes ?? {},
    conversations: state.projectData.conversations ?? {},
    selectedCharacter: state.selectedDataIdentifier.character,
    selectedConversation: state.selectedDataIdentifier.conversation,
    save,
    remove,
    select,
    allocate,
  };
};
