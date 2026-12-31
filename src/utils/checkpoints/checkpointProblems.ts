import type { StudioCheckpoint } from '@modelEntities/checkpoint';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { isPlacedKey } from '@modelEntities/eventPlacements';
import { isWall, mapSize } from '@utils/map/mapGround';
import { memoryReferenceProblems } from '@utils/lines/lineProblems';
import { speciesAsked } from '@utils/memory/pokemonQuestions';
import { describeFacts, leafOf } from './checkpointFacts';

/** What of a checkpoint the game could not do, or not as meant */
export const checkpointProblems = (checkpoint: StudioCheckpoint, projectData: ProjectData, data: WorldLogicData, saves: string[]): string[] => {
  const problems: string[] = [];
  const { place, party, facts, save } = checkpoint;
  if (save && !saves.includes(save)) problems.push('The save of this moment is gone: the game starts as a new game, with what is written here.');
  if (place) {
    const map = Object.values(projectData.maps ?? {}).find(({ id }) => id === place.map);
    const size = map && mapSize(map);
    if (!map || !size) problems.push('Its map was deleted: choose another one.');
    else if (place.x < 0 || place.y < 0 || place.x >= size.width || place.y >= size.height) problems.push('The tile is outside the map.');
    else if (isWall(map, place.x, place.y)) problems.push('The tile is a wall: the player would be stuck.');
  }
  (party ?? []).forEach(({ specie, expandPokemonSetup }) => {
    if (!projectData.pokemon?.[specie]) problems.push(`The Pokémon ${specie} does not exist.`);
    const held = expandPokemonSetup.find((entry) => entry.type === 'itemHeld');
    if (held?.type === 'itemHeld' && held.value !== '__undef__' && !projectData.items?.[held.value]) problems.push(`The held item ${held.value} does not exist.`);
  });
  // its story (P1.2): moments, places, people that are gone
  memoryReferenceProblems((party ?? []).map(({ story }) => story), data).forEach((problem) => problems.push(`The story of a Pokémon: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`));
  const quests = projectData.quests ?? {};
  Object.entries(facts).forEach(([id, value]) => {
    const leaf = leafOf(id);
    const label = () => describeFacts([id], data, quests)[0]?.label ?? id;
    if (!leaf) return problems.push(`${id}: the game can't be started with this.`);
    if (leaf.kind === 'state') {
      const entry = data.row(leaf.uid)?.entry;
      if (!entry) return problems.push('Something in Memory that it sets was deleted.');
      if (entry.scope !== 'global' && leaf.owner === undefined) return problems.push(`${label()} is kept for each ${entry.scope}: say for which one.`);
      if (entry.scope === 'character' && leaf.owner !== undefined && !projectData.characters?.[String(leaf.owner)]) return problems.push(`${label()}: this character does not exist.`);
      if (entry.type === 'choice' && !entry.choices?.includes(String(value))) return problems.push(`${label()}: “${value}” is not one of its options any more.`);
    }
    if ((leaf.kind === 'quest' || leaf.kind === 'objective') && !quests[leaf.quest]) return problems.push(`The quest ${leaf.quest} was deleted.`);
    if (leaf.kind === 'quest') {
      const [where, word] = String(value).split(':');
      const info = data.questInfo[leaf.quest];
      if (where === 'stage' && word && !info?.stages.includes(word)) return problems.push(`${label()}: the stage ${word} was deleted.`);
      if ((where === 'ending' || where === 'rewarded') && word && !info?.endings.includes(word)) return problems.push(`${label()}: the ending ${word} was deleted.`);
    }
    if (leaf.kind === 'objective' && value && !save && /^(locked|available)?$/.test(String(facts[`quest:${leaf.quest}`] ?? ''))) return problems.push(`${label()}: put the quest at a stage too, or the goal has no quest.`);
    if (leaf.kind === 'item' && !projectData.items?.[leaf.item]) return problems.push(`The item ${leaf.item} was deleted.`);
    if (leaf.kind === 'pokemon') {
      const species = speciesAsked(leaf);
      if (species && !projectData.pokemon?.[species.pokemon]) return problems.push(`The Pokémon ${species.pokemon} does not exist.`);
      memoryReferenceProblems(leaf, data).forEach((problem) => problems.push(problem));
    }
    if (leaf.kind === 'happened' && leaf.signal === 'character.talked' && leaf.subject && !isPlacedKey(leaf.subject) && !projectData.characters?.[leaf.subject]) return problems.push(`Talked to ${leaf.subject}: this character was deleted.`);
    return undefined;
  });
  return problems;
};
