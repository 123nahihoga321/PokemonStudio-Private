import { BUBBLES, CONVERSATION_BLOCK_VALIDATOR, SCREEN_ACTIONS, type StudioConversationBlock, type StudioLook, type StudioWalkTarget, type StudioScreenBlock, type StudioSoundBlock, type StudioSoundChannel } from '@modelEntities/conversation';
import type { StudioDoorTarget } from '@modelEntities/job';
import { isOwn } from '@modelEntities/ownPokemon';

// What a scene does besides talking, as short commands in a scene's text (H4.4). In brackets, so no sentence is read as one:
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
//   [choose pokemon {"asks": […], "says": "It is not strong enough."}]    then "has chosen", "changed their mind", "nobody fits" in the same way (P1.3)
//
//   [walk vex to 12 7 8, runs]                map number, x, y
//   [walk vex next to lyra, go on]  [walk vex in front of player, looks down]  [walk +guard behind vex, go on]
//   [walk player 3 left, slowly]  [walk vex out]
//   [walk vex to 12 7 8, through 12 3 4, through 12 5 9]    tiles they go through first
//   [turn player left]  [turn lyra to vex, keeps]  [turn vex away from player]
//   [appear vex 12 7 8 down, 0.5 s]  [appear +guard next to vex]  [gone vex, 0.5 s]
//   [hop lyra 2]
//   [pose doran kneeling 2]  [pose doran kneeling 2, row left]  [pose vex laughing, loops, 0.5 s]  [pose doran fall, once, go on]  [pose doran over]
//   [meanwhile 12 7 8]  [meanwhile 12 7 8, 0 s, with name]  [back]    another place without the player, and back
//   [gather around this]  [gather around 12 7 8, not the fallen]    the player's party comes out round somebody or a place (P2)
//   [appear pokemon:chosen next to player]  [cry pokemon:chosen]  [gone pokemon:party]    the player's own Pokémon; named:12: the name with that number
//   [camera 12 7 8, 2 s, evenly]  [camera on vex]  [camera follows vex, go on]  [camera back, 0.5 s]
//
// "go on" = the scene does not wait for it. What the short form cannot say is written as [block {json}].

type Short = Extract<StudioConversationBlock, { kind: 'wait' | 'sound' | 'screen' | 'bubble' | 'picture' | 'go_to' | 'battle' | 'scene' | 'walk' | 'turn' | 'person' | 'hop' | 'pose' | 'camera' | 'elsewhere' | 'gather' }>;
const SHORT_KINDS = ['wait', 'sound', 'screen', 'bubble', 'picture', 'go_to', 'battle', 'scene', 'walk', 'turn', 'person', 'hop', 'pose', 'camera', 'elsewhere', 'gather'];
export const isSceneBlock = (block: StudioConversationBlock): block is Short => SHORT_KINDS.includes(block.kind);

const CHANNEL_WORDS: Record<StudioSoundChannel, string> = { se: 'sound', me: 'jingle', bgm: 'music', bgs: 'noise' };
const channelOf = (word: string) => (Object.keys(CHANNEL_WORDS) as StudioSoundChannel[]).find((channel) => CHANNEL_WORDS[channel] === word);
const FACINGS: Record<string, StudioDoorTarget['direction']> = { down: 2, left: 4, right: 6, up: 8 };
/** Words below a battle -> what follows it */
export const BATTLE_WORDS = { won: 'win', lost: 'lose', away: 'flee' } as const;
export type BattleWord = keyof typeof BATTLE_WORDS;
/** Words below "choose pokemon" -> what follows it */
export const CHOOSE_WORDS = { 'has chosen': 'chosen', 'changed their mind': 'cancelled', 'nobody fits': 'nobody' } as const;
export type ChooseWord = keyof typeof CHOOSE_WORDS;
export const isChooseWord = (text: string): text is ChooseWord => text in CHOOSE_WORDS;
export const CHOOSE = /^\[choose pokemon\b\s*([\s\S]*)\]$/;
export const isBattleWord = (text: string): text is BattleWord => text in BATTLE_WORDS;

const COMMAND = /^\[(wait|sound|jingle|music|noise|stop|map music|cry|screen|bubble|picture|go to|play|battle|choose pokemon|block|walk|turn|appear|gone|hop|pose|camera|meanwhile|back|gather)\b\s*([\s\S]*)\]$/;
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
    const through = /^through (\d+) (\d+) (\d+)$/.exec(option);
    const amount = /^(volume|pitch) (\d+)$/.exec(option);
    if (seconds) more.seconds = Number(seconds[1]);
    else if (amount) more[amount[1]] = Number(amount[2]);
    else if (option === 'go on') more.wait = false;
    else if (word === 'walk' && option in PACE_WORDS) more.pace = PACE_WORDS[option];
    else if (word === 'walk' && readLook(option.replace(/^looks /, ''), option.startsWith('looks '))) more.look = readLook(option.replace(/^looks /, ''), true);
    else if (word === 'walk' && through) more.via = [...((more.via as object[] | undefined) ?? []), { map: Number(through[1]), x: Number(through[2]), y: Number(through[3]) }];
    else if (word === 'turn' && option === 'keeps') more.keep = true;
    else if (word === 'camera' && option === 'evenly') more.soft = false;
    else if (word === 'pose' && option in MOTION_WORDS) more.motion = MOTION_WORDS[option];
    else if (word === 'pose' && FACINGS[option.replace(/^row /, '')] && option.startsWith('row ')) more.direction = FACINGS[option.slice(4)];
    else if (word === 'meanwhile' && option === 'with name') more.name = true;
    else if (word === 'battle' && option.startsWith('remembered as ')) more.remember = option.slice(14);
    else if (option === 'may lose') more.canLose = true;
    else if (option === 'no escape') more.canFlee = false;
    else if (word === 'gather' && option === 'not the fallen') more.fallen = false;
    else if (option) bad = option;
  });
  if (bad) return { problem: `cannot read "${bad}"` };
  const made = make(word, main, words);
  const block = made && complete({ ...made, ...more });
  return block ? withoutId(block) : { problem: `cannot read [${word}${rest ? ` ${rest}` : ''}]` };
};
const withoutId = ({ id: _, ...block }: Short) => ({ block });

const MOTION_WORDS: Record<string, string> = { loops: 'loop', once: 'once' };
const PACE_WORDS: Record<string, string> = { runs: 'run', slowly: 'slow' };
/** "left", "to vex", "at vex", "away from vex" */
const readLook = (words: string, asked = true): Record<string, unknown> | undefined => {
  if (!asked) return undefined;
  const direction = FACINGS[words];
  if (direction) return { direction };
  const [, away, who] = /^(?:(away from)|to|at) (\S+)$/.exec(words) ?? [];
  return who ? { who, away: !!away } : undefined;
};
/** "12 7 8", "12 7 8 down", "next to vex", "in front of vex" */
const readTarget = (words: string) => {
  const [, map, x, y] = /^(\d+) (\d+) (\d+)$/.exec(words) ?? [];
  if (map) return { kind: 'place', at: { map: Number(map), x: Number(x), y: Number(y) } };
  const [, side, who] = /^(next to|in front of) (\S+)$/.exec(words) ?? [];
  return who ? { kind: 'person', who, side: side === 'next to' ? 'any' : 'front' } : undefined;
};
const readWalk = (words: string) => {
  const [, behind] = /^behind (\S+)$/.exec(words) ?? [];
  const [, count, side] = /^(\d+) (down|left|right|up)$/.exec(words) ?? [];
  if (words === 'out') return { kind: 'out' };
  if (behind) return { kind: 'behind', who: behind };
  if (count) return { kind: 'steps', direction: FACINGS[side], count: Number(count) };
  return readTarget(words.replace(/^to /, ''));
};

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
      return { kind: 'sound', do: 'cry', ...(isOwn(main) ? { who: main } : { creature: main }) };
    case 'gather': {
      const [, around] = /^around (.+)$/.exec(main) ?? [];
      const place = around && readTarget(around);
      if (place && place.kind === 'place') return { kind: 'gather', around: place };
      return around && !/\s/.test(around) ? { kind: 'gather', around: { kind: 'person', who: around } } : undefined;
    }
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
    case 'meanwhile': {
      const to = readTarget(main);
      return to?.kind === 'place' ? { kind: 'elsewhere', do: 'show', to: to.at } : undefined;
    }
    case 'back':
      return main ? undefined : { kind: 'elsewhere', do: 'back' };
    case 'walk': {
      const to = readWalk(words.slice(1).join(' '));
      return to && { kind: 'walk', who: words[0], to };
    }
    case 'turn': {
      const look = readLook(words.slice(1).join(' '));
      return look && { kind: 'turn', who: words[0], look };
    }
    case 'appear': {
      const facing = FACINGS[words[words.length - 1]] ?? 0;
      const to = readTarget(words.slice(1, facing ? -1 : undefined).join(' '));
      return to && { kind: 'person', do: 'appear', who: words[0], to, direction: facing };
    }
    case 'gone':
      return words.length === 1 ? { kind: 'person', do: 'disappear', who: words[0] } : undefined;
    case 'hop':
      return words[0] ? { kind: 'hop', who: words[0], times: Number(words[1] ?? 1) } : undefined;
    case 'pose': {
      const [who, picture, column] = words;
      if (!picture || words.length > 3) return undefined;
      return picture === 'over' && words.length === 2 ? { kind: 'pose', do: 'end', who } : { kind: 'pose', do: 'take', who, picture, column: Number(column ?? 1) };
    }
    case 'camera': {
      if (main === 'back') return { kind: 'camera', do: 'back' };
      const [, how, who] = /^(on|follows) (\S+)$/.exec(main) ?? [];
      if (who) return { kind: 'camera', do: how === 'on' ? 'go' : 'follow', to: { kind: 'person', who, side: 'any' } };
      const to = readTarget(main);
      return to?.kind === 'place' ? { kind: 'camera', do: 'go', to } : undefined;
    }
    case 'battle':
      return words[0] === 'wild' ? { kind: 'battle', with: 'wild', creature: words[1] ?? '', level: Number(words[2] ?? 5) } : { kind: 'battle', with: 'trainer', trainer: main };
    default:
      return channelOf(word) && { kind: 'sound', do: 'play', channel: channelOf(word), file: main };
  }
};

/** The command that reads back as exactly this block (what follows a battle is written below it) */
export const writeCommand = (block: Short): string => {
  // the time of a part of “at the same time” is written behind it (conversationScript.ts)
  const { id: _, label: __, start: ___, ...plain } = block;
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
    case 'elsewhere': {
      const time = block.seconds !== 0.5 && `${block.seconds} s`;
      if (block.do === 'back') return line('back', time);
      return block.to ? line(`meanwhile ${block.to.map} ${block.to.x} ${block.to.y}`, time, block.name && 'with name') : undefined;
    }
    case 'walk':
      return block.to ? line(`walk ${block.who} ${walkWords(block.to)}`, ...(block.via ?? []).map(({ map, x, y }) => `through ${map} ${x} ${y}`), block.pace !== 'walk' && (block.pace === 'run' ? 'runs' : 'slowly'), !!block.look && `looks ${lookWords(block.look, 'at')}`, !block.wait && 'go on') : undefined;
    case 'turn':
      return line(`turn ${block.who} ${lookWords(block.look, 'to')}`, block.keep && 'keeps');
    case 'person': {
      const fade = !!block.seconds && `${block.seconds} s`;
      if (block.do === 'disappear') return line(`gone ${block.who}`, fade);
      return block.to ? line(`appear ${block.who} ${targetWords(block.to)}${block.direction ? ` ${sideWord(block.direction)}` : ''}`, fade) : undefined;
    }
    case 'gather':
      return block.around ? line(`gather around ${block.around.kind === 'place' ? targetWords(block.around) : block.around.who}`, !block.fallen && 'not the fallen') : undefined;
    case 'hop':
      return line(`hop ${block.who}${block.times > 1 ? ` ${block.times}` : ''}`, !block.wait && 'go on');
    case 'pose':
      if (block.do === 'end') return line(`pose ${block.who} over`);
      return line(
        `pose ${block.who} ${block.picture}${block.column > 1 ? ` ${block.column}` : ''}`,
        !!block.direction && `row ${sideWord(block.direction)}`,
        block.motion !== 'still' && (block.motion === 'loop' ? 'loops' : 'once'),
        block.seconds !== 1 && `${block.seconds} s`,
        !block.wait && 'go on',
      );
    case 'camera': {
      const what = block.do === 'back' ? 'back' : block.to?.kind === 'person' ? `${block.do === 'follow' ? 'follows' : 'on'} ${block.to.who}` : block.to && targetWords(block.to);
      return what ? line(`camera ${what}`, block.seconds !== 1 && `${block.seconds} s`, !block.soft && 'evenly', !block.wait && 'go on') : undefined;
    }
    case 'battle':
      return line(block.with === 'wild' ? `battle wild ${block.creature} ${block.level}` : `battle ${block.trainer}`, block.canLose && 'may lose', !block.canFlee && 'no escape', block.with === 'trainer' && !!block.remember && `remembered as ${block.remember}`);
  }
};
const sideWord = (direction: number) => Object.keys(FACINGS).find((word) => FACINGS[word] === direction);
const lookWords = (look: StudioLook, at: 'at' | 'to') => ('direction' in look ? sideWord(look.direction) : `${look.away ? 'away from' : at} ${look.who}`);
const targetWords = (to: StudioWalkTarget) => (to.kind === 'place' ? `${to.at.map} ${to.at.x} ${to.at.y}` : to.kind === 'person' ? `${to.side === 'front' ? 'in front of' : 'next to'} ${to.who}` : '');
const walkWords = (to: StudioWalkTarget) => {
  if (to.kind === 'out') return 'out';
  if (to.kind === 'behind') return `behind ${to.who}`;
  if (to.kind === 'steps') return `${to.count} ${sideWord(to.direction)}`;
  return `${to.kind === 'place' ? 'to ' : ''}${targetWords(to)}`;
};
const soundForm = (block: StudioSoundBlock, line: (...parts: (string | false | undefined)[]) => string) => {
  if (block.do === 'map_music') return line('map music');
  if (block.do === 'cry') return line(`cry ${block.who ?? block.creature}`);
  if (block.do === 'stop') return line(`stop ${CHANNEL_WORDS[block.channel]}`, block.seconds !== 1 && `${block.seconds} s`);
  return line(`${CHANNEL_WORDS[block.channel]} ${block.file}`, block.volume !== 100 && `volume ${block.volume}`, block.pitch !== 100 && `pitch ${block.pitch}`);
};
