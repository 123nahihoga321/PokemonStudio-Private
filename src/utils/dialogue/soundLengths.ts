import type { StudioConversationBlock } from '@modelEntities/conversation';
import type { ProjectData } from '@src/GlobalStateProvider';

// How long what is heard once takes: a sound, a jingle, a cry (Habitat H5.4.1). Read from the files by `useSoundLengths`; whoever works out the times of
// “at the same time” asks here. No React here.

type Block = StudioConversationBlock;
/** Frames of the cry of one of the player's own Pokémon (P2): which one it is, is only known in the game (World::Own::CRY) */
const OWN_CRY = 60;
const FOLDERS = { se: 'audio/se', me: 'audio/me' } as const;
/** by `soundKey` */
let known: Record<string, number | undefined> = {};
let version = 0;
const listeners = new Set<() => void>();

/** Is it over by itself? Not music and noise, nor what stops them */
export const isHeardOnce = (block: Block) => block.kind === 'sound' && (block.do === 'cry' || (block.do === 'play' && (block.channel === 'se' || block.channel === 'me')));
const soundKey = (block: Block): string | undefined => {
  if (block.kind !== 'sound' || !isHeardOnce(block)) return undefined;
  if (block.do === 'cry') return block.creature && !block.who ? `cry:${block.creature}` : undefined;
  return block.file && `${block.channel}:${block.file}`;
};
/** The files of these steps: by what they are called here, and in the project */
export const soundFilesOf = (blocks: Block[], pokemon: ProjectData['pokemon'] | undefined): Map<string, string> => {
  const files = new Map<string, string>();
  blocks.forEach((block) => {
    const key = soundKey(block);
    if (!key || block.kind !== 'sound') return;
    if (block.do !== 'cry') return void files.set(key, `${FOLDERS[block.channel as keyof typeof FOLDERS]}/${block.file}`);
    const cry = pokemon?.[block.creature]?.forms.find(({ form }) => form === 0)?.resources.cry;
    if (cry) files.set(key, `audio/se/cries/${cry}`);
  });
  return files;
};
/** @param lengths undefined: nobody can say. They replace what was known of these files */
export const rememberSounds = (lengths: Record<string, number | undefined>) => {
  const news = Object.keys(lengths).some((key) => known[key] !== lengths[key]);
  known = { ...known, ...lengths };
  if (!news) return;
  version++;
  listeners.forEach((listener) => listener());
};
/** Another project has other files */
export const forgetSounds = () => rememberSounds(Object.fromEntries(Object.keys(known).map((key) => [key, undefined])));
/** Another number each time more is known, and a way to be told */
export const soundsVersion = () => version;
export const onSoundsChange = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Frames it is heard; undefined: its file is missing, or nobody can say (.mid). The game does not wait for it then */
export const soundFrames = (block: Block): number | undefined => {
  if (block.kind === 'sound' && block.do === 'cry' && block.who) return OWN_CRY;
  const seconds = known[soundKey(block) ?? ''];
  if (seconds === undefined || block.kind !== 'sound') return undefined;
  return Math.round(block.do === 'cry' ? seconds * 60 : (seconds * 6000) / Math.max(1, block.pitch));
};
