import { peopleFile, thingKind, type StudioDirection, type StudioEventPlacement } from '@modelEntities/eventPlacements';
import { JOB_TEXTS, jobOf, newJob, type JobOf, type StudioDoorTarget, type StudioJob, type StudioJobKind, type StudioThingKind } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import { newShop } from '@modelEntities/shop';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { MapDraft } from './mapDraft';
import { addPlacement, plainAppearance, thingRef, type MapSize, type Tile } from './mapEdits';
import { isWall, mapSize } from './mapGround';

// Doors, items and the jobs of people, as edits of a MapDraft (Habitat H2.2).

/** Whose jobs: something placed on a map, or a named character (the same everywhere) */
export type JobOwner = { map: string; uid: number } | { character: string };

const FRONT: Record<StudioDirection, Tile> = { 2: { x: 0, y: 1 }, 4: { x: -1, y: 0 }, 6: { x: 1, y: 0 }, 8: { x: 0, y: -1 } };
export const inFront = ({ x, y, direction }: { x: number; y: number; direction: number }): Tile => {
  const by = FRONT[direction as StudioDirection] ?? FRONT[2];
  return { x: x + by.x, y: y + by.y };
};
const blocked = (map: StudioMap, size: MapSize, { x, y }: Tile) => x < 0 || y < 0 || x >= size.width || y >= size.height || isWall(map, x, y) === true;

/**
 * Which way someone comes out of a door on this tile: out of a wall towards the ground; off a mat away from the wall or the
 * edge of the map behind it. It can be turned on the card.
 */
export const doorFacing = (map: StudioMap, tile: Tile): StudioDirection => {
  const size = mapSize(map);
  const open = (direction: StudioDirection) => !blocked(map, size, inFront({ ...tile, direction }));
  const order: StudioDirection[] = [2, 8, 4, 6];
  if (blocked(map, size, tile)) return order.find(open) ?? 2;
  const back: Record<StudioDirection, StudioDirection> = { 2: 8, 8: 2, 4: 6, 6: 4 };
  // the outside or a wall behind it: walk away from there. The bottom first: the usual mat of a room
  return ([8, 2, 6, 4] as StudioDirection[]).find((direction) => !open(back[direction]) && open(direction)) ?? 2;
};

/** The newest thing of a kind in the project: a new one starts with its look and sound */
const lastLike = (projectData: ProjectData, fits: (placement: StudioEventPlacement) => boolean) =>
  Object.values(projectData.eventPlacements ?? {})
    .flatMap((file) => file.placements)
    .filter(fits)
    .pop();

export const placeDoor = (draft: MapDraft, map: string, tile: Tile, to: StudioDoorTarget | null = null) => {
  const like = lastLike(draft.data, (p) => thingKind(p) === 'door' && !!jobOf(p.behaviours, 'door')?.sound);
  const sound = jobOf(like?.behaviours, 'door')?.sound ?? '';
  return addPlacement(draft, map, { ...tile, direction: doorFacing(draft.data.maps[map], tile), behaviours: [newJob('door', { to, sound })] });
};

export const placeItem = (draft: MapDraft, map: string, tile: Tile, item = '') => {
  const like = lastLike(draft.data, (p) => thingKind(p) === 'item' && !!p.appearance);
  return addPlacement(draft, map, { ...tile, behaviours: [newJob('item', { item })], appearance: like?.appearance ? { ...like.appearance, direction: 2 } : null });
};

/** A bed to begin with: until the next morning, heals, free (H3.2a) */
export const placeRest = (draft: MapDraft, map: string, tile: Tile) => addPlacement(draft, map, { ...tile, behaviours: [newJob('rest', { sound: lastJingle(draft) })] });

/**
 * A trainer of the database, standing here: a background person of their class (made when there is none yet), with the
 * trainer's own look. className: "Youngster"
 */
export const placeTrainer = (draft: MapDraft, map: string, tile: Tile, symbol: string, className: string) => {
  const trainer = draft.data.trainers[symbol];
  const type = trainer?.classSymbol && trainer.classSymbol !== '__undef__' ? (trainer.classSymbol as string) : 'trainer';
  const sprite = trainer?.resources?.character ?? '';
  if (!draft.data.characterTypes?.[type]) draft.newSpeaker('characterTypes', type, className || type);
  if (sprite && !draft.data.characterTypes[type].sprites.some(Boolean)) draft.setType(type, { sprites: [sprite] });
  const own = sprite && !draft.data.characterTypes[type].sprites.includes(sprite);
  const appearance = own ? { ...plainAppearance(2), appearance: { isFromTileset: false as const, characterName: sprite, pattern: 0 } } : null;
  return addPlacement(draft, map, { ...tile, who: `@${type}`, appearance, behaviours: [newJob('trainer', { trainer: symbol })] });
};

// ---- jobs -----------------------------------------------------------------------------------------------------------------

export const jobsOf = (projectData: ProjectData, owner: JobOwner): StudioJob[] =>
  'character' in owner ? projectData.characters?.[owner.character]?.behaviours ?? [] : projectData.eventPlacements?.[owner.map]?.placements.find((p) => p.uid === owner.uid)?.behaviours ?? [];

const setJobs = (draft: MapDraft, owner: JobOwner, behaviours: StudioJob[]) => ('character' in owner ? draft.setCharacter(owner.character, { behaviours }) : draft.setPlacement(owner.map, owner.uid, { behaviours }));

/** The jingle healers and beds have so far: a new one starts with it */
const lastJingle = (draft: MapDraft) => {
  const all = [...Object.values(draft.data.eventPlacements ?? {}).flatMap((file) => file.placements), ...Object.values(draft.data.characters ?? {})];
  return all.map((one) => jobOf(one.behaviours, 'healer')?.sound || jobOf(one.behaviours, 'rest')?.sound).filter(Boolean).pop() ?? '';
};

export const addJob = (draft: MapDraft, owner: JobOwner, kind: StudioJobKind, change: Partial<StudioJob> = {}) => {
  const job = newJob(kind, change as never);
  if (job.kind === 'healer' || job.kind === 'rest') job.sound = lastJingle(draft);
  setJobs(draft, owner, [...jobsOf(draft.data, owner), job]);
};
export const changeJob = (draft: MapDraft, owner: JobOwner, index: number, change: Partial<StudioJob>) =>
  setJobs(draft, owner, jobsOf(draft.data, owner).map((job, i) => (i === index ? ({ ...job, ...change } as StudioJob) : job)));
export const removeJob = (draft: MapDraft, owner: JobOwner, index: number) => setJobs(draft, owner, jobsOf(draft.data, owner).filter((_, i) => i !== index));

/** Dialog file with the words of someone's jobs */
export const jobFile = (projectData: ProjectData, owner: JobOwner) => ('character' in owner ? projectData.characters?.[owner.character]?.csvFileId ?? 0 : peopleFile(projectData.maps[owner.map].id));

/** Words of a job; an empty text takes them away (its id is never used again) */
export const setJobText = (draft: MapDraft, owner: JobOwner, index: number, field: string, text: string) => {
  const job = jobsOf(draft.data, owner)[index] as (StudioJob & Record<string, unknown>) | undefined;
  if (!job || !(JOB_TEXTS[job.kind] as readonly string[]).includes(field)) return;
  const known = job[field] as number | null;
  if (!text.trim()) return changeJob(draft, owner, index, { [field]: null } as Partial<StudioJob>);
  let id = known;
  if (id === null) {
    const source = 'character' in owner ? draft.character(owner.character) : draft.file(owner.map);
    id = source?.nextTextId ?? 2;
    if ('character' in owner) draft.setCharacter(owner.character, { nextTextId: id + 1 });
    else draft.setFile(owner.map, { nextTextId: id + 1, csvFileId: jobFile(draft.data, owner) });
    changeJob(draft, owner, index, { [field]: id } as Partial<StudioJob>);
  }
  draft.writeText(jobFile(draft.data, owner), id, text);
};

/** "＋ New shop" from a clerk's card */
export const shopFromCard = (draft: MapDraft, owner: JobOwner, index: number, name: string) => {
  const shop = newShop(draft.data.shops, name);
  if (!shop) return;
  draft.setShop(shop);
  changeJob(draft, owner, index, { shop: shop.dbSymbol } as Partial<StudioJob>);
};

// ---- doors --------------------------------------------------------------------------------------------------------------------

const doorsOf = (projectData: ProjectData, map: string) => (projectData.eventPlacements?.[map]?.placements ?? []).filter((p) => thingKind(p) === 'door');
export const mapById = (projectData: ProjectData, id: number) => Object.values(projectData.maps).find((map) => map.id === id);

export type Arrival = Tile & { map: StudioMap; direction: number; door?: StudioEventPlacement; spot?: string; /** the door or spot was deleted */ lost: boolean };
/** Where a door leads now, as the game works it out */
export const arrivalOf = (projectData: ProjectData, to: StudioDoorTarget | null): Arrival | undefined => {
  const map = to ? mapById(projectData, to.map) : undefined;
  if (!to || !map) return undefined;
  const door = to.door ? doorsOf(projectData, map.dbSymbol).find((p) => p.uid === to.door) : undefined;
  if (door) return { map, ...inFront(door), direction: door.direction, door, lost: false };
  const spot = to.spot ? projectData.eventPlacements?.[map.dbSymbol]?.spots.find((s) => s.key === to.spot) : undefined;
  if (spot) return { map, x: spot.x, y: spot.y, direction: spot.direction, spot: spot.name || spot.key, lost: false };
  return { map, x: to.x, y: to.y, direction: to.direction, lost: !!(to.door || to.spot) };
};

const target = (map: StudioMap, tile: Tile, more: Partial<StudioDoorTarget> = {}): StudioDoorTarget => ({ map: map.id, x: tile.x, y: tile.y, direction: 0, door: 0, spot: '', ...more });
const setDoor = (draft: MapDraft, map: string, uid: number, to: StudioDoorTarget | null) => {
  const door = draft.file(map).placements.find((p) => p.uid === uid);
  if (door) draft.setPlacement(map, uid, { behaviours: door.behaviours.map((job) => (job.kind === 'door' ? { ...job, to } : job)) });
};

/** The door leads to a tile, a spot, or an existing door (which then leads back when it led nowhere) */
export const leadTo = (draft: MapDraft, map: string, uid: number, other: StudioMap, where: Tile | { spot: string } | { door: number }) => {
  if ('spot' in where) {
    const spot = draft.file(other.dbSymbol).spots.find((s) => s.key === where.spot);
    if (spot) setDoor(draft, map, uid, target(other, spot, { spot: spot.key, direction: spot.direction }));
    return;
  }
  if (!('door' in where)) return setDoor(draft, map, uid, target(other, where));
  const door = draft.file(other.dbSymbol).placements.find((p) => p.uid === where.door);
  if (!door || (other.dbSymbol === map && door.uid === uid)) return;
  setDoor(draft, map, uid, target(other, inFront(door), { door: door.uid, direction: door.direction }));
  const here = draft.file(map).placements.find((p) => p.uid === uid);
  if (here && !jobOf(door.behaviours, 'door')?.to) setDoor(draft, other.dbSymbol, door.uid, target(draft.data.maps[map], inFront(here), { door: uid, direction: here.direction }));
};

/** "Make the way back": a door on the other side that leads here; both then stay a pair */
export const makePair = (draft: MapDraft, map: string, uid: number, other: StudioMap, tile: Tile) => {
  const id = thingRef(placeDoor(draft, other.dbSymbol, tile));
  if (id?.kind === 'p') leadTo(draft, map, uid, other, { door: id.uid });
};

/** Before a door or spot goes: doors that lead to it keep leading to its tile */
export const keepArrivals = (draft: MapDraft, map: string, gone: { door: number } | { spot: string }) => {
  const id = draft.data.maps[map]?.id;
  Object.values(draft.data.eventPlacements ?? {}).forEach((file) =>
    file.placements.forEach((p) => {
      const to = thingKind(p) === 'door' ? jobOf(p.behaviours, 'door')?.to : undefined;
      if (!to || to.map !== id || !('door' in gone ? to.door === gone.door : to.spot === gone.spot)) return;
      const at = arrivalOf(draft.data, to);
      if (at) setDoor(draft, file.dbSymbol, p.uid, target(at.map, at, { direction: at.direction as StudioDoorTarget['direction'] }));
    }),
  );
};

/** Tiles a trainer sees, until the first wall */
export const sightTiles = (map: StudioMap, at: { x: number; y: number; direction: number }, job: JobOf<'trainer'>): Tile[] => {
  const size = mapSize(map);
  const tiles: Tile[] = [];
  let tile: Tile = at;
  for (let i = 0; i < job.sight; i++) {
    tile = inFront({ ...tile, direction: at.direction });
    if (blocked(map, size, tile)) break;
    tiles.push(tile);
  }
  return tiles;
};

export const THING_WORDS: Record<StudioThingKind, string> = { sign: 'Sign', door: 'Door', item: 'Item', rest: 'Place to rest' };
