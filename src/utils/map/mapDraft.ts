import { CHARACTER_VALIDATOR, type StudioCharacter } from '@modelEntities/character';
import { CHARACTER_TYPE_VALIDATOR, type StudioCharacterType } from '@modelEntities/characterType';
import type { DbSymbol } from '@modelEntities/dbSymbol';
import { EVENT_NAME_TEXT_ID, type StudioEvent } from '@modelEntities/event/event';
import { newPlacementsFile, type StudioEventPlacement, type StudioEventPlacements } from '@modelEntities/eventPlacements';
import type { StudioShop } from '@modelEntities/shop';
import type { State } from '@src/GlobalStateProvider';
import { createEvent } from '@utils/entityCreation';
import { addNewEventToEventTree, removeEventTreeItem } from '@utils/events/EventTreeUtils';
import { SavingMap, SavingTextMap, type SavingAction } from '@utils/SavingUtils';

type Collection = 'eventPlacements' | 'characters' | 'characterTypes' | 'events' | 'shops';
/** A text in every language of the project: { en: "Hello", fr: "Bonjour" } */
export type TextRow = Record<string, string>;

/**
 * One change of the map view: files, characters, events and words together, so that it is saved and undone as one step.
 * Nothing in the state is changed in place; finish() gives the new state.
 */
export class MapDraft {
  private next: State;

  constructor(state: State) {
    this.next = { ...state, projectData: { ...state.projectData }, savingData: new SavingMap(state.savingData.map), savingText: new SavingTextMap(state.savingText.map) };
  }

  get data() {
    return this.next.projectData;
  }

  finish = (): State => this.next;

  private put(key: Collection, id: string, value: unknown, action: SavingAction = 'UPDATE') {
    const all = { ...this.next.projectData[key] } as Record<string, unknown>;
    if (action === 'DELETE') delete all[id];
    else all[id] = value;
    Object.assign(this.next.projectData, { [key]: all });
    this.next.savingData.set({ key, id }, action);
  }

  // ---- maps -----------------------------------------------------------------------------------------------------------

  /** Placement file of a map (a new one when nothing stands there yet) */
  file(map: string): StudioEventPlacements {
    const known = this.data.eventPlacements?.[map];
    if (known) return known;
    const source = this.data.maps[map];
    if (!source) throw new Error(`Map ${map} does not exist`);
    return newPlacementsFile(source);
  }

  setFile(map: string, change: Partial<StudioEventPlacements>) {
    this.put('eventPlacements', map, { ...this.file(map), ...change });
  }

  setPlacement(map: string, uid: number, change: Partial<StudioEventPlacement>) {
    this.setFile(map, { placements: this.file(map).placements.map((p) => (p.uid === uid ? { ...p, ...change } : p)) });
  }

  mapSymbol(id: number) {
    return Object.values(this.data.maps).find((map) => map.id === id)?.dbSymbol as string | undefined;
  }

  // ---- people ---------------------------------------------------------------------------------------------------------

  character(symbol: string): StudioCharacter | undefined {
    return this.data.characters?.[symbol];
  }

  setCharacter(symbol: string, change: Partial<StudioCharacter>) {
    const character = this.character(symbol);
    if (character) this.put('characters', symbol, { ...character, ...change });
  }

  setType(symbol: string, change: Partial<StudioCharacterType>) {
    const type = this.data.characterTypes?.[symbol];
    if (type) this.put('characterTypes', symbol, { ...type, ...change });
  }

  /** "＋ New character" from the map: same ids and dialog files as Database › Characters */
  newSpeaker(collection: 'characters' | 'characterTypes', symbol: string, name: string) {
    const all = Object.values(this.data[collection] ?? {}) as (StudioCharacter | StudioCharacterType)[];
    const id = Math.max(0, ...all.map((entity) => entity.id)) + 1;
    let csvFileId = collection === 'characters' ? 700000 : 720000;
    while (this.next.projectText[csvFileId] || all.some((entity) => entity.csvFileId === csvFileId)) csvFileId++;
    const validator = collection === 'characters' ? CHARACTER_VALIDATOR : CHARACTER_TYPE_VALIDATOR;
    this.put(collection, symbol, validator.parse({ klass: collection === 'characters' ? 'Character' : 'CharacterType', id, dbSymbol: symbol, csvFileId }));
    this.writeText(csvFileId, 0, name);
    this.writeText(csvFileId, 1, '');
  }

  setShop(shop: StudioShop) {
    this.put('shops', shop.dbSymbol, shop);
  }

  // ---- events ---------------------------------------------------------------------------------------------------------

  /** A new event graph, listed in World › Events */
  newEvent(name: string, change: Partial<StudioEvent> = {}): DbSymbol {
    const event = { ...createEvent(this.data.events), ...change } as StudioEvent & { id: number; csvFileId: number };
    this.put('events', event.dbSymbol, event);
    this.writeText(EVENT_NAME_TEXT_ID, event.id, name);
    this.next.projectText = { ...this.next.projectText, [event.csvFileId]: [this.languages] };
    this.next.savingText.set(event.csvFileId, 'UPDATE');
    this.next.eventTree = addNewEventToEventTree(this.next.eventTree, event.dbSymbol, event.id);
    this.next.savingEventTree = true;
    return event.dbSymbol;
  }

  removeEvent(symbol: string) {
    const event = this.data.events[symbol];
    if (!event) return;
    this.put('events', symbol, undefined, 'DELETE');
    this.next.eventTree = removeEventTreeItem(this.next.eventTree, symbol as DbSymbol);
    this.next.savingEventTree = true;
  }

  // ---- words ----------------------------------------------------------------------------------------------------------

  private get languages(): string[] {
    const codes = this.next.projectStudio.languagesTranslation.map(({ code }) => code);
    return codes.length ? codes : [this.next.projectConfig.language_config.defaultLanguage || 'en'];
  }

  readRow(fileId: number, textId: number): TextRow {
    const file = this.next.projectText[fileId];
    return file ? Object.fromEntries(file[0].map((language, column) => [language, file[textId + 1]?.[column] ?? ''])) : {};
  }

  writeRow(fileId: number, textId: number, row: TextRow) {
    const file = (this.next.projectText[fileId] ?? [this.languages]).slice();
    while (file.length <= textId + 1) file.push(file[0].map(() => ''));
    file[textId + 1] = file[0].map((language, column) => row[language] ?? file[textId + 1][column] ?? '');
    this.next.projectText = { ...this.next.projectText, [fileId]: file };
    this.next.savingText.set(fileId, 'UPDATE');
    this.next.textVersion += 1;
  }

  writeText(fileId: number, textId: number, text: string) {
    this.writeRow(fileId, textId, { [this.next.projectConfig.language_config.defaultLanguage || 'en']: text });
  }
}
