import { BUBBLES, CONVERSATION_BLOCK_VALIDATOR, SCREEN_ACTIONS, type StudioConversationBlock, type StudioScreenBlock, type StudioSoundBlock, type StudioSoundChannel } from '@modelEntities/conversation';
import type { StudioDoorTarget } from '@modelEntities/job';

// What a scene does besides talking, as short commands of the script view (H4.4). In brackets, so no sentence is read as one:
//
//   [wait 1]                                  seconds
//   [sound knock]  [jingle item]  [music sad, volume 80, pitch 90]  [noise rain]
//   [stop music, 2 s]  [map music]  [cry pikachu]
//   [screen dark, 0.5 s]  [screen normal]  [screen colour 10 -20 30 0]  [screen flash 255 255 255 255]  [screen shake 5, go on]
//   [bubble lyra love]  [bubble this angry, go on]  [bubble player interrogation]
//   [picture letter, 0.5 s]  [picture away]
//   [go to 12 7 8 up]                         map number, x, y, facing
//   [play inner_scene]
//   [battle vex, may lose]                    then, at the same indent, "won", "lost", "away" with their blocks indented below
//   [battle wild gastly 12, may lose, no escape]
//
// "go on" = the scene does not wait for it. What the short form cannot say is written as [block {json}].

type Short = Extract<StudioConversationBlock, { kind: 'wait' | 'sound' | 'screen' | 'bubble' | 'picture' | 'go_to' | 'battle' | 'scene' }>;
const SHORT_KINDS = ['wait', 'sound', 'screen', 'bubble', 'picture', 'go_to', 'battle', 'scene'];
export const isSceneBlock = (block: StudioConversationBlock): block is Short => SHORT_KINDS.includes(block.kind);

const CHANNEL_WORDS: Record<StudioSoundChannel, string> = { se: 'sound', me: 'jingle', bgm: 'music', bgs: 'noise' };
const channelOf = (word: string) => (Object.keys(CHANNEL_WORDS) as StudioSoundChannel[]).find((channel) => CHANNEL_WORDS[channel] === word);
const FACINGS: Record<string, StudioDoorTarget['direction']> = { down: 2, left: 4, right: 6, up: 8 };
/** Words below a battle -> what follows it */
export const BATTLE_WORDS = { won: 'win', lost: 'lose', away: 'flee' } as const;
export type BattleWord = keyof typeof BATTLE_WORDS;
export const isBattleWord = (text: string): text is BattleWord => text in BATTLE_WORDS;

const COMMAND = /^\[(wait|sound|jingle|music|noise|stop|map music|cry|screen|bubble|picture|go to|play|battle|block)\b\s*([\s\S]*)\]$/;
/** Is this whole line one of the commands above? */
export const looksLikeCommand = (text: string) => COMMAND.test(text);

/** With every field the data has */
const complete = (block: Record<string, unknown>) => {
  const parsed = CONVERSATION_BLOCK_VALIDATOR.safeParse({ ...block, id: 'x' });
  return parsed.success && isSceneBlock(parsed.data) ? parsed.data : undefined;
};

/** @returns the block without its id, or what is wrong with it */
export const readCommand = (line: string): { block: Omit<Short, 'id'> } | { problem: string } => {
  const [, word = '', rest = ''] = COMMAND.exec(line) ?? [];
  if (word === 'block') {
    try {
      const block = complete(JSON.parse(rest));
      if (block) return withoutId(block);
    } catch {
      // reported below
    }
    return { problem: 'the block written as JSON is not valid' };
  }
  const [main, ...options] = rest.split(',').map((part) => part.trim());
  const words = main.split(/\s+/).filter(Boolean);
  const more: Record<string, unknown> = {};
  let bad = '';
  options.forEach((option) => {
    const seconds = /^(\d+(?:\.\d+)?) ?s$/.exec(option);
    const amount = /^(volume|pitch) (\d+)$/.exec(option);
    if (seconds) more.seconds = Number(seconds[1]);
    else if (amount) more[amount[1]] = Number(amount[2]);
    else if (option === 'go on') more.wait = false;
    else if (option === 'may lose') more.canLose = true;
    else if (option === 'no escape') more.canFlee = false;
    else if (option) bad = option;
  });
  if (bad) return { problem: `cannot read "${bad}"` };
  const made = make(word, main, words);
  const block = made && complete({ ...made, ...more });
  return block ? withoutId(block) : { problem: `cannot read [${word}${rest ? ` ${rest}` : ''}]` };
};
const withoutId = ({ id: _, ...block }: Short) => ({ block });

const make = (word: string, main: string, words: string[]): Record<string, unknown> | undefined => {
  const numbers = words.slice(1).map(Number);
  switch (word) {
    case 'wait':
      return { kind: 'wait', seconds: Number(words[0] ?? 1) };
    case 'stop':
      return channelOf(main) && { kind: 'sound', do: 'stop', channel: channelOf(main) };
    case 'map music':
      return { kind: 'sound', do: 'map_music' };
    case 'cry':
      return { kind: 'sound', do: 'cry', creature: main };
    case 'screen': {
      const action = words[0] === 'colour' || words[0] === 'color' ? 'tone' : words[0];
      if (!SCREEN_ACTIONS.includes(action as StudioScreenBlock['do'])) return undefined;
      if (action === 'shake') return { kind: 'screen', do: action, power: numbers[0] ?? 5 };
      return { kind: 'screen', do: action, ...(numbers.length ? { color: numbers } : {}) };
    }
    case 'bubble': {
      const emotion = words.pop();
      return BUBBLES.includes(emotion as (typeof BUBBLES)[number]) ? { kind: 'bubble', who: words.join(' ') || 'this', emotion } : undefined;
    }
    case 'picture':
      return main === 'away' ? { kind: 'picture', do: 'hide' } : { kind: 'picture', do: 'show', file: main };
    case 'go to': {
      const facing = FACINGS[words[3]] ?? (words[3] ? undefined : 0);
      return words.length >= 3 && facing !== undefined ? { kind: 'go_to', to: { map: Number(words[0]), x: Number(words[1]), y: Number(words[2]), direction: facing } } : undefined;
    }
    case 'play':
      return { kind: 'scene', scene: main };
    case 'battle':
      return words[0] === 'wild' ? { kind: 'battle', with: 'wild', creature: words[1] ?? '', level: Number(words[2] ?? 5) } : { kind: 'battle', with: 'trainer', trainer: main };
    default:
      return channelOf(word) && { kind: 'sound', do: 'play', channel: channelOf(word), file: main };
  }
};

/** The command that reads back as exactly this block (what follows a battle is written below it) */
export const writeCommand = (block: Short): string => {
  const { id: _, label: __, ...plain } = block;
  const bare = block.kind === 'battle' ? { ...plain, win: [], lose: [], flee: [] } : plain;
  const short = shortForm(block);
  const back = short ? readCommand(short) : undefined;
  return back && 'block' in back && same(back.block, bare) ? (short as string) : `[block ${JSON.stringify(bare)}]`;
};
const same = (a: object, b: object) => {
  const sorted = (value: unknown): unknown =>
    value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([x], [y]) => x.localeCompare(y)).map(([key, v]) => [key, sorted(v)])) : value;
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
};

const shortForm = (block: Short): string | undefined => {
  const line = (...parts: (string | false | undefined)[]) => `[${parts.filter(Boolean).join(', ')}]`;
  switch (block.kind) {
    case 'wait':
      return line(`wait ${block.seconds}`);
    case 'sound':
      return soundForm(block, line);
    case 'screen': {
      const what = block.do === 'tone' ? 'colour' : block.do;
      return line(`screen ${[what, ...(block.do === 'shake' ? [block.power ?? 5] : block.color ?? [])].join(' ')}`, block.seconds !== 0.5 && `${block.seconds} s`, !block.wait && 'go on');
    }
    case 'bubble':
      return line(`bubble ${block.who} ${block.emotion}`, !block.wait && 'go on');
    case 'picture':
      return line(block.do === 'hide' ? 'picture away' : `picture ${block.file}`, block.seconds !== 0.5 && `${block.seconds} s`);
    case 'go_to': {
      const facing = Object.keys(FACINGS).find((word) => FACINGS[word] === block.to?.direction);
      return block.to ? line(`go to ${[block.to.map, block.to.x, block.to.y, facing].filter((part) => part !== undefined).join(' ')}`) : undefined;
    }
    case 'scene':
      return line(`play ${block.scene}`);
    case 'battle':
      return line(block.with === 'wild' ? `battle wild ${block.creature} ${block.level}` : `battle ${block.trainer}`, block.canLose && 'may lose', !block.canFlee && 'no escape');
  }
};
const soundForm = (block: StudioSoundBlock, line: (...parts: (string | false | undefined)[]) => string) => {
  if (block.do === 'map_music') return line('map music');
  if (block.do === 'cry') return line(`cry ${block.creature}`);
  if (block.do === 'stop') return line(`stop ${CHANNEL_WORDS[block.channel]}`, block.seconds !== 1 && `${block.seconds} s`);
  return line(`${CHANNEL_WORDS[block.channel]} ${block.file}`, block.volume !== 100 && `volume ${block.volume}`, block.pitch !== 100 && `pitch ${block.pitch}`);
};
