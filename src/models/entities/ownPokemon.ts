import { isNamedWho, namedUid, namedWho } from './pokemonAsk';

// The player's own Pokémon as somebody in a scene (P2): "pokemon:chosen", "pokemon:first", "pokemon:named:12" and, for what several can do at once, "pokemon:party".
// The colon keeps them apart from characters. Runtime: World::Own in the PSDK fork (4_Systems_831_World_Own_Pokemon.rb).

const PREFIX = 'pokemon:';
export const OWN_CHOSEN = `${PREFIX}chosen`;
export const OWN_FIRST = `${PREFIX}first`;
/** Everybody in the party: gathers, is gone, looks, hops, has a bubble */
export const OWN_PARTY = `${PREFIX}party`;
export const ownNamed = (uid: number) => `${PREFIX}${namedWho(uid)}`;

export const isOwn = (who: string | undefined): boolean => !!who?.startsWith(PREFIX);
/** uid of the name in the story a step means; undefined: it means somebody else */
export const ownUid = (who: unknown): number | undefined => (typeof who === 'string' && who.startsWith(PREFIX) ? namedUid(who.slice(PREFIX.length)) : undefined);
/** As who speaks: without the prefix */
export const ownSpeaker = (who: string) => ({ type: 'pokemon', pokemon: who.slice(PREFIX.length) } as const);
/** Is it one of the words above? */
export const isKnownOwn = (who: string) => who === OWN_CHOSEN || who === OWN_FIRST || who === OWN_PARTY || isNamedWho(who.slice(PREFIX.length));
