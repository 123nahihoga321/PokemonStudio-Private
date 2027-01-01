import type {
  BUBBLES, StudioBubbleBlock, StudioCameraBlock, StudioConversationBlock, StudioConversationBlockKind, StudioExtra, StudioLook, StudioPersonBlock, StudioScreenBlock, StudioSoundChannel, StudioWalkBlock,
} from '@modelEntities/conversation';
import { EVERYONE } from '@modelEntities/conversation';
import { isOwn, OWN_CHOSEN, OWN_FIRST, OWN_PARTY, ownNamed, ownUid } from '@modelEntities/ownPokemon';
import type { StudioDoorTarget } from '@modelEntities/job';
import { NO_ENTRY } from '@modelEntities/worldLogic';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeAsk } from '@utils/memory/pokemonQuestions';
import { createBlock, type ConversationIds } from './blockTree';
import { headingWords, type Step } from './sceneRows';
import { beginOrder } from './together';

// The one list of what a scene can do, for the chips of the scene page and for its menu ("/"). A new kind of block adds its icon and
// name to STEP_LABELS, its shortest words to `chipOf`, and one or more entries to STEP_MENU.

type Block = StudioConversationBlock;
type BlockOf<K extends StudioConversationBlockKind> = Extract<Block, { kind: K }>;

export const STEP_LABELS: Record<StudioConversationBlockKind, { icon: string; name: string }> = {
  line: { icon: '❝', name: 'Words' },
  choice: { icon: '❯', name: 'Question' },
  wait: { icon: '⏱', name: 'Wait' },
  bubble: { icon: '❗', name: 'Bubble' },
  sound: { icon: '♪', name: 'Sound' },
  screen: { icon: '◼', name: 'Screen' },
  picture: { icon: '▣', name: 'Picture' },
  effects: { icon: '✦', name: 'Changes' },
  go_to: { icon: '→', name: 'Go to' },
  battle: { icon: '⚔', name: 'Battle' },
  choose_pokemon: { icon: '☝', name: 'Choose a Pokémon' },
  branch: { icon: '◇', name: 'If / else' },
  scene: { icon: '▶', name: 'Another scene' },
  jump: { icon: '↩', name: 'Back to' },
  end: { icon: '■', name: 'End' },
  walk: { icon: '🚶', name: 'Walk' },
  turn: { icon: '👀', name: 'Look' },
  person: { icon: '👤', name: 'Come in / leave' },
  hop: { icon: '⤴', name: 'Hop' },
  pose: { icon: '🧎', name: 'Pose' },
  camera: { icon: '🎥', name: 'Camera' },
  elsewhere: { icon: '◫', name: 'Meanwhile' },
  gather: { icon: '🐾', name: 'The party gathers' },
  together: { icon: '⧉', name: 'At the same time' },
};
/** Somebody comes along with the player, or stays behind: a change like others, but one about people */
const ALONG = '👣';
/** A change of the time (H3.2a) */
const TIME = '🕗';
export const SIDES: Record<number, string> = { 2: 'down', 4: 'left', 6: 'right', 8: 'up' };

/** Colours the screen can take; all can be changed afterwards */
export const TONES: Record<string, { label: string; color: number[] }> = {
  night: { label: 'night', color: [-85, -85, -20, 0] },
  sunset: { label: 'sunset', color: [40, -20, -50, 0] },
  memory: { label: 'a memory (grey)', color: [0, 0, 0, 200] },
  danger: { label: 'danger (red)', color: [80, -60, -60, 0] },
  white: { label: 'white', color: [255, 255, 255, 0] },
};
export const FLASHES: Record<string, { label: string; color: number[] }> = {
  white: { label: 'white', color: [255, 255, 255, 255] },
  red: { label: 'red', color: [255, 60, 60, 200] },
  yellow: { label: 'yellow', color: [255, 230, 120, 220] },
};
export const BUBBLE_LABELS: Record<(typeof BUBBLES)[number], string> = {
  exclamation: '❗ surprised', exclamation2: '‼ shocked', interrogation: '❓ question', music: '♪ humming', love: '♥ in love', joy: '😄 joy', happy: '🙂 happy', sad: '😢 sad', angry: '💢 angry', sulk: '😒 sulking', nocomment: '… speechless', poison: '☠ poisoned',
};
export const CHANNELS: Record<StudioSoundChannel, { label: string; folder: string; extensions: string[] }> = {
  se: { label: 'a sound', folder: 'audio/se', extensions: ['.ogg', '.mp3', '.wav'] },
  me: { label: 'a jingle', folder: 'audio/me', extensions: ['.ogg', '.mp3', '.wav', '.mid'] },
  bgm: { label: 'music', folder: 'audio/bgm', extensions: ['.ogg', '.mp3', '.wav', '.mid'] },
  bgs: { label: 'background noise', folder: 'audio/bgs', extensions: ['.ogg', '.mp3', '.wav'] },
};
const toneName = (color: number[] | undefined) => Object.values(TONES).find((tone) => tone.color.every((part, i) => part === color?.[i]))?.label.replace(/ \(.*/, '');

/** What chips and the menu need to know about the project */
export type StepNames = {
  data: WorldLogicData;
  /** short name of a place; undefined: it does not exist */
  place: (to: StudioDoorTarget) => string | undefined;
  /** people and things only this scene has */
  extras?: StudioExtra[];
  /** named spots of the project's maps */
  spots?: { name: string; at: StudioDoorTarget }[];
  /** what “this person” is, when it is no person: the place to rest that plays the scene (P2) */
  self?: string;
};

/** The player's own Pokémon a step can be about (P2), by what it calls them; the party only where several can do it */
export const ownPeople = (data: Pick<WorldLogicData, 'named'>, party = false): { key: string; name: string }[] => [
  { key: OWN_CHOSEN, name: 'the chosen Pokémon' },
  { key: OWN_FIRST, name: 'the first in the party' },
  ...(data.named ?? []).map(({ entry, name }) => ({ key: ownNamed(entry.uid), name: `${shortName(name)} ☆` })),
  ...(party ? [{ key: OWN_PARTY, name: 'everybody in the party' }] : []),
];
/** Without the folder */
const shortName = (name: string) => name.split('/').pop() ?? name;
export const ownName = (key: string, data: Pick<WorldLogicData, 'named' | 'row'>) => {
  const uid = ownUid(key);
  if (uid !== undefined) return shortName(data.row(uid)?.name ?? 'a name that does not exist');
  return ownPeople({ named: [] }, true).find((one) => one.key === key)?.name ?? key;
};

/** What a chip calls somebody */
export const personName = (key: string, { data, extras, self }: Pick<StepNames, 'data' | 'extras' | 'self'>) => {
  if (key === 'player') return 'player';
  if (key === EVERYONE) return 'everyone';
  if (key === 'this' || !key) return self ?? 'this person';
  if (isOwn(key)) return ownName(key, data);
  if (key.startsWith('+')) return extras?.find((extra) => `+${extra.key}` === key)?.name ?? key.slice(1);
  return data.speakerName(key);
};
const targetName = (to: StudioWalkBlock['to'] | StudioCameraBlock['to'], names: StepNames) => {
  if (!to) return '?';
  if (to.kind === 'place') {
    const name = names.place(to.at);
    if (!name || to.at.spot) return name ?? '?';
    return to.at.door ? 'a door' : `${to.at.x}, ${to.at.y}`; // the name of the map would say nothing: it is the one the scene is on
  }
  return 'who' in to ? personName(to.who, names) : '';
};
const looks = (look: StudioLook, names: StepNames) => ('direction' in look ? SIDES[look.direction] : `${look.away ? 'away from' : 'at'} ${personName(look.who, names)}`);
const who = (key: string, names: StepNames) => (key === 'this' || !key ? '' : personName(key, names));

/** The shortest words that say what a step does */
export const chipOf = ({ block, through }: Step, names: StepNames): { icon: string; text: string } => {
  const { data } = names;
  const { icon } = STEP_LABELS[block.kind];
  const say = (text: string, own = icon) => ({ icon: own, text });
  switch (block.kind) {
    case 'wait':
      return say(`wait ${block.seconds} s`);
    case 'sound':
      if (block.do === 'cry' && block.who) return say(`cry of ${ownName(block.who, data)}`);
      if (block.do === 'cry') return say(block.creature ? `cry of ${block.creature}` : 'a cry');
      if (block.do === 'map_music') return say('the map’s music');
      if (block.do === 'stop') return say(`${{ se: 'sounds', me: 'jingle', bgm: 'music', bgs: 'noise' }[block.channel]} off`);
      return say(`${{ se: '', me: 'jingle ', bgm: 'music ', bgs: 'noise ' }[block.channel]}${block.file || '?'}`);
    case 'screen':
      return {
        dark: say('dark'),
        normal: say('back to normal', '◻'),
        tone: say(toneName(block.color) ?? 'colour', '◐'),
        flash: say('flash', '⚡'),
        shake: say('shake', '≋'),
        bars: say('black bars', '▬'),
        bars_away: say('bars away', '▭'),
      }[block.do];
    case 'bubble':
      return say(who(block.who, names) || BUBBLE_LABELS[block.emotion].split(' ').slice(1).join(' '), BUBBLE_LABELS[block.emotion].split(' ')[0]);
    case 'picture':
      return say(block.do === 'hide' ? 'picture away' : block.file || '?');
    case 'effects':
      return say(block.effects.map((effect) => describeEffect(effect, data)).join(', ') || 'nothing yet', !block.effects.length ? icon : block.effects.every(({ kind }) => kind === 'companion') ? ALONG : block.effects.every(({ kind }) => kind === 'time' || kind === 'clock') ? TIME : icon);
    case 'go_to':
      return say(`${(block.to && names.place(block.to)) || '?'}${through === undefined ? '' : ', through black'}`);
    case 'battle':
      return say(`${(block.with === 'wild' ? block.creature && `${block.creature} ${block.level}` : block.trainer && data.trainerName(block.trainer)) || '?'}${block.canLose ? ', may lose' : ''}`);
    case 'choose_pokemon':
      return say(`the player chooses a Pokémon${block.asks.length ? ` that ${block.asks.map((ask) => describeAsk(ask, data)).join(' and ')}` : ''}`);
    case 'branch':
      return say(`if ${describeCondition(block.condition, data)}`);
    case 'scene':
      return say(block.scene || '?');
    case 'jump':
      return say(`back to ${block.target ? headingWords(block.target) : '?'}`);
    case 'end':
      return say(block.outcome ? `end: ${block.outcome}` : 'end');
    case 'walk':
      return say(walkText(block, names));
    case 'turn':
      return say(`${personName(block.who, names)} ${block.keep ? 'keeps looking' : 'looks'} ${looks(block.look, names)}`);
    case 'person':
      return say(`${personName(block.who, names)} ${block.do === 'disappear' ? 'is gone' : `appears${block.to ? '' : ' ?'}`}`);
    case 'hop':
      return say(`${personName(block.who, names)} hops${block.times > 1 ? ` ${block.times} ×` : ''}`);
    case 'pose':
      return say(`${personName(block.who, names)} ${block.do === 'end' ? 'ends the pose' : `poses: ${block.picture.replace(/\.png$/i, '') || '?'}`}`);
    case 'camera':
      if (block.do === 'back') return say('back');
      return say(`${block.do === 'follow' ? 'follows ' : ''}${targetName(block.to, names)}${block.wait ? '' : ' …'}`);
    case 'gather':
      return say(`the party gathers ${!block.around ? '?' : block.around.kind === 'person' ? `around ${personName(block.around.who, names)}` : `at ${targetName(block.around, names)}`}${block.fallen ? '' : ', without the fallen'}`);
    case 'elsewhere':
      return say(block.do === 'back' ? 'back to the player' : `meanwhile: ${(block.to && names.place(block.to)) || '?'}`);
    case 'together': {
      const parts = beginOrder(block.blocks).map((part) => (part.kind === 'line' ? { icon: '❝', text: 'words' } : chipOf({ ids: [part.id], block: part }, names)));
      const shown = parts.slice(0, 3).map(({ icon: own, text }) => `${own} ${text}`);
      return say(parts.length ? `${shown.join(' + ')}${parts.length > 3 ? ` + ${parts.length - 3} more` : ''}` : 'nothing yet');
    }
    case 'line':
    case 'choice':
      return say(STEP_LABELS[block.kind].name);
  }
};

/** "Vex → the gate", "Vex runs → Doran …": the dots say that the scene goes on meanwhile */
const walkText = ({ who: key, to, pace, wait }: StudioWalkBlock, names: StepNames) => {
  const name = `${personName(key, names)}${{ slow: ' slowly', walk: '', run: ' runs' }[pace]}`;
  const where = () => {
    if (to?.kind === 'out') return `${name}${pace === 'run' ? ' out of the picture' : ' leaves the picture'}`;
    if (to?.kind === 'behind') return `${name} behind ${personName(to.who, names)}`;
    if (to?.kind === 'steps') return `${name} ${to.count} ${{ 2: '↓', 4: '←', 6: '→', 8: '↑' }[to.direction]}`;
    return `${name} → ${targetName(to, names)}`;
  };
  return `${where()}${wait ? '' : ' …'}`;
};

export type MenuGroup = 'Say' | 'People' | 'Show' | 'Pokémon' | 'Change the world' | 'Order';
/** `special`: things that are written on the page and not a block of their own */
export type MenuEntry = {
  id: string;
  group: MenuGroup;
  icon: string;
  name: string;
  /** more words to find it by */
  words?: string;
  special?: 'line' | 'answer' | 'heading';
  make?: (ids: ConversationIds) => Block[];
};

const block = <K extends StudioConversationBlockKind>(kind: K, patch: Partial<BlockOf<K>> = {}) => (ids: ConversationIds): Block[] => [{ ...createBlock(kind, ids, ''), ...patch } as Block];
const screen = (action: StudioScreenBlock['do'], patch: Partial<StudioScreenBlock> = {}) => block('screen', { do: action, ...patch });

export const STEP_MENU: MenuEntry[] = [
  { id: 'line', group: 'Say', icon: '❝', name: 'Words', words: 'line say text talk speak', special: 'line' },
  { id: 'answer', group: 'Say', icon: '❯', name: 'Question with answers', words: 'choice answer option ask >', special: 'answer' },

  { id: 'walk', group: 'People', icon: '🚶', name: 'Somebody walks', words: 'walk move go run come', make: block('walk') },
  { id: 'behind', group: 'People', icon: '🚶', name: 'Somebody walks behind another', words: 'follow lead heels', make: block('walk', { to: { kind: 'behind', who: 'player' }, wait: false }) },
  { id: 'out', group: 'People', icon: '🚶', name: 'Somebody leaves the picture', words: 'walk exit away out', make: block('walk', { to: { kind: 'out' } }) },
  { id: 'turn', group: 'People', icon: '👀', name: 'Somebody looks somewhere', words: 'turn face direction', make: block('turn') },
  { id: 'appear', group: 'People', icon: '👤', name: 'Somebody appears', words: 'come in enter show extra guard', make: block('person') },
  { id: 'gone', group: 'People', icon: '👤', name: 'Somebody is gone', words: 'disappear vanish leave hide', make: block('person', { do: 'disappear' }) },
  { id: 'hop', group: 'People', icon: '⤴', name: 'Somebody hops', words: 'jump joy fright', make: block('hop') },
  { id: 'pose', group: 'People', icon: '🧎', name: 'Somebody takes a pose', words: 'kneel lie sit hold picture animation', make: block('pose') },
  { id: 'pose_end', group: 'People', icon: '🧎', name: 'Somebody ends the pose', words: 'stand up picture', make: block('pose', { do: 'end' }) },
  { id: 'join', group: 'People', icon: ALONG, name: 'Somebody comes along with the player', words: 'follow join companion party walk behind', make: block('effects', { effects: [{ kind: 'companion', do: 'join' }] }) },
  { id: 'stay', group: 'People', icon: ALONG, name: 'Somebody stays behind', words: 'leave part companion no longer follows', make: block('effects', { effects: [{ kind: 'companion', do: 'leave' }] }) },
  { id: 'turn_all', group: 'People', icon: '👀', name: 'Everyone looks at somebody', words: 'turn face crowd all', make: block('turn', { who: EVERYONE, look: { who: 'player', away: false } }) },
  { id: 'camera', group: 'Show', icon: '🎥', name: 'Camera looks at a place', words: 'scroll pan view', make: block('camera') },
  { id: 'camera_follow', group: 'Show', icon: '🎥', name: 'Camera follows somebody', words: 'scroll view', make: block('camera', { do: 'follow' }) },
  { id: 'camera_back', group: 'Show', icon: '🎥', name: 'Camera back to the player', words: 'scroll view', make: block('camera', { do: 'back' }) },
  { id: 'elsewhere', group: 'Show', icon: '◫', name: 'Meanwhile, somewhere else', words: 'elsewhere another map place cutaway without the player villain', make: block('elsewhere') },
  { id: 'elsewhere_back', group: 'Show', icon: '◫', name: 'Back to the player, from somewhere else', words: 'elsewhere meanwhile return', make: block('elsewhere', { do: 'back' }) },

  { id: 'dark', group: 'Show', icon: '◼', name: 'Screen goes dark', words: 'black fade out', make: screen('dark') },
  { id: 'normal', group: 'Show', icon: '◻', name: 'Screen back to normal', words: 'light fade in', make: screen('normal') },
  { id: 'wait', group: 'Show', icon: '⏱', name: 'Wait', words: 'pause time seconds', make: block('wait') },
  { id: 'bubble', group: 'Show', icon: '❗', name: 'Bubble over someone', words: 'emotion balloon surprised', make: block('bubble') },
  { id: 'sound', group: 'Show', icon: '♪', name: 'Sound', words: 'noise effect se', make: block('sound') },
  { id: 'music', group: 'Show', icon: '♪', name: 'Music', words: 'bgm song', make: block('sound', { channel: 'bgm' }) },
  { id: 'jingle', group: 'Show', icon: '♪', name: 'Jingle', words: 'me fanfare', make: block('sound', { channel: 'me' }) },
  { id: 'noise', group: 'Show', icon: '♪', name: 'Background noise', words: 'bgs rain wind ambience', make: block('sound', { channel: 'bgs' }) },
  { id: 'cry', group: 'Show', icon: '♪', name: 'Cry of a Pokémon', words: 'pokemon sound', make: block('sound', { do: 'cry' }) },
  { id: 'music_off', group: 'Show', icon: '♪', name: 'Music off', words: 'stop silence', make: block('sound', { do: 'stop', channel: 'bgm' }) },
  { id: 'map_music', group: 'Show', icon: '♪', name: 'The map’s music again', words: 'back', make: block('sound', { do: 'map_music' }) },
  { id: 'picture', group: 'Show', icon: '▣', name: 'Picture', words: 'image show letter', make: block('picture') },
  { id: 'picture_off', group: 'Show', icon: '▣', name: 'Picture away', words: 'image hide remove', make: block('picture', { do: 'hide' }) },
  { id: 'tone', group: 'Show', icon: '◐', name: 'Screen takes a colour', words: 'tone tint night sunset memory grey color', make: screen('tone', { color: TONES.night.color }) },
  { id: 'flash', group: 'Show', icon: '⚡', name: 'Flash', words: 'lightning screen', make: screen('flash', { color: FLASHES.white.color, seconds: 0.3 }) },
  { id: 'bars', group: 'Show', icon: '▬', name: 'Black bars', words: 'cinema film letterbox widescreen cutscene screen', make: screen('bars') },
  { id: 'bars_away', group: 'Show', icon: '▭', name: 'Black bars away', words: 'cinema film letterbox remove', make: screen('bars_away') },
  { id: 'shake', group: 'Show', icon: '≋', name: 'Shake', words: 'earthquake screen', make: screen('shake', { power: 5 }) },

  {
    id: 'go_through', group: 'Change the world', icon: '→', name: 'Go to a place, through black', words: 'teleport map transfer warp dark',
    make: (ids) => [...screen('dark')(ids), ...block('go_to')(ids), ...screen('normal')(ids)],
  },
  { id: 'go_to', group: 'Change the world', icon: '→', name: 'Go to a place', words: 'teleport map transfer warp', make: block('go_to') },
  { id: 'battle', group: 'Change the world', icon: '⚔', name: 'Battle with a trainer', words: 'fight', make: block('battle') },
  { id: 'wild', group: 'Change the world', icon: '⚔', name: 'Battle with a wild Pokémon', words: 'fight pokemon', make: block('battle', { with: 'wild' }) },
  { id: 'gather', group: 'Pokémon', icon: '🐾', name: 'The party gathers', words: 'pokemon own all come out around fire camp everybody', make: block('gather') },
  { id: 'gather_gone', group: 'Pokémon', icon: '👤', name: 'Everybody in the party is gone', words: 'pokemon own all disappear leave back camp', make: block('person', { do: 'disappear', who: OWN_PARTY, seconds: 0.3 }) },
  { id: 'own_appears', group: 'Pokémon', icon: '👤', name: 'One of the player’s own Pokémon appears', words: 'pokemon party chosen first come out show', make: block('person', { who: OWN_CHOSEN, to: { kind: 'person', who: 'player', side: 'any' }, seconds: 0.3 }) },
  { id: 'choose_pokemon', group: 'Pokémon', icon: '☝', name: 'The player chooses a Pokémon', words: 'pick choose select party which pokemon', make: block('choose_pokemon') },
  { id: 'change_pokemon', group: 'Pokémon', icon: '✦', name: 'Something happens to a Pokémon', words: 'change pokemon heal hurt learn move nickname item friendship experience level', make: block('effects', { effects: [{ kind: 'change_pokemon', who: 'chosen', do: 'heal' }] }) },
  { id: 'pokemon_away', group: 'Pokémon', icon: '✦', name: 'A Pokémon goes away or comes back', words: 'pokemon leave away return back named', make: block('effects', { effects: [{ kind: 'change_pokemon', who: `named:${NO_ENTRY}`, do: 'away' }] }) },
  { id: 'pokemon_name', group: 'Pokémon', icon: '✦', name: 'A Pokémon gets a name in the story', words: 'pokemon named call starter', make: block('effects', { effects: [{ kind: 'change_pokemon', who: 'chosen', do: 'name', name: NO_ENTRY }] }) },
  { id: 'time', group: 'Change the world', icon: TIME, name: 'It is … now', words: 'time hour night morning evening day clock later sleep', make: block('effects', { effects: [{ kind: 'time', to: 'night' }] }) },
  { id: 'time_stop', group: 'Change the world', icon: TIME, name: 'Time stands still', words: 'clock stop freeze hour', make: block('effects', { effects: [{ kind: 'clock', do: 'stop' }] }) },
  { id: 'time_go', group: 'Change the world', icon: TIME, name: 'Time goes on', words: 'clock start again hour', make: block('effects', { effects: [{ kind: 'clock', do: 'go' }] }) },
  { id: 'effects', group: 'Change the world', icon: '✦', name: 'Give, take or change something', words: 'effects item money quest flag meter fact badge heal set then', make: block('effects') },

  { id: 'together', group: 'Order', icon: '⧉', name: 'At the same time', words: 'together timeline parallel at once simultaneously while', make: block('together') },
  { id: 'heading', group: 'Order', icon: '#', name: 'Heading: names what follows', words: 'label part title chapter #', special: 'heading' },
  { id: 'branch', group: 'Order', icon: '◇', name: 'If / else', words: 'condition when branch', make: block('branch') },
  { id: 'jump', group: 'Order', icon: '↩', name: 'Back to a heading', words: 'jump repeat again loop label', make: block('jump') },
  { id: 'scene', group: 'Order', icon: '▶', name: 'Play another scene', words: 'inner call', make: block('scene') },
  { id: 'end', group: 'Order', icon: '■', name: 'End the scene here', words: 'stop finish outcome', make: block('end') },
];

/** Names of the project's sound files, by where they are played */
export type SoundFiles = Partial<Record<StudioSoundChannel, string[]>>;

/** Entries that already say with whom, which file, over whom: "battle vex", "knock", "bubble player angry" */
export const namedEntries = ({ data, extras }: StepNames, sounds: SoundFiles, headings: string[]): MenuEntry[] => [
  ...headings.map((label): MenuEntry => ({ id: `jump:${label}`, group: 'Order', icon: '↩', name: `Back to “${headingWords(label)}”`, words: 'jump', make: block('jump', { target: label }) })),
  ...(Object.keys(CHANNELS) as StudioSoundChannel[]).flatMap((channel) =>
    (sounds[channel] ?? []).map((file): MenuEntry => ({ id: `${channel}:${file}`, group: 'Show', icon: '♪', name: `${{ se: 'Sound', me: 'Jingle', bgm: 'Music', bgs: 'Noise' }[channel]} ${file}`, words: channel, make: block('sound', { channel, file }) })),
  ),
  ...data.trainerOptions.map(({ id, label }): MenuEntry => ({ id: `trainer:${id}`, group: 'Change the world', icon: '⚔', name: `Battle with ${label}`, words: `fight trainer ${id}`, make: block('battle', { trainer: id }) })),
  ...ownPeople(data).map(({ key, name }): MenuEntry => ({ id: `cry:${key}`, group: 'Show', icon: '♪', name: `Cry of ${name}`, words: 'sound pokemon', make: block('sound', { do: 'cry', who: key }) })),
  ...(['this', 'player', EVERYONE, ...ownPeople(data, true).map(({ key }) => key), ...(extras ?? []).map(({ key }) => `+${key}`), ...data.speakers.map(({ key }) => key)] as string[]).flatMap((key) =>
    (Object.keys(BUBBLE_LABELS) as StudioBubbleBlock['emotion'][]).map((emotion): MenuEntry => {
      const [icon, ...words] = BUBBLE_LABELS[emotion].split(' ');
      return { id: `bubble:${key}:${emotion}`, group: 'Show', icon, name: `Bubble over ${key === 'this' ? 'this person' : key === 'player' ? 'the player' : personName(key, { data, extras })}: ${words.join(' ')}`, words: emotion, make: block('bubble', { who: key, emotion }) };
    }),
  ),
  ...data.conversations.map((scene): MenuEntry => ({ id: `scene:${scene}`, group: 'Order', icon: '▶', name: `Play ${scene}`, words: 'scene', make: block('scene', { scene }) })),
  ...data.creatures.flatMap((creature): MenuEntry[] => [
    { id: `cry:${creature}`, group: 'Show', icon: '♪', name: `Cry of ${creature}`, words: 'sound', make: block('sound', { do: 'cry', creature }) },
    { id: `wild:${creature}`, group: 'Change the world', icon: '⚔', name: `Battle with a wild ${creature}`, words: 'fight', make: block('battle', { with: 'wild', creature }) },
  ]),
];

/** How the menu calls somebody at the start of an entry */
const subject = (key: string, names: StepNames) => (key === 'this' ? 'This person' : key === 'player' ? 'The player' : isOwn(key) ? personName(key, names).replace(/^the/, 'The') : personName(key, names));

/**
 * Who does what, where: "vex gate", "vex runs doran", "camera gate". Everybody times every place would be too many to search, so only
 * those are made whose names begin with a word that was typed
 */
export const directedEntries = (query: string, names: StepNames): MenuEntry[] => {
  const typed = plain(query).split(/\s+/).filter(Boolean);
  /** position of the first typed word that begins a word of the name; -1: none does */
  const heard = (name: string) => {
    const parts = plain(name).split(/[^\p{L}\p{N}]+/u);
    return typed.findIndex((word) => parts.some((part) => part.startsWith(word)));
  };
  const everybody = ['this', 'player', ...ownPeople(names.data).map(({ key }) => key), ...(names.extras ?? []).map(({ key }) => `+${key}`), ...names.data.speakers.map(({ key }) => key)];
  // who was named first does it
  const people = everybody.map((key) => ({ key, at: heard(subject(key, names)) })).filter(({ at }) => at >= 0).sort((a, b) => a.at - b.at).slice(0, 12).map(({ key }) => key);
  const places = (names.spots ?? []).filter(({ name }) => heard(name) >= 0).slice(0, 12);
  const person = (key: string, id: string, icon: string, text: string, words: string, make: MenuEntry['make']): MenuEntry => ({ id: `${id}:${key}`, group: 'People', icon, name: `${subject(key, names)} ${text}`, words, make });
  const camera = (id: string, text: string, words: string, patch: Partial<StudioCameraBlock>): MenuEntry => ({ id: `camera:${id}`, group: 'Show', icon: '🎥', name: `Camera ${text}`, words, make: block('camera', patch) });
  const appears = (key: string, patch: Partial<StudioPersonBlock> = {}) => block('person', { who: key, ...patch });
  return [
    ...people.flatMap((key) => [
      person(key, 'walk', '🚶', 'walks …', 'move go come', block('walk', { who: key })),
      person(key, 'run', '🚶', 'runs …', 'move go walk', block('walk', { who: key, pace: 'run' })),
      ...places.map(({ name, at }) => person(key, `walk:${at.map}:${at.spot}`, '🚶', `walks to ${name}`, 'move go runs', block('walk', { who: key, to: { kind: 'place', at } }))),
      ...people.filter((other) => other !== key).map((other) => person(key, `walk:${other}`, '🚶', `walks to ${personName(other, names)}`, 'move go runs', block('walk', { who: key, to: { kind: 'person', who: other, side: 'any' } }))),
      ...people.filter((other) => other !== key).map((other) => person(key, `turn:${other}`, '👀', `looks at ${personName(other, names)}`, 'turn face', block('turn', { who: key, look: { who: other, away: false } }))),
      ...people.filter((other) => other !== key).map((other) => person(key, `behind:${other}`, '🚶', `walks behind ${personName(other, names)}`, 'follow', block('walk', { who: key, to: { kind: 'behind', who: other }, wait: false }))),
      ...(key === 'player' ? [] : [person(key, 'out', '🚶', 'leaves the picture', 'walks out exit', block('walk', { who: key, to: { kind: 'out' } }))]),
      person(key, 'turn', '👀', 'looks …', 'turn face', block('turn', { who: key, look: key === 'player' ? { direction: 2 } : { who: 'player', away: false } })),
      ...places.map(({ name, at }) => person(key, `appear:${at.map}:${at.spot}`, '👤', `appears at ${name}`, 'come in enter', appears(key, { to: { kind: 'place', at } }))),
      person(key, 'appear', '👤', 'appears', 'come in enter', appears(key)),
      person(key, 'gone', '👤', 'is gone', 'disappear vanish', appears(key, { do: 'disappear' })),
      person(key, 'hop', '⤴', 'hops', 'jump', block('hop', { who: key })),
      person(key, 'pose', '🧎', 'takes a pose', 'kneels lies sits picture', block('pose', { who: key })),
      person(key, 'pose_end', '🧎', 'ends the pose', 'stands up', block('pose', { who: key, do: 'end' })),
      ...(key === 'this' || /^[a-z]/.test(key) && key !== 'player' && !isOwn(key)
        ? (['join', 'leave'] as const).map((change) => person(key, change, ALONG, change === 'join' ? 'comes along' : 'stays behind', 'companion follows', block('effects', { effects: [{ kind: 'companion', do: change, ...(key !== 'this' && { who: key }) }] })))
        : []),
      camera(`follow:${key}`, `follows ${personName(key, names)}`, 'scroll', { do: 'follow', to: { kind: 'person', who: key, side: 'any' } }),
      camera(`go:${key}`, `looks at ${personName(key, names)}`, 'scroll', { to: { kind: 'person', who: key, side: 'any' } }),
    ]),
    ...places.map(({ name, at }) => camera(`${at.map}:${at.spot}`, `looks at ${name}`, 'scroll', { to: { kind: 'place', at } })),
    ...places.map(({ name, at }): MenuEntry => ({ id: `elsewhere:${at.map}:${at.spot}`, group: 'Show', icon: '◫', name: `Meanwhile, at ${name}`, words: 'elsewhere another map show cutaway', make: block('elsewhere', { to: at }) })),
  ];
};

const plain = (words: string) => words.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Every typed word begins a word of the entry; those named so come before those only found by other words */
export const findEntries = (query: string, entries: MenuEntry[], limit = 12): MenuEntry[] => {
  const typed = plain(query).split(/\s+/).filter(Boolean);
  const begins = (words: string, word: string) => ` ${words}`.includes(` ${word}`) || words.includes(`_${word}`);
  const found: [number, MenuEntry][] = [];
  entries.forEach((entry) => {
    const name = plain(entry.name).replace(/[“”:,]/g, '').replace(/ …$/, '');
    const all = `${name} ${plain(entry.words ?? '')}`;
    if (!typed.every((word) => begins(all, word))) return;
    const full = name.split(' ');
    found.push([typed.every((word) => begins(name, word)) ? (typed.every((word) => full.includes(word)) ? 0 : 1) : 2, entry]);
  });
  return found.sort(([a], [b]) => a - b).slice(0, limit).map(([, entry]) => entry);
};
