import type { StudioEventCommand } from '@modelEntities/event/command';
import { isBandOp, NO_ENTRY, type StudioCondition, type StudioEffect, type StudioFactAsk } from '@modelEntities/worldLogic';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeMemory, periodWords } from '@utils/memory/memoryThings';
import { isNamedWho } from '@modelEntities/pokemonAsk';
import { describePokemon, speciesAsked, WHO_LABELS, whoWords } from '@utils/memory/pokemonQuestions';
import { conversationOutputLabels } from '@utils/dialogue/conversationOutputs';

const DIRECTION_NAMES: Record<number, string> = { 0: 'same direction', 2: 'down', 4: 'left', 6: 'right', 8: 'up' };

/** "not the player told him" is no sentence: facts have their own */
const describeNot = (condition: StudioCondition, data: WorldLogicData): string => {
  const words = describeCondition(condition, data);
  if ('kind' in condition && condition.kind === 'pokemon' && words.startsWith(WHO_LABELS.one)) return `nobody${words.slice('one'.length)}`; // "nobody in the party knows Strength"
  if (!('kind' in condition) || condition.kind !== 'fact') return `not ${words}`;
  const verb = ({ known: ['knows', 'does not know'], knows: ['knows', 'does not know'], told: ['told', 'has not told'], from: ['told', 'did not tell'] } as Partial<Record<StudioFactAsk, [string, string]>>)[condition.ask];
  return verb ? words.replace(` ${verb[0]} `, ` ${verb[1]} `) : `not ${words}`;
};

/** One readable line for a condition, as shown on a node */
export const describeCondition = (condition: StudioCondition, data: WorldLogicData): string => {
  if ('all' in condition) return condition.all.length ? condition.all.map((c) => describeCondition(c, data)).join(' and ') : 'always';
  if ('any' in condition) return condition.any.length ? `(${condition.any.map((c) => describeCondition(c, data)).join(' or ')})` : 'never';
  if ('not' in condition) return describeNot(condition.not, data);
  switch (condition.kind) {
    case 'situation':
      return data.row(condition.uid)?.name ?? 'a situation that is gone';
    case 'fact': {
      const name = `“${data.row(condition.uid)?.name ?? (condition.uid === NO_ENTRY ? '?' : 'a fact that is gone')}”`;
      const who = !condition.who || condition.who === 'this' ? 'this person' : data.speakerName(condition.who);
      return {
        known: `the player knows ${name}`,
        heard: `the player heard ${name}, but isn’t sure yet`,
        confirmed: `the player knows that ${name} is true`,
        false: `the player knows that ${name} is false`,
        from: `${who} told the player ${name}`,
        told: `the player told ${who} ${name}`,
        knows: `${who} knows ${name}`,
      }[condition.ask];
    }
    case 'state': {
      const row = data.row(condition.uid);
      const owner = condition.owner === undefined || condition.owner === 'this' ? '' : ` of ${row?.entry.scope === 'character' ? data.speakerName(String(condition.owner)) : String(condition.owner)}`;
      const name = `${row?.name ?? `#${condition.uid}`}${owner}`;
      if (isBandOp(condition.op)) {
        const band = row && data.bands(row.entry).find(({ key }) => key === condition.value)?.name;
        return `${name} is ${condition.op === 'band_ge' ? 'at least ' : condition.op === 'band_le' ? 'at most ' : ''}${band ?? '(a band that is gone)'}`;
      }
      const value = Array.isArray(condition.value) ? condition.value.join('/') : String(condition.value);
      return condition.op === 'is' ? `${name} is ${condition.value === true ? 'on' : 'off'}` : `${name} ${condition.op} ${value}`;
    }
    case 'quest':
      if (condition.is === 'at_stage') return `quest ${data.questName(condition.quest)} at stage ${condition.stage || '?'}`;
      if (condition.is === 'ended_with') return `quest ${data.questName(condition.quest)} ended with ${condition.ending || '?'}`;
      return `quest ${data.questName(condition.quest)} ${condition.is.replace('_', ' ')}`;
    case 'objective':
      return `objective ${condition.key || (condition.index ?? 0) + 1} of ${data.questName(condition.quest)} done`;
    case 'item':
      return `has ${condition.count} ${condition.item || '?'}`;
    case 'pokemon': {
      const species = speciesAsked(condition);
      return species ? `has ${species.pokemon || '?'}` : describePokemon(condition, data);
    }
    case 'badge':
      return `has badge ${condition.badge}`;
    case 'money':
      return `money ${condition.op} ${condition.value}`;
    case 'time':
      return `time ${condition.range}`;
    case 'weekday':
      return `on ${condition.days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')}`;
    case 'chance':
      return `${condition.percent}% chance`;
    case 'happened':
      return describeMemory(condition, data);
    case 'with_player':
      return `${personOr(condition.who, data)} is with the player`;
    case 'inside':
      return `the player is in ${data.places.find(({ id }) => id === condition.place)?.label ?? (condition.place || '?')}`;
    case 'whereabouts': {
      const who = personOr(condition.who, data);
      if (condition.at === 'way') return `${who} is on the way`;
      if (condition.at === 'nowhere') return `${who} is nowhere`;
      return `${who} is at ${condition.at === 'map' ? (condition.map === undefined ? '?' : data.mapName(condition.map)) : data.places.find(({ id }) => id === condition.place)?.label ?? (condition.place || '?')}`;
    }
    case 'period':
      return `it is ${condition.periods.map((period) => periodWords(period).replace(/^(in|during) the |^at /, '')).join(' or ') || '?'}`;
    case 'weather':
      return `the weather is ${condition.weathers.join(' or ') || '?'}`;
    case 'map':
      return `on map ${condition.maps.map((id) => data.maps.find((map) => map.id === id)?.label ?? id).join(' or ') || '?'}`;
    case 'script':
      return `script: ${condition.code}`;
  }
};

const personOr = (who: string | undefined, data: WorldLogicData) => (!who || who === 'this' ? 'this person' : data.speakerName(who));

/** One readable line per effect */
export const describeEffect = (effect: StudioEffect, data: WorldLogicData): string => {
  const name = (uid: number) => data.row(uid)?.name ?? `#${uid}`;
  /** a value kept for each Pokémon: of whom (P1.2) */
  const whose = (owner: unknown, uid: number) => (data.row(uid)?.entry.scope === 'pokemon' ? ` of ${whoWords(owner === 'party' || owner === 'first' || isNamedWho(owner) ? owner : 'chosen', data)}` : '');
  switch (effect.kind) {
    case 'set_state':
      return `${name(effect.uid)}${whose(effect.owner, effect.uid)} = ${effect.value === true ? 'on' : effect.value === false ? 'off' : String(effect.value)}`;
    case 'add_state':
      return `${name(effect.uid)}${whose(effect.owner, effect.uid)} ${effect.amount >= 0 ? '+' : '-'} ${Math.abs(effect.amount)}`;
    case 'toggle_state':
      return `toggle ${name(effect.uid)}${whose(effect.owner, effect.uid)}`;
    case 'fact': {
      const fact = `“${effect.uid === NO_ENTRY ? '?' : name(effect.uid)}”`;
      const who = !effect.who || effect.who === 'this' ? 'this person' : data.speakerName(effect.who);
      return {
        hear: `the player hears ${fact}${effect.who ? ` from ${who}` : ''}`,
        confirm: `the player learns that ${fact} is true`,
        refute: `the player learns that ${fact} is false`,
        tell: `the player tells ${who} ${fact}`,
        learn: `${who} learns ${fact}`,
      }[effect.do];
    }
    case 'give_item':
      return `give ${effect.count} ${effect.item || '?'}`;
    case 'take_item':
      return `take ${effect.count} ${effect.item || '?'}`;
    case 'money':
      return `${effect.amount >= 0 ? '+' : '-'}${Math.abs(effect.amount)} money`;
    case 'give_pokemon':
      return `give ${effect.pokemon || '?'}${effect.nickname ? ` “${effect.nickname}”` : ''} lv ${effect.level}${effect.name ? `, in the story “${effect.name === NO_ENTRY ? '?' : name(effect.name)}”` : ''}${effect.past?.length ? `, who lived through ${effect.past.map((uid) => `“${name(uid)}”`).join(', ')}` : ''}`;
    case 'moment':
      return `${whoWords(effect.who, data)} will remember “${effect.uid === NO_ENTRY ? '?' : name(effect.uid)}”`;
    case 'change_pokemon':
      return describePokemonChange(effect, data);
    case 'quest':
      return describeQuestEffect(effect, data);
    case 'badge':
      return `${effect.take ? 'lose' : 'get'} badge ${effect.badge}${effect.region && effect.region > 1 ? ` of region ${effect.region}` : ''}`;
    case 'companion':
      return `${personOr(effect.who, data)} ${effect.do === 'join' ? 'comes along' : 'stays behind'}`;
    case 'pokedex':
      return 'get the Pokédex';
    case 'heal_party':
      return 'heal the party';
    case 'time':
      return `it is ${effect.to === 'next_morning' ? 'the next morning' : effect.to} now`;
    case 'clock':
      return effect.do === 'stop' ? 'time stands still' : 'time goes on';
    case 'emit':
      return `signal ${effect.signal}`;
    case 'script':
      return `script: ${effect.code}`;
  }
};

const nameIn = (list: { id: string; label: string }[] | undefined, id: string | undefined) => (id ? list?.find((one) => one.id === id)?.label ?? id : '?');
/** “the chosen one learns Strength” (P1.3) */
const describePokemonChange = (effect: Extract<StudioEffect, { kind: 'change_pokemon' }>, data: WorldLogicData): string => {
  const amount = effect.amount ?? 0;
  const what = {
    heal: () => 'is healed',
    hurt: () => `is hurt by ${effect.percent ?? 0} %${effect.fall ? ', and may fall' : ''}`,
    friendship: () => `${amount < 0 ? 'loses' : 'gains'} ${Math.abs(amount)} friendship`,
    exp: () => `gains ${amount} ${effect.unit === 'level' ? `level${amount === 1 ? '' : 's'}` : 'experience'}`,
    learn: () => `learns ${nameIn(data.moveOptions, effect.move)}`,
    forget: () => `forgets ${nameIn(data.moveOptions, effect.move)}`,
    get_item: () => `gets ${effect.item ? data.itemName(effect.item) : '?'} to hold`,
    give_item: () => 'gives the player what it holds',
    nickname: () => (effect.text ? `is nicknamed ${effect.text}` : 'gets a nickname from the player'),
    name: () => `is “${effect.name === undefined || effect.name === NO_ENTRY ? '?' : data.row(effect.name)?.name ?? 'a name that is gone'}” in the story`,
    away: () => 'goes away',
    back: () => 'comes back',
    leave: () => 'leaves for good',
  }[effect.do];
  return `${whoWords(effect.who, data)} ${what()}`;
};

const describeQuestEffect = (effect: Extract<StudioEffect, { kind: 'quest' }>, data: WorldLogicData) => {
  const quest = data.questName(effect.quest);
  switch (effect.action) {
    case 'stage':
      return `quest ${quest} to stage ${effect.stage || '?'}`;
    case 'objective':
      return `objective ${effect.key || (effect.index ?? 0) + 1} of quest ${quest} done`;
    case 'reveal':
      return `reveal objective ${effect.key || (effect.index ?? 0) + 1} of quest ${quest}`;
    case 'count':
      return `${effect.key || '?'} of quest ${quest} ${(effect.amount ?? 1) >= 0 ? '+' : ''}${effect.amount ?? 1}`;
    case 'reward':
      return `give rewards of quest ${quest}`;
    default:
      return `${effect.action} quest ${quest}${effect.ending ? ` (${effect.ending})` : ''}`;
  }
};

/** Body text of the Verdia nodes */
export const summarizeWorldCommand = (command: StudioEventCommand, data: WorldLogicData): string => {
  switch (command.type) {
    case 'condition':
      return `If ${describeCondition(command.condition, data)}`;
    case 'effects':
      return command.effects.length ? command.effects.map((effect) => describeEffect(effect, data)).join('\n') : 'No effect yet';
    case 'once':
      return 'Runs its first output only the first time (per placement)';
    case 'move_event':
      return `${command.target}: ${command.route || '(no steps)'}${command.repeat ? ' — repeats' : ''}`;
    case 'teleport_player':
      if (command.spot) return `To the spot ${data.places.find((place) => place.id === command.spot)?.label ?? `${command.spot} (missing)`}`;
      return `Map ${command.mapId} at ${command.x}, ${command.y}${command.direction ? `, facing ${DIRECTION_NAMES[command.direction]}` : ''}`;
    case 'teleport_event':
      return `${command.target} to ${command.x}, ${command.y}`;
    case 'change_screen_tone':
      return `Tone ${command.red}, ${command.green}, ${command.blue}, gray ${command.gray} over ${command.duration}s`;
    case 'call_event':
      return command.event ? `Run ${command.event} (its "called" start)` : 'Pick an event';
    case 'emit_signal':
      return `${command.signal}${command.subject ? ` ${command.subject}` : ''}`;
    case 'play_conversation':
      return command.conversation ? `Plays ${command.conversation}` : 'Pick a scene';
    case 'say_line':
      return `The best ${command.kind === 'talk' ? 'talk line' : command.kind} that fits now`;
    default:
      return '';
  }
};

/** Labels of the outputs of a node (undefined = the single default output) */
export const worldCommandOutputs = (command: StudioEventCommand): string[] | undefined =>
  command.type === 'play_conversation' ? conversationOutputLabels(command.outcomes) : WORLD_COMMAND_OUTPUTS[command.type];

/** Labels of the outputs of nodes with several */
export const WORLD_COMMAND_OUTPUTS: Partial<Record<StudioEventCommand['type'], string[]>> = {
  condition: ['true', 'false'],
  once: ['first time', 'already done'],
  say_line: ['said', 'nothing to say'],
};
