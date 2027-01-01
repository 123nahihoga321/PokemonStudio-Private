import { useGlobalState, type ProjectData, type State } from '@src/GlobalStateProvider';
import { CHARACTER_DESCRIPTION_TEXT_ID, CHARACTER_NAME_TEXT_ID, CHARACTER_START_CSV_FILE_ID, CHARACTER_VALIDATOR, type StudioCharacter } from '@modelEntities/character';
import {
  CHARACTER_TYPE_START_CSV_FILE_ID,
  speakerCollection,
  speakerSymbol,
  type SpeakerCollection,
  type StudioCharacterType,
  type StudioNamedSpeaker,
  type StudioSpeaker,
} from '@modelEntities/characterType';
import { CONVERSATION_START_CSV_FILE_ID, type StudioConversation } from '@modelEntities/conversation';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import { asPlacedPerson, isPlacedKey, splitPlacedKey, withPlacedPerson, type StudioPlacedPerson } from '@modelEntities/eventPlacements';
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

/** Whoever has lines, as they are in the project: a character, a background type, or someone placed on a map ("map012#7") */
export const readSpeaker = (projectData: ProjectData, key: string): StudioSpeaker | undefined => {
  if (!isPlacedKey(key)) return projectData[speakerCollection(key)]?.[speakerSymbol(key)];
  const [map, uid] = splitPlacedKey(key);
  const file = projectData.eventPlacements?.[map];
  const placement = file?.placements.find((p) => p.uid === uid);
  return file && placement && asPlacedPerson(file, placement);
};
/** The project with a changed speaker, marked for saving */
const withSpeaker = (projectData: ProjectData, savingData: SavingMap, key: string, speaker: StudioSpeaker): ProjectData => {
  if (!isPlacedKey(key)) {
    const collection = speakerCollection(key);
    savingData.set({ key: collection, id: speakerSymbol(key) }, 'UPDATE');
    return { ...projectData, [collection]: { ...projectData[collection], [speakerSymbol(key)]: speaker } };
  }
  const [map] = splitPlacedKey(key);
  savingData.set({ key: 'eventPlacements', id: map }, 'UPDATE');
  return { ...projectData, eventPlacements: { ...projectData.eventPlacements, [map]: withPlacedPerson(projectData.eventPlacements[map], speaker as StudioPlacedPerson) } };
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
      const entities = { ...current.projectData[key] } as Record<string, StudioNamedSpeaker | StudioConversation>;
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

  /**
   * Several scenes at once (P2), with their words, and with the situations that were only made to start them (an area, entering a map)
   * @param starts uids of those situations
   */
  const removeScenes = (names: string[], starts: number[] = []) =>
    setState((current) => {
      const conversations = { ...current.projectData.conversations };
      const savingData = new SavingMap(current.savingData.map);
      const savingText = new SavingTextMap(current.savingText.map);
      const projectText = { ...current.projectText };
      names.forEach((name) => {
        const scene = conversations[name];
        if (!scene) return;
        delete conversations[name];
        savingData.set({ key: 'conversations', id: name }, 'DELETE');
        savingText.set(scene.csvFileId, 'DELETE');
        delete projectText[scene.csvFileId];
      });
      const worldStates = { ...current.projectData.worldStates };
      Object.values(starts.length ? worldStates : {}).forEach((group) => {
        const entries = group.entries.filter(({ uid }) => !starts.includes(uid));
        if (entries.length === group.entries.length) return;
        worldStates[group.dbSymbol] = { ...group, entries };
        savingData.set({ key: 'worldStates', id: group.dbSymbol }, 'UPDATE');
      });
      const kept = current.selectedDataIdentifier.conversation;
      const next = kept && conversations[kept] ? kept : Object.values(conversations).sort((a, b) => a.id - b.id)[0]?.dbSymbol ?? '__undef__';
      return {
        ...current,
        projectData: { ...current.projectData, conversations, worldStates },
        savingData,
        savingText,
        projectText,
        textVersion: current.textVersion + 1,
        selectedDataIdentifier: { ...current.selectedDataIdentifier, conversation: next },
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
      const source = readSpeaker(current.projectData, key);
      const result = source && change(source);
      if (!result) return current;
      const savingData = new SavingMap(current.savingData.map);
      return {
        ...current,
        ...applyTexts(current, result.texts?.length ? [{ fileId: source.csvFileId, texts: result.texts }] : []),
        projectData: withSpeaker(current.projectData, savingData, key, result.speaker),
        savingData,
      };
    });

  /** One step: change a scene of World › Scenes as it is now, with texts of its file (several can follow each other in one go) */
  const changeConversation = (dbSymbol: string, change: (conversation: StudioConversation) => { conversation: StudioConversation; texts?: [number, string][] } | undefined) =>
    setState((current) => {
      const source = current.projectData.conversations[dbSymbol];
      const result = source && change(source);
      if (!result) return current;
      const savingData = new SavingMap(current.savingData.map);
      if (result.conversation !== source) savingData.set({ key: 'conversations', id: dbSymbol }, 'UPDATE');
      return {
        ...current,
        ...applyTexts(current, result.texts?.length ? [{ fileId: source.csvFileId, texts: result.texts }] : []),
        projectData: result.conversation === source ? current.projectData : { ...current.projectData, conversations: { ...current.projectData.conversations, [dbSymbol]: result.conversation } },
        savingData,
      };
    });

  /** A new character with a name; the symbol follows from it. Returns the symbol: they are there from the next render on */
  const createCharacter = (name: string) => {
    const base = name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, '_$1').padEnd(2, '_') || 'someone';
    let dbSymbol = base;
    for (let n = 2; state.projectData.characters?.[dbSymbol]; n++) dbSymbol = `${base}_${n}`;
    const { id, csvFileId } = allocate('characters', dbSymbol);
    save('characters', CHARACTER_VALIDATOR.parse({ klass: 'Character', id, dbSymbol, csvFileId }), [
      [CHARACTER_NAME_TEXT_ID, name.trim()],
      [CHARACTER_DESCRIPTION_TEXT_ID, ''],
    ]);
    return dbSymbol;
  };

  /** "Make reusable": the scene of a line becomes a conversation; its texts move in every language */
  const makeSceneReusable = (key: string, line: StudioLine, dbSymbol: string) => {
    const target = allocate('conversations', dbSymbol);
    setState((current) => {
      const source = readSpeaker(current.projectData, key);
      const result = source && sceneToConversation(source, line, target);
      if (!result) return current;
      const savingData = new SavingMap(current.savingData.map);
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
          ...withSpeaker(current.projectData, savingData, key, result.speaker),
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
    changeConversation,
    createCharacter,
    makeSceneReusable,
    characters: state.projectData.characters ?? {},
    characterTypes: state.projectData.characterTypes ?? {},
    conversations: state.projectData.conversations ?? {},
    selectedCharacter: state.selectedDataIdentifier.character,
    selectedConversation: state.selectedDataIdentifier.conversation,
    save,
    remove,
    removeScenes,
    select,
    allocate,
  };
};
