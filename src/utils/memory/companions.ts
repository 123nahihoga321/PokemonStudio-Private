import type { ProjectData } from '@src/GlobalStateProvider';
import type { StudioEffect } from '@modelEntities/worldLogic';
import { walkJson } from '@utils/quests/questDesign';

// Characters who come along with the player at some time (Habitat H5.2): some Then lets them. Nobody can say where such a character is
// without knowing the moment, so scenes ask here before they say "he stands in the yard".

type Data = Partial<Pick<ProjectData, 'characters' | 'characterTypes' | 'conversations' | 'eventPlacements' | 'events' | 'quests' | 'worldStates'>>;
const known = new WeakMap<object, string[]>();

/** Whom one character, scene, quest… lets come along; "this person" is the character itself, or the scene's main character */
export const companionsIn = (entity: object, self = ''): string[] => {
  const kept = known.get(entity);
  if (kept) return kept;
  const found = new Set<string>();
  walkJson(entity, (node) => {
    if (node.kind !== 'companion' || node.do !== 'join') return;
    const who = typeof node.who === 'string' && node.who !== 'this' ? node.who : self;
    if (who) found.add(who);
  });
  const list = [...found];
  known.set(entity, list);
  return list;
};

const PARTS = ['characters', 'characterTypes', 'conversations', 'eventPlacements', 'events', 'quests', 'worldStates'] as const;
let last: { data: Data; all: Set<string> } | undefined;
/** The same for the whole project. Every part is read once, and again only when it changed */
export const companionsOf = (data: Data): Set<string> => {
  if (last && PARTS.every((part) => last?.data[part] === data[part])) return last.all;
  const all = new Set<string>();
  const read = (entities: object | undefined, self: (entity: never) => string = () => '') => Object.values(entities ?? {}).forEach((entity) => companionsIn(entity, self(entity as never)).forEach((who) => all.add(who)));
  read(data.characters, ({ dbSymbol }: { dbSymbol: string }) => dbSymbol);
  read(data.conversations, ({ character }: { character: string }) => character);
  read(data.events, ({ character }: { character?: string }) => character ?? '');
  read(data.characterTypes);
  read(data.eventPlacements);
  read(data.quests);
  read(data.worldStates);
  last = { data, all };
  return all;
};

/** Who comes along or stays behind because of these changes, "this person" as `self` */
export const joining = (effects: StudioEffect[], self = 'this') => effects.flatMap((effect) => (effect.kind === 'companion' ? [{ who: !effect.who || effect.who === 'this' ? self : effect.who, joins: effect.do === 'join' }] : []));
