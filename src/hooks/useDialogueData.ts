import { useGlobalState, type State } from '@src/GlobalStateProvider';
import { CHARACTER_START_CSV_FILE_ID, type StudioCharacter } from '@modelEntities/character';
import { CONVERSATION_START_CSV_FILE_ID, type StudioConversation } from '@modelEntities/conversation';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import { getProjectTextChange } from './updateProjectText';
import { SavingMap, SavingTextMap } from '@utils/SavingUtils';
import { findFirstAvailableCsvFileId, findFirstAvailableId } from '@utils/ModelUtils';

type DialogueKey = 'characters' | 'conversations';
type Entity<K extends DialogueKey> = K extends 'characters' ? StudioCharacter : StudioConversation;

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
      const selected = key === 'characters' ? 'character' : 'conversation';
      return {
        ...current,
        ...applyTexts(current, texts.length ? [{ fileId: entity.csvFileId, texts }] : []),
        projectData: { ...current.projectData, [key]: { ...current.projectData[key], [entity.dbSymbol]: entity } },
        savingData,
        selectedDataIdentifier: select ? { ...current.selectedDataIdentifier, [selected]: entity.dbSymbol } : current.selectedDataIdentifier,
      };
    });

  const remove = (key: DialogueKey, dbSymbol: string) =>
    setState((current) => {
      const entities = { ...current.projectData[key] } as Record<string, StudioCharacter | StudioConversation>;
      const entity = entities[dbSymbol];
      if (!entity) return current;
      delete entities[dbSymbol];
      const savingData = new SavingMap(current.savingData.map);
      savingData.set({ key, id: dbSymbol }, 'DELETE');
      const savingText = new SavingTextMap(current.savingText.map);
      savingText.set(entity.csvFileId, 'DELETE');
      const projectText = { ...current.projectText };
      delete projectText[entity.csvFileId];
      const selected = key === 'characters' ? 'character' : 'conversation';
      const next = Object.values(entities).sort((a, b) => a.id - b.id)[0]?.dbSymbol ?? '__undef__';
      return {
        ...current,
        projectData: { ...current.projectData, [key]: entities },
        savingData,
        savingText,
        projectText,
        textVersion: current.textVersion + 1,
        selectedDataIdentifier: { ...current.selectedDataIdentifier, [selected]: next },
      };
    });

  const select = (key: DialogueKey, dbSymbol: string) =>
    setState((current) => ({
      ...current,
      selectedDataIdentifier: { ...current.selectedDataIdentifier, [key === 'characters' ? 'character' : 'conversation']: dbSymbol },
    }));

  /** id, dbSymbol and dialog file of a new entity */
  const allocate = (key: DialogueKey, dbSymbol: string) => {
    const all = (state.projectData[key] ?? {}) as Record<string, { id: number; csvFileId: number }>;
    const start = key === 'characters' ? CHARACTER_START_CSV_FILE_ID : CONVERSATION_START_CSV_FILE_ID;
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
    characters: state.projectData.characters ?? {},
    conversations: state.projectData.conversations ?? {},
    selectedCharacter: state.selectedDataIdentifier.character,
    selectedConversation: state.selectedDataIdentifier.conversation,
    save,
    remove,
    select,
    allocate,
  };
};
