import type { StudioEventCommand } from '@modelEntities/event/command';
import { isBandOp, type StudioCondition, type StudioEffect } from '@modelEntities/worldLogic';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeMemory, periodWords } from '@utils/memory/memoryThings';
import { conversationOutputLabels } from '@utils/dialogue/conversationOutputs';

const DIRECTION_NAMES: Record<number, string> = { 0: 'same direction', 2: 'down', 4: 'left', 6: 'right', 8: 'up' };

/** One readable line for a condition, as shown on a node */
export const describeCondition = (condition: StudioCondition, data: WorldLogicData): string => {
  if ('all' in condition) return condition.all.length ? condition.all.map((c) => describeCondition(c, data)).join(' and ') : 'always';
  if ('any' in condition) return condition.any.length ? `(${condition.any.map((c) => describeCondition(c, data)).join(' or ')})` : 'never';
  if ('not' in condition) return `not ${describeCondition(condition.not, data)}`;
  switch (condition.kind) {
    case 'situation':
      return data.row(condition.uid)?.name ?? 'a situation that is gone';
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
    case 'pokemon':
      return `has ${condition.pokemon || '?'}`;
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

/** One readable line per effect */
export const describeEffect = (effect: StudioEffect, data: WorldLogicData): string => {
  const name = (uid: number) => data.row(uid)?.name ?? `#${uid}`;
  switch (effect.kind) {
    case 'set_state':
      return `${name(effect.uid)} = ${effect.value === true ? 'on' : effect.value === false ? 'off' : String(effect.value)}`;
    case 'add_state':
      return `${name(effect.uid)} ${effect.amount >= 0 ? '+' : '-'} ${Math.abs(effect.amount)}`;
    case 'toggle_state':
      return `toggle ${name(effect.uid)}`;
    case 'give_item':
      return `give ${effect.count} ${effect.item || '?'}`;
    case 'take_item':
      return `take ${effect.count} ${effect.item || '?'}`;
    case 'money':
      return `${effect.amount >= 0 ? '+' : '-'}${Math.abs(effect.amount)} money`;
    case 'give_pokemon':
      return `give ${effect.pokemon || '?'} lv ${effect.level}`;
    case 'quest':
      return describeQuestEffect(effect, data);
    case 'heal_party':
      return 'heal the party';
    case 'emit':
      return `signal ${effect.signal}`;
    case 'script':
      return `script: ${effect.code}`;
  }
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
      return command.conversation ? `Plays ${command.conversation}` : 'Pick a conversation';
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
