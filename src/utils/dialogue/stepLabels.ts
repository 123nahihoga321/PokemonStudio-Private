import type { BUBBLES, StudioBubbleBlock, StudioConversationBlock, StudioConversationBlockKind, StudioScreenBlock, StudioSoundChannel } from '@modelEntities/conversation';
import type { StudioDoorTarget } from '@modelEntities/job';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { createBlock, type ConversationIds } from './blockTree';
import { headingWords, type Step } from './sceneRows';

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
  branch: { icon: '◇', name: 'If / else' },
  scene: { icon: '▶', name: 'Another scene' },
  jump: { icon: '↩', name: 'Back to' },
  end: { icon: '■', name: 'End' },
};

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
export type StepNames = { data: WorldLogicData; /** short name of a place; undefined: it does not exist */ place: (to: StudioDoorTarget) => string | undefined };

const who = (key: string, { data }: StepNames) => (key === 'player' ? 'player' : key === 'this' || !key ? '' : data.speakerName(key));

/** The shortest words that say what a step does */
export const chipOf = ({ block, through }: Step, names: StepNames): { icon: string; text: string } => {
  const { data } = names;
  const { icon } = STEP_LABELS[block.kind];
  const say = (text: string, own = icon) => ({ icon: own, text });
  switch (block.kind) {
    case 'wait':
      return say(`wait ${block.seconds} s`);
    case 'sound':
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
      }[block.do];
    case 'bubble':
      return say(who(block.who, names) || BUBBLE_LABELS[block.emotion].split(' ').slice(1).join(' '), BUBBLE_LABELS[block.emotion].split(' ')[0]);
    case 'picture':
      return say(block.do === 'hide' ? 'picture away' : block.file || '?');
    case 'effects':
      return say(block.effects.map((effect) => describeEffect(effect, data)).join(', ') || 'nothing yet');
    case 'go_to':
      return say(`${(block.to && names.place(block.to)) || '?'}${through === undefined ? '' : ', through black'}`);
    case 'battle':
      return say(`${(block.with === 'wild' ? block.creature && `${block.creature} ${block.level}` : block.trainer && data.trainerName(block.trainer)) || '?'}${block.canLose ? ', may lose' : ''}`);
    case 'branch':
      return say(`if ${describeCondition(block.condition, data)}`);
    case 'scene':
      return say(block.scene || '?');
    case 'jump':
      return say(`back to ${block.target ? headingWords(block.target) : '?'}`);
    case 'end':
      return say(block.outcome ? `end: ${block.outcome}` : 'end');
    case 'line':
    case 'choice':
      return say(STEP_LABELS[block.kind].name);
  }
};

export type MenuGroup = 'Say' | 'Show' | 'Change the world' | 'Order';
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
  { id: 'shake', group: 'Show', icon: '≋', name: 'Shake', words: 'earthquake screen', make: screen('shake', { power: 5 }) },

  {
    id: 'go_through', group: 'Change the world', icon: '→', name: 'Go to a place, through black', words: 'teleport map transfer warp dark',
    make: (ids) => [...screen('dark')(ids), ...block('go_to')(ids), ...screen('normal')(ids)],
  },
  { id: 'go_to', group: 'Change the world', icon: '→', name: 'Go to a place', words: 'teleport map transfer warp', make: block('go_to') },
  { id: 'battle', group: 'Change the world', icon: '⚔', name: 'Battle with a trainer', words: 'fight', make: block('battle') },
  { id: 'wild', group: 'Change the world', icon: '⚔', name: 'Battle with a wild Pokémon', words: 'fight pokemon', make: block('battle', { with: 'wild' }) },
  { id: 'effects', group: 'Change the world', icon: '✦', name: 'Give, take or change something', words: 'effects item money quest flag meter fact badge heal set then', make: block('effects') },

  { id: 'heading', group: 'Order', icon: '#', name: 'Heading: names what follows', words: 'label part title chapter #', special: 'heading' },
  { id: 'branch', group: 'Order', icon: '◇', name: 'If / else', words: 'condition when branch', make: block('branch') },
  { id: 'jump', group: 'Order', icon: '↩', name: 'Back to a heading', words: 'jump repeat again loop label', make: block('jump') },
  { id: 'scene', group: 'Order', icon: '▶', name: 'Play another scene', words: 'inner call', make: block('scene') },
  { id: 'end', group: 'Order', icon: '■', name: 'End the scene here', words: 'stop finish outcome', make: block('end') },
];

/** Names of the project's sound files, by where they are played */
export type SoundFiles = Partial<Record<StudioSoundChannel, string[]>>;

/** Entries that already say with whom, which file, over whom: "battle vex", "knock", "bubble player angry" */
export const namedEntries = ({ data }: StepNames, sounds: SoundFiles, headings: string[]): MenuEntry[] => [
  ...headings.map((label): MenuEntry => ({ id: `jump:${label}`, group: 'Order', icon: '↩', name: `Back to “${headingWords(label)}”`, words: 'jump', make: block('jump', { target: label }) })),
  ...(Object.keys(CHANNELS) as StudioSoundChannel[]).flatMap((channel) =>
    (sounds[channel] ?? []).map((file): MenuEntry => ({ id: `${channel}:${file}`, group: 'Show', icon: '♪', name: `${{ se: 'Sound', me: 'Jingle', bgm: 'Music', bgs: 'Noise' }[channel]} ${file}`, words: channel, make: block('sound', { channel, file }) })),
  ),
  ...data.trainerOptions.map(({ id, label }): MenuEntry => ({ id: `trainer:${id}`, group: 'Change the world', icon: '⚔', name: `Battle with ${label}`, words: `fight trainer ${id}`, make: block('battle', { trainer: id }) })),
  ...(['this', 'player', ...data.speakers.map(({ key }) => key)] as string[]).flatMap((key) =>
    (Object.keys(BUBBLE_LABELS) as StudioBubbleBlock['emotion'][]).map((emotion): MenuEntry => {
      const [icon, ...words] = BUBBLE_LABELS[emotion].split(' ');
      return { id: `bubble:${key}:${emotion}`, group: 'Show', icon, name: `Bubble over ${key === 'this' ? 'this person' : key === 'player' ? 'the player' : data.speakerName(key)}: ${words.join(' ')}`, words: emotion, make: block('bubble', { who: key, emotion }) };
    }),
  ),
  ...data.conversations.map((scene): MenuEntry => ({ id: `scene:${scene}`, group: 'Order', icon: '▶', name: `Play ${scene}`, words: 'scene', make: block('scene', { scene }) })),
  ...data.creatures.flatMap((creature): MenuEntry[] => [
    { id: `cry:${creature}`, group: 'Show', icon: '♪', name: `Cry of ${creature}`, words: 'sound', make: block('sound', { do: 'cry', creature }) },
    { id: `wild:${creature}`, group: 'Change the world', icon: '⚔', name: `Battle with a wild ${creature}`, words: 'fight', make: block('battle', { with: 'wild', creature }) },
  ]),
];

const plain = (words: string) => words.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Every typed word begins a word of the entry; those named so come before those only found by other words */
export const findEntries = (query: string, entries: MenuEntry[], limit = 12): MenuEntry[] => {
  const typed = plain(query).split(/\s+/).filter(Boolean);
  const begins = (words: string, word: string) => ` ${words}`.includes(` ${word}`) || words.includes(`_${word}`);
  const found: [number, MenuEntry][] = [];
  entries.forEach((entry) => {
    const name = plain(entry.name).replace(/[“”:,]/g, '');
    const all = `${name} ${plain(entry.words ?? '')}`;
    if (!typed.every((word) => begins(all, word))) return;
    const full = name.split(' ');
    found.push([typed.every((word) => begins(name, word)) ? (typed.every((word) => full.includes(word)) ? 0 : 1) : 2, entry]);
  });
  return found.sort(([a], [b]) => a - b).slice(0, limit).map(([, entry]) => entry);
};
