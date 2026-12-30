import { zoneSubject, type StudioEventPlacement } from '@modelEntities/eventPlacements';
import { jobOf, type JobOf, type StudioJob, type StudioWare } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { ProjectData } from '@src/GlobalStateProvider';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { isWall, mapSize } from './mapGround';
import { arrivalOf, inFront } from './mapJobs';

// What would not work with doors, items and jobs (Habitat H2.2), for the map view and Database › Shops.

type Add = (text: string, level?: 'warning' | 'info') => void;
type Context = { projectData: ProjectData; data: WorldLogicData; map: StudioMap; add: Add; /** checks a condition */ question: (condition: StudioCondition | null, label: string) => void };

const outside = (map: StudioMap, { x, y }: { x: number; y: number }) => {
  const { width, height } = mapSize(map);
  return x < 0 || y < 0 || x >= width || y >= height;
};

export const doorProblems = (placement: StudioEventPlacement, { projectData, data, map, add, question }: Context) => {
  const job = jobOf(placement.behaviours, 'door');
  if (!job) return;
  question(job.when, 'Open when');
  if (job.when && job.locked === null) add('When it is locked nothing is said: the player may think it is not a door.', 'info');
  if (!job.to) return add('This door leads nowhere yet.');
  const to = arrivalOf(projectData, job.to);
  if (!to) return add('This door leads to a map that was deleted.');
  if (to.lost) add('The door or spot it led to is gone: the player arrives on the tile where it was.', 'info');
  if (outside(to.map, to)) add(`The player would arrive outside ${data.mapName(to.map.id)}.`);
  else if (isWall(to.map, to.x, to.y)) add(to.door ? `The player would arrive in a wall: turn the door on the other side (${data.mapName(to.map.id)}).` : `The player would arrive in a wall of ${data.mapName(to.map.id)}.`);
  // someone who comes through its pair comes out in front of this one
  const back = to.door && jobOf(to.door.behaviours, 'door')?.to;
  if (to.door && (!back || back.map !== map.id)) add('No way back: the door on the other side does not lead here.', 'info');
  const front = inFront(placement);
  if (back && back.door === placement.uid && (outside(map, front) || isWall(map, front.x, front.y))) add('Whoever comes out of this door lands in a wall: turn it with the arrows.');
};

const outOfReach = (placement: StudioEventPlacement, map: StudioMap) =>
  [2, 4, 6, 8].map((direction) => inFront({ ...placement, direction })).every((tile) => outside(map, tile) || isWall(map, tile.x, tile.y));

export const itemProblems = (placement: StudioEventPlacement, sprite: boolean, { projectData, map, add }: Context) => {
  const job = jobOf(placement.behaviours, 'item');
  if (!job) return;
  if (!job.item) add('Pick the item.');
  else if (!projectData.items?.[job.item]) add(`The item ${job.item} was deleted.`);
  if (!job.hidden && !sprite) add('It cannot be seen: choose its look, or make it hidden.');
  if (outOfReach(placement, map)) add('No tile next to it can be walked on: nobody can pick it up.');
};

/** A bed, a bench, an innkeeper (H3.2a) */
export const restProblems = (job: JobOf<'rest'>, { projectData, add, question }: Context) => {
  question(job.when, 'Rest, only when');
  if (!job.until.length) add('Rest: say until when.');
  if (job.price && 'item' in job.price) {
    if (!job.price.item) add('Rest: pick the item it costs.');
    else if (!projectData.items?.[job.price.item]) add(`Rest: the item ${job.price.item} was deleted.`);
  }
  [job.before, job.after].forEach((scene) => scene && !projectData.conversations?.[scene] && add(`Rest: it plays the scene ${scene}, which does not exist.`));
};
/** The same for a thing, which also has to be within reach */
export const restThingProblems = (placement: StudioEventPlacement, context: Context) => {
  const job = jobOf(placement.behaviours, 'rest');
  if (!job) return;
  restProblems(job, context);
  if (outOfReach(placement, context.map)) context.add('No tile next to it can be walked on: nobody can use it.');
};

export const wareProblems = (wares: StudioWare[], projectData: ProjectData, data: WorldLogicData, add: Add) => {
  const seen = new Set<string>();
  wares.forEach(({ item, price }) => {
    if (!item) return add('Pick an item.');
    const known = projectData.items?.[item];
    if (!known) return add(`The item ${item} was deleted.`);
    if (price === null && !('price' in known && known.price > 0)) add(`${data.itemName(item)} has no price, so the game does not show it: give it one.`);
    if (seen.has(item)) add(`${data.itemName(item)} is there twice: the last one that fits counts.`, 'info');
    seen.add(item);
    return undefined;
  });
};

/** Where each trainer stands: "map012#7", or a character */
const trainerHolders = (projectData: ProjectData, trainer: string) => [
  ...Object.values(projectData.eventPlacements ?? {}).flatMap((file) => file.placements.filter((p) => p.behaviours.some((job) => job.kind === 'trainer' && job.trainer === trainer)).map((p) => `${file.dbSymbol}#${p.uid}`)),
  ...Object.values(projectData.characters ?? {}).filter((character) => character.behaviours.some((job) => job.kind === 'trainer' && job.trainer === trainer)).map((character) => character.dbSymbol as string),
];

/** @param place the character's place this is about ('' for a background person) */
export const jobProblems = (jobs: StudioJob[], who: { place: string; graph: boolean }, { projectData, data, map, add, question }: Context) => {
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const subjects = new Set([...(file?.areas ?? []), ...(file?.spots ?? [])].map((zone) => zoneSubject(map.dbSymbol, zone.key)));
  jobs.forEach((job) => {
    switch (job.kind) {
      case 'trainer': {
        question(job.when, 'Trainer, only when');
        if (job.rematch && 'when' in job.rematch) question(job.rematch.when, 'Rematch when');
        if (!job.trainer) return add('Trainer: pick who they are.');
        const trainer = projectData.trainers?.[job.trainer];
        if (!trainer) return add(`The trainer ${job.trainer} was deleted: they only talk.`);
        if (trainer.party && !trainer.party.length) add(`${data.trainerName(job.trainer)} has no Pokémon: the fight cannot start.`);
        if (trainerHolders(projectData, job.trainer).length > 1) add(`${data.trainerName(job.trainer)} stands in more than one place: once beaten, all of them are.`, 'info');
        return undefined;
      }
      case 'shop':
        question(job.when, 'Shop, only when');
        job.extras.forEach((ware) => question(ware.when, 'Sold when'));
        if (job.shop && !projectData.shops?.[job.shop]) add(`The shop ${job.shop} was deleted.`);
        if (!job.extras.length && !projectData.shops?.[job.shop]?.items.length) add('The shop sells nothing.');
        return wareProblems(job.extras, projectData, data, add);
      case 'healer':
        return question(job.when, 'Healer, only when');
      case 'rest':
        return restProblems(job, { projectData, data, map, add, question });
      case 'blocks':
        if (job.place && job.place !== who.place) return undefined;
        question(job.until, 'Until');
        if (!job.until || ('all' in job.until && !job.until.all.length)) add(job.until ? 'Until: add a question, or the way is free from the start.' : 'The way is never free: say until when they block it.');
        if (job.area && !subjects.has(job.area)) add(job.area.startsWith(`${map.dbSymbol}.`) ? 'The area they guard was deleted.' : 'The area they guard is on another map, so here they only stand in the way.', job.area.startsWith(`${map.dbSymbol}.`) ? 'warning' : 'info');
        if (job.after === 'aside' && job.aside && !subjects.has(job.aside)) add('The spot they step aside to is not on this map: they take a free tile beside them.', 'info');
        if (job.after === 'stays' && !job.area) add('They stay where they stand, so the way stays closed: let them leave or step aside, or give them an area to guard.');
        if (job.text === null) add('They say their usual lines while they block the way: give them words for it.', 'info');
        return undefined;
      default:
        return undefined;
    }
  });
  const works = jobs.filter((job) => job.kind === 'shop' || job.kind === 'healer');
  if (works.length > 1 && works.slice(0, -1).some((job) => 'when' in job && !job.when)) add('Of several shops and healers only the first that fits is used: the later ones never are.');
  if (works.some((job) => 'when' in job && !job.when) && jobs.some((job) => job.kind === 'rest')) add('Whoever has a shop or heals does that when talked to: resting is never offered. Give the shop or the healer an “only when”.');
  if (jobs.filter((job) => job.kind === 'rest').length > 1) add('Of several “Rest or wait here” only the first is used.');
  if (who.graph && jobs.length) add('Their event graph: a talk start there takes over from these jobs.', 'info');
};

