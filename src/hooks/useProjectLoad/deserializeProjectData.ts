import { ABILITY_VALIDATOR } from '@modelEntities/ability';
import { CREATURE_VALIDATOR } from '@modelEntities/creature';
import { DEX_VALIDATOR } from '@modelEntities/dex';
import { EVENT_VALIDATOR } from '@modelEntities/event/event';
import { GROUP_VALIDATOR } from '@modelEntities/group';
import { ITEM_VALIDATOR } from '@modelEntities/item';
import { MAP_VALIDATOR } from '@modelEntities/map';
import { MAP_LINK_VALIDATOR } from '@modelEntities/mapLink';
import { MOVE_VALIDATOR } from '@modelEntities/move';
import { NATURE_VALIDATOR } from '@modelEntities/nature';
import { QUEST_VALIDATOR } from '@modelEntities/quest';
import { TRAINER_VALIDATOR } from '@modelEntities/trainer';
import { TRAINER_CLASS_VALIDATOR } from '@modelEntities/trainerClass';
import { TYPE_VALIDATOR } from '@modelEntities/type';
import { ZONE_VALIDATOR } from '@modelEntities/zone';
import { EVENT_PLACEMENTS_VALIDATOR } from '@modelEntities/eventPlacements';
import { CHARACTER_VALIDATOR } from '@modelEntities/character';
import { CHARACTER_TYPE_VALIDATOR } from '@modelEntities/characterType';
import { CONVERSATION_VALIDATOR } from '@modelEntities/conversation';
import { SHOP_VALIDATOR } from '@modelEntities/shop';
import { STATE_GROUP_VALIDATOR, WORLD_STATE_IDS_VALIDATOR, computeWorldStateIds } from '@modelEntities/worldState';
import type { ProjectData } from '@src/GlobalStateProvider';
import { zodDataToEntries } from '@utils/SerializationUtils';
import { countZodDataIntegrityFailure, countZodDiscriminatedDataIntegrityFailure } from './helpers';
import type { ProjectLoadStateObject } from './types';

export const deserializeProjectData = (state: Extract<ProjectLoadStateObject, { state: 'deserializeProjectData' }>) => {
  const integrityFailureCount = { count: 0 };
  const projectText = state.projectTexts;
  const projectData: ProjectData = {
    items: zodDataToEntries(countZodDiscriminatedDataIntegrityFailure(state.projectData.items, ITEM_VALIDATOR, integrityFailureCount)),
    moves: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.moves, MOVE_VALIDATOR, integrityFailureCount)),
    pokemon: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.pokemon, CREATURE_VALIDATOR, integrityFailureCount)),
    quests: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.quests, QUEST_VALIDATOR, integrityFailureCount)),
    trainerClasses: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.trainerClasses, TRAINER_CLASS_VALIDATOR, integrityFailureCount)),
    trainers: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.trainers, TRAINER_VALIDATOR, integrityFailureCount)),
    types: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.types, TYPE_VALIDATOR, integrityFailureCount)),
    zones: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.zones, ZONE_VALIDATOR, integrityFailureCount)),
    abilities: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.abilities, ABILITY_VALIDATOR, integrityFailureCount)),
    groups: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.groups, GROUP_VALIDATOR, integrityFailureCount)),
    dex: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.dex, DEX_VALIDATOR, integrityFailureCount)),
    mapLinks: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.maplinks, MAP_LINK_VALIDATOR, integrityFailureCount)),
    maps: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.maps, MAP_VALIDATOR, integrityFailureCount)),
    natures: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.natures, NATURE_VALIDATOR, integrityFailureCount)),
    events: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.events, EVENT_VALIDATOR, integrityFailureCount)),
    worldStates: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.worldStates, STATE_GROUP_VALIDATOR, integrityFailureCount)),
    eventPlacements: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.eventPlacements, EVENT_PLACEMENTS_VALIDATOR, integrityFailureCount)),
    characters: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.characters ?? [], CHARACTER_VALIDATOR, integrityFailureCount)),
    characterTypes: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.characterTypes ?? [], CHARACTER_TYPE_VALIDATOR, integrityFailureCount)),
    conversations: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.conversations ?? [], CONVERSATION_VALIDATOR, integrityFailureCount)),
    shops: zodDataToEntries(countZodDataIntegrityFailure(state.projectData.shops ?? [], SHOP_VALIDATOR, integrityFailureCount)),
  };
  // Counters file; if it is missing or behind the data (copied files, manual edits), move it past every id in use
  const savedIds = state.projectData.worldStateIds ? WORLD_STATE_IDS_VALIDATOR.safeParse(state.projectData.worldStateIds) : undefined;
  if (savedIds && !savedIds.success) integrityFailureCount.count++;
  const worldStateIds = computeWorldStateIds(Object.values(projectData.worldStates), savedIds?.success ? savedIds.data : undefined);

  return { integrityFailureCount: integrityFailureCount.count, projectText, projectData, worldStateIds };
};
