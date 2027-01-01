import { bandIndex, type StudioWorldStateEntry } from '@modelEntities/worldState';
import type { StudioCheckpoint, StudioCheckpointMember } from '@modelEntities/checkpoint';
import { isBandOp } from '@modelEntities/worldLogic';
import { namedUid, type StudioPokemonAsk, type StudioPokemonHealth, type StudioPokemonPlace } from '@modelEntities/pokemonAsk';
import type { CreatureInfo, WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { PokemonQuestion } from '@utils/memory/pokemonQuestions';

// What is true of the party of a checkpoint (P1.2), by the game's rules (World::Asking in 4_Systems_829_World_Asking.rb). **The rules exist twice**;
// custom/tests/world/world_asking_test.rb puts the same questions to the game and fails when they differ.

type Value = boolean | number | string;
export type KnownPokemon = {
  specie: string;
  form: number;
  level: number;
  moves: string[];
  item: string;
  health: StudioPokemonHealth;
  friendship: number;
  met: { how: string; place?: string; from?: string; state?: string };
  /** undefined: nobody knows since when */
  days?: number;
  lived: { moment: string | number; who?: string }[];
  counts: Record<string, number>;
  values: Record<number, Value>;
  /** its names in the story, and where it is (P1.3): only those with a name are known outside of the party */
  names: number[];
  where: StudioPokemonPlace;
};

const NONE = '__undef__';
const formOf = (creature: CreatureInfo | undefined, form: number) => creature?.forms.find((one) => one.form === form) ?? creature?.forms[0];
/** The last four moves of its level, in the order the game teaches them */
const movesOfLevel = (creature: CreatureInfo | undefined, form: number, level: number) => {
  const known: string[] = [];
  [...(formOf(creature, form)?.moves ?? [])]
    .sort((a, b) => a.level - b.level)
    .reverse() // of two learned at the same level the later one in the list comes first, as in the game
    .forEach(({ move, level: at }) => at <= level && known.length < 4 && !known.includes(move) && known.push(move));
  return known.reverse();
};

/** Somebody the player got a moment ago */
const newcomer = (specie: string, form: number, level: number, data: WorldLogicData): KnownPokemon => {
  const creature = data.creature?.(specie);
  return { specie, form: Math.max(0, form), level, moves: movesOfLevel(creature, form, level), item: '', health: 'unhurt', friendship: formOf(creature, form)?.friendship ?? 70, met: { how: 'joined' }, days: 0, lived: [], counts: {}, values: {}, names: [], where: 'party' };
};

/** One row of its story, as World::Asking.make does it */
const tell = (known: KnownPokemon, ask: StudioPokemonAsk, data: WorldLogicData) => {
  switch (ask.ask) {
    case 'health':
      known.health = ask.is;
      break;
    case 'friendship':
      known.friendship = Math.min(255, Math.max(0, ask.value));
      break;
    case 'move':
      if (!known.moves.includes(ask.move)) known.moves.push(ask.move);
      break;
    case 'item':
      known.item = ask.item;
      break;
    case 'met':
      known.met.how = ask.how;
      break;
    case 'met_at':
      known.met.place = ask.place;
      break;
    case 'met_from':
      known.met.from = ask.who;
      if (known.met.how === 'joined') known.met.how = 'given';
      break;
    case 'met_state':
      known.met.state = ask.is;
      if (known.met.how === 'joined') known.met.how = 'caught'; // only of a caught one it is noted
      break;
    case 'days':
      known.days = Math.max(0, ask.value);
      break;
    case 'lived':
      known.lived.push({ moment: ask.moment, who: ask.who });
      break;
    case 'used':
      known.counts[ask.count] = Math.max(0, ask.value);
      break;
    case 'state': {
      const value = Array.isArray(ask.value) ? ask.value[0] : ask.value;
      const entry = data.row(ask.uid)?.entry;
      known.values[ask.uid] = isBandOp(ask.op) && entry ? data.bands(entry).find(({ key }) => key === value)?.from ?? 0 : value;
      break;
    }
    default: // species, type and level are said above its story
  }
};

const memberKnown = (member: StudioCheckpointMember, data: WorldLogicData): KnownPokemon => {
  const { specie, form, levelSetup, expandPokemonSetup: setup } = member;
  const known = newcomer(specie, form, levelSetup.kind === 'fixed' ? levelSetup.level : levelSetup.level.minimumLevel, data);
  setup.forEach((entry) => {
    if (entry.type === 'itemHeld' && entry.value !== NONE) known.item = entry.value;
    if (entry.type === 'loyalty') known.friendship = entry.value;
    if (entry.type === 'moves') entry.value.forEach((move, i) => move !== NONE && (known.moves[Math.min(i, known.moves.length)] = move));
  });
  member.story?.forEach((ask) => tell(known, ask, data));
  if (member.named !== undefined) known.names = [member.named];
  return known;
};

/** The party of a checkpoint, as far as it can be known; undefined: it says nothing about the party */
export const knownParty = (checkpoint: Pick<StudioCheckpoint, 'party' | 'taken'>, data: WorldLogicData): KnownPokemon[] | undefined => {
  // one name is one Pokémon: of two that are given it the later one has it
  if (checkpoint.party) {
    const members = checkpoint.party.map((member) => memberKnown(member, data));
    return members.map((known, i) => ({ ...known, names: known.names.filter((name) => !members.slice(i + 1).some(({ names }) => names.includes(name))) }));
  }
  const { taken } = checkpoint;
  return taken && [...taken.party, ...taken.others].map(({ specie, form, level, story, names, where }) => {
    const more = { names: names ?? [], where: where ?? ('party' as const) };
    if (!story) return { ...newcomer(specie, form, level, data), met: { how: '' }, days: undefined, ...more }; // kept before P1.2: nothing more is known
    const known: KnownPokemon = { ...newcomer(specie, form, level, data), moves: [], days: undefined, ...more };
    story.forEach((ask) => tell(known, ask, data));
    return known;
  });
};

const COMPARE: Record<string, (a: number, b: number) => boolean> = { eq: (a, b) => a === b, ne: (a, b) => a !== b, gt: (a, b) => a > b, ge: (a, b) => a >= b, lt: (a, b) => a < b, le: (a, b) => a <= b };
/** A species and everything it can become */
export const familyOf = (specie: string, data: WorldLogicData): string[] => {
  const family = [specie];
  for (const one of family) data.creature?.(one)?.forms.forEach(({ evolutions }) => evolutions.forEach((next) => !family.includes(next) && family.push(next)));
  return family;
};
const startOf = (entry: StudioWorldStateEntry): Value => (entry.type === 'choice' && typeof entry.default === 'number' ? entry.choices?.[entry.default] ?? '' : entry.default);

const holds = (ask: StudioPokemonAsk, known: KnownPokemon, data: WorldLogicData): boolean => {
  switch (ask.ask) {
    case 'species':
      return ask.family ? familyOf(ask.pokemon, data).includes(known.specie) : known.specie === ask.pokemon && (ask.form === undefined || ask.form === known.form);
    case 'type':
      return !!formOf(data.creature?.(known.specie), known.form)?.types.includes(ask.type);
    case 'level':
      return COMPARE[ask.op](known.level, ask.value);
    case 'move':
      return known.moves.includes(ask.move);
    case 'item':
      return ask.item ? known.item === ask.item : known.item !== '';
    case 'health':
      return ask.is === 'hurt' ? known.health === 'hurt' || known.health === 'badly' : known.health === ask.is;
    case 'friendship':
      return COMPARE[ask.op](known.friendship, ask.value);
    case 'met':
      return known.met.how === ask.how;
    case 'met_at':
      return known.met.place === ask.place;
    case 'met_from':
      return known.met.from === ask.who;
    case 'met_state':
      return known.met.state === ask.is || (ask.is === 'hurt' && known.met.state === 'barely');
    case 'lived':
      return known.lived.some(({ moment, who }) => moment === ask.moment && (!ask.who || who === ask.who));
    case 'used':
      return COMPARE[ask.op](known.counts[ask.count] ?? 0, ask.value);
    case 'days':
      return known.days !== undefined && COMPARE[ask.op](known.days, ask.value);
    case 'state': {
      const entry = data.row(ask.uid)?.entry;
      if (!entry || entry.scope !== 'pokemon') return false;
      const value = known.values[ask.uid] ?? startOf(entry);
      if (isBandOp(ask.op)) {
        const bands = data.bands(entry);
        const wanted = bands.findIndex(({ key }) => key === ask.value);
        const now = bandIndex(bands, Number(value));
        return wanted >= 0 && (ask.op === 'band_is' ? now === wanted : ask.op === 'band_ge' ? now >= wanted : now <= wanted);
      }
      if (ask.op === 'in') return Array.isArray(ask.value) && ask.value.includes(value);
      if (ask.op === 'is' || ask.op === 'eq') return value === ask.value;
      return ask.op === 'ne' ? value !== ask.value : COMPARE[ask.op](Number(value), Number(ask.value));
    }
    case 'where':
      return known.where === ask.is;
  }
};

/** Is all of this true of a Pokémon? */
export const fitsOf = (asks: StudioPokemonAsk[], one: KnownPokemon, data: WorldLogicData) => asks.every((ask) => holds(ask, one, data) !== ('no' in ask && !!ask.no));
/** Does a question about a Pokémon hold for this party? Nobody is chosen before anything was asked */
export const partyAnswers = ({ who, asks }: PokemonQuestion, known: KnownPokemon[], data: WorldLogicData): boolean => {
  const party = known.filter(({ where }) => where === 'party');
  const fits = (one: KnownPokemon) => fitsOf(asks, one, data);
  const name = namedUid(who);
  if (name !== undefined) {
    const one = known.find(({ names }) => names.includes(name));
    // nobody has the name: only questions about where it is have an answer
    return one ? fits(one) : asks.length > 0 && asks.every((ask) => ask.ask === 'where' && (ask.is === 'nobody') !== !!ask.no);
  }
  if (who === 'all') return party.length > 0 && party.every(fits);
  if (who === 'first') return party.length > 0 && fits(party[0]);
  return who === 'one' && party.some(fits);
};
