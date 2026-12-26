import type { StudioEvent } from '@modelEntities/event/event';
import type { StudioEventCommandType } from '@modelEntities/event/command';
import { INTERACTION_TRIGGERS, RUNTIME_TRIGGERS } from '@modelEntities/event/startCommands/start';
import { unknownRouteWords } from '@modelEntities/event/worldCommands/worldCommands';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { effectProblems } from '@components/worldLogic/EffectEditor';
import type { StudioCharacter } from '@modelEntities/character';
import type { StudioCharacterType } from '@modelEntities/characterType';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { memoryReferenceProblems } from '@utils/lines/lineProblems';
import type { StudioQuest } from '@modelEntities/quest';
import { questReferenceProblems } from '@utils/quests/questProblems';
import { conversationOutcomes, type StudioConversation } from '@modelEntities/conversation';
import { sameOutcomes } from '@utils/dialogue/conversationOutputs';

/** Characters and conversations of the project (milestone 3), for the checks that need them */
export type DialogueData = {
  characters: Record<string, StudioCharacter>;
  conversations: Record<string, StudioConversation>;
  /** milestone 4: conditions and effects that name a deleted quest, stage, objective or ending */
  quests?: Record<string, StudioQuest>;
  /** H1: background types, and the names memory questions are checked against */
  characterTypes?: Record<string, StudioCharacterType>;
  data?: WorldLogicData;
};

/** Node types the game runs (PSDK fork, World::EventCompiler); every other node is skipped there */
export const RUNTIME_COMMANDS: ReadonlySet<StudioEventCommandType> = new Set<StudioEventCommandType>([
  'start', 'show_message', 'show_choice', 'wait_for_set_time', 'stop_event_execution', 'play_sound', 'stop_sounds',
  'memorize_background_sounds', 'restore_background_sounds', 'wait_move_completion', 'start_quest', 'complete_quest', 'fail_quest',
  'manage_access_save_menu', 'manage_access_main_menu', 'open_save_menu', 'return_to_title_screen', 'show_screen_animation',
  'insert_script', 'condition', 'effects', 'once', 'move_event', 'teleport_player', 'teleport_event', 'change_screen_tone',
  'call_event', 'emit_signal', 'play_conversation', 'say_line',
]);

export type WorldEventProblem = { text: string; nodeId?: string };

/** What would not work in the game, explained for the author (shown in the event's Problems section) */
export const worldEventProblems = (event: StudioEvent, knownEvents: string[], mapIds: number[], dialogue?: DialogueData): WorldEventProblem[] => {
  const problems: WorldEventProblem[] = [];
  const character = 'character' in event ? event.character : '';
  if (dialogue && character && !dialogue.characters[character]) problems.push({ text: `This event is ${character}, who is not in the Characters database.` });
  const type = 'characterType' in event ? event.characterType : '';
  if (dialogue?.characterTypes && type && !dialogue.characterTypes[type]) problems.push({ text: `This event is a ${type}, which is not in the background types.` });
  const speaker = character ? dialogue?.characters[character] : dialogue?.characterTypes?.[type];
  const hasLines = !!speaker && (speaker.lines.length > 0 || ('barks' in speaker && speaker.barks.length > 0));
  if (dialogue?.data) memoryReferenceProblems(event, dialogue.data).forEach((text) => problems.push({ text }));
  if (dialogue?.quests) questReferenceProblems(event, dialogue.quests).forEach((text) => problems.push({ text }));
  const states = event.states ?? [];
  const commands = Object.entries(event.commands).filter((pair): pair is [string, NonNullable<(typeof pair)[1]>] => !!pair[1]);
  const starts = commands.filter(([, command]) => command.type === 'start');
  if (!states.length) problems.push({ text: 'No state: the game shows nothing for this event. Add a state.' });
  // someone with lines needs no graph: talking to them says a line
  if (!starts.length && !hasLines) problems.push({ text: 'No start node: nothing in the graph can run.' });

  const interaction = new Map<string, number>();
  starts.forEach(([id, command]) => {
    if (command.type !== 'start') return;
    if (!RUNTIME_TRIGGERS.includes(command.trigger)) problems.push({ nodeId: id, text: `Start "${command.trigger}" is not run by the game yet.` });
    if (command.state !== 'any' && !states.some((state) => state.id === command.state)) problems.push({ nodeId: id, text: 'A start belongs to a deleted state.' });
    if (command.trigger === 'signal' && !command.signal) problems.push({ nodeId: id, text: 'An "on signal" start has no signal.' });
    if (INTERACTION_TRIGGERS.includes(command.trigger) && command.state !== 'any') interaction.set(command.state, (interaction.get(command.state) ?? 0) + 1);
  });
  interaction.forEach((count, stateId) => {
    if (count > 1) {
      const name = states.find((state) => state.id === stateId)?.name ?? stateId;
      problems.push({ text: `State "${name}" has ${count} talk/touch/step on/auto starts; only the first one is used.` });
    }
  });
  states.forEach((state) => conditionProblems(state.condition, `state "${state.name}"`).forEach((text) => problems.push({ text })));

  // nodes the starts never reach
  const reached = new Set<string>();
  const queue = starts.map(([id]) => id);
  while (queue.length) {
    const id = queue.pop() as string;
    if (reached.has(id)) continue;
    reached.add(id);
    Object.values(event.commands[id as keyof typeof event.commands]?.connections ?? {}).forEach((connection) => connection && queue.push(connection.target));
  }
  commands.forEach(([id, command]) => {
    if (!reached.has(id)) problems.push({ nodeId: id, text: `A "${command.type}" node is not connected to any start.` });
    if (!RUNTIME_COMMANDS.has(command.type)) problems.push({ nodeId: id, text: `"${command.type}" is not available in the game yet (skipped).` });
    switch (command.type) {
      case 'condition':
        conditionProblems(command.condition).forEach((text) => problems.push({ nodeId: id, text }));
        break;
      case 'effects':
        effectProblems(command.effects).forEach((text) => problems.push({ nodeId: id, text }));
        break;
      case 'call_event':
        if (!command.event) problems.push({ nodeId: id, text: 'A "call an event" node has no event.' });
        else if (!knownEvents.includes(command.event)) problems.push({ nodeId: id, text: `Calls ${command.event}, which does not exist.` });
        break;
      case 'teleport_player':
        if (!mapIds.includes(command.mapId)) problems.push({ nodeId: id, text: `Teleports to map ${command.mapId}, which does not exist.` });
        break;
      case 'move_event': {
        const unknown = unknownRouteWords(command.route);
        if (unknown.length) problems.push({ nodeId: id, text: `Unknown route words: ${unknown.join(', ')}` });
        break;
      }
      case 'show_message':
        if (dialogue && command.character && !dialogue.characters[command.character])
          problems.push({ nodeId: id, text: `A message is spoken by ${command.character}, who is not in the Characters database.` });
        break;
      case 'play_conversation': {
        if (!command.conversation) {
          problems.push({ nodeId: id, text: 'A "conversation" node has no conversation.' });
          break;
        }
        if (!dialogue) break;
        const conversation = dialogue.conversations[command.conversation];
        if (!conversation) problems.push({ nodeId: id, text: `Plays ${command.conversation}, which does not exist.` });
        else if (!sameOutcomes(conversationOutcomes(conversation), command.outcomes))
          problems.push({ nodeId: id, text: `The outcomes of ${command.conversation} changed: open the node and close it to update its outputs.` });
        break;
      }
      case 'say_line':
        if (!character && !type) problems.push({ nodeId: id, text: '"Say a line" needs to know who speaks: choose who this event is.' });
        else if (speaker && !speaker.lines.some((line) => line.kind === command.kind))
          problems.push({ nodeId: id, text: `"Say a line": ${character || type} has no ${command.kind === 'talk' ? 'talk line' : command.kind}.` });
        break;
      case 'emit_signal':
        if (!/^custom\.[a-z0-9_.]+$/.test(command.signal)) problems.push({ nodeId: id, text: 'Signal names start with custom.' });
        break;
    }
  });
  return problems;
};
