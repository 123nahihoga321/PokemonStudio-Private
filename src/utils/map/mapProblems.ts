import { asPlacedPerson, peopleFile, thingKind, zoneSubject } from '@modelEntities/eventPlacements';
import type { StudioActivity } from '@modelEntities/activity';
import type { StudioJob } from '@modelEntities/job';
import type { StudioMap } from '@modelEntities/map';
import type { StudioCondition } from '@modelEntities/worldLogic';
import { isSituation } from '@modelEntities/worldState';
import type { ProjectData } from '@src/GlobalStateProvider';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { unknownRouteWords } from '@modelEntities/event/worldCommands/worldCommands';
import { lineProblems, memoryReferenceProblems } from '@utils/lines/lineProblems';
import { walkJson } from '@utils/quests/questDesign';
import { asksBack } from '@utils/memory/situations';
import { questReferenceProblems } from '@utils/quests/questProblems';
import { zoneId, type MapSize } from './mapEdits';
import { doorProblems, itemProblems, jobProblems, restThingProblems } from './jobProblems';
import { activityProblems, placeProblems } from './activities';
import { crowdLoad, crowdProblems } from './crowds';
import { placeDayProblems, sameTime } from './dayProblems';
import { isDoer, isStanding, isThing, isWall, type MapThing } from './mapThings';

export type MapProblem = { id: string; text: string; level: 'warning' | 'info' };
type Context = { projectData: ProjectData; map: StudioMap; size: MapSize; data: WorldLogicData; text: (fileId: number, textId: number) => string };

const isAlways = (condition: StudioCondition | null) => !condition || ('all' in condition && !condition.all.length);
const isNever = (condition: StudioCondition | null) => !!condition && 'any' in condition && !condition.any.length;

/** What would not work on this map, or would surprise its author, by thing */
export const mapProblems = (things: MapThing[], { projectData, map, size, data, text }: Context): MapProblem[] => {
  const problems: MapProblem[] = [];
  const { characters, characterTypes, events, quests, conversations } = projectData;
  const file = projectData.eventPlacements?.[map.dbSymbol];
  const byTile = new Map<string, MapThing[]>();
  const names = new Map<string, MapThing[]>();

  things.forEach((thing) => {
    const add = (problem: string, level: MapProblem['level'] = 'warning') => problems.push({ id: thing.id, text: problem, level });
    const question = (condition: StudioCondition | null, label: string, never = 'so they are never here') => {
      if (!condition) return;
      conditionProblems(condition, label).forEach((problem) => add(problem));
      memoryReferenceProblems(condition, data).forEach((problem) => add(problem));
      questReferenceProblems(condition, quests ?? {}).forEach((problem) => add(problem));
      if (isNever(condition)) add(`${label}: can never be true, ${never}.`);
    };
    if (thing.x >= size.width || thing.y >= size.height) add('Outside the map: the map became smaller in Tiled.');
    if (thing.kind === 'spot' || thing.kind === 'area') {
      names.set(thing.name, [...(names.get(thing.name) ?? []), thing]);
      if (thing.kind === 'area') {
        crowdProblems(projectData, map, thing.area, data, add);
        thing.area.crowd?.numbers.forEach(({ count, when }) => question(when, `How many, ${count}`, 'so it never counts'));
      }
      return;
    }
    if (!isStanding(thing)) return;
    const tile = `${thing.x},${thing.y}`;
    byTile.set(tile, [...(byTile.get(tile) ?? []), thing]);
    if (!isThing(thing) && isWall(map, thing.x, thing.y)) add('Stands on a wall tile. Fine behind a counter; elsewhere the player may not reach them.', 'info');

    if (isDoer(thing)) activityProblems(projectData, map, thing, things, add);

    if (thing.kind === 'character') {
      const { character, place, order } = thing;
      placeProblems(projectData, map, thing, data.mapName, add);
      const back = asksBack(character.dbSymbol, data);
      if (back) add(back === character.dbSymbol ? 'Their “when” asks where they are themselves: it is false.' : `Where they are depends on where ${data.speakerName(back)} is, and that depends on them again: neither is anywhere then.`);
      question(place.when, 'Here when');
      if (place.event && !events?.[place.event]) add(`Runs the event ${place.event}, which was deleted: only their lines are left.`);
      if (place.spot && !file?.spots.some((spot) => spot.key === place.spot)) add('Their spot was deleted: they stand on the tile it had when it was picked.', 'info');
      const blocker = character.places.slice(0, order).find((earlier) => isAlways(earlier.when));
      if (blocker) add(`Never here: an earlier place (${data.mapName(blocker.map)}) has no “when”, so they are always there.`);
      if (!blocker && !isNever(place.when)) placeDayProblems(thing, { projectData, data }, add);
      const twice = Object.values(projectData.eventPlacements ?? {}).find((other) =>
        other.placements.some((p) => {
          const event = p.event ? events?.[p.event] : undefined;
          return !!event && 'character' in event && event.character === character.dbSymbol;
        }),
      );
      if (twice) add(`Also placed as an event on ${data.mapName(twice.mapId)}: the player can meet them twice.`);
      if (place.movement) routeProblems(place.movement.route, add);
      jobProblems(character.behaviours, { place: place.key, graph: !!place.event }, { projectData, data, map, add, question });
      return;
    }

    const { placement } = thing;
    question(placement.here, 'Here when');
    if (placement.movement) routeProblems(placement.movement.route, add);
    if (placement.event && !events?.[placement.event]) add(placement.who ? `Runs the event ${placement.event}, which was deleted: only their lines are left.` : `The event ${placement.event} was deleted: nothing stands here in the game.`);
    if (placement.alias) names.set(`alias ${placement.alias}`, [...(names.get(`alias ${placement.alias}`) ?? []), thing]);
    if (placement.alias && characters?.[placement.alias] && things.some((other) => other.kind === 'character' && other.character.dbSymbol === placement.alias))
      add(`Its name for events, ${placement.alias}, is also a character on this map: events find this one.`);
    if (thing.kind === 'event') return;
    if (thing.kind === 'door') return doorProblems(placement, { projectData, data, map, add, question });
    if (thing.kind === 'rest') return restThingProblems(placement, { projectData, data, map, add, question });
    if (thing.kind === 'item') return itemProblems(placement, !!placement.appearance, { projectData, data, map, add, question });
    if (thing.kind === 'person') jobProblems(placement.behaviours, { place: '', graph: !!placement.event }, { projectData, data, map, add, question });

    const type = placement.who.replace(/^@/, '');
    if (thing.kind === 'person' && !characterTypes?.[type]) add(`The background type ${type} was deleted.`);
    const event = placement.event ? events?.[placement.event] : undefined;
    if (event && 'characterType' in event && thing.kind === 'person' && (event.character || event.characterType !== type))
      add(`Their event says it is ${event.character || event.characterType || 'nobody'}: conditions about “this person” may not fit.`, 'info');
    if (file)
      lineProblems(asPlacedPerson(file, placement), { data, quests: quests ?? {}, characters: characters ?? {}, conversations: conversations ?? {}, text: (id) => text(peopleFile(map.id), id), around: projectData }).forEach(
        (problem) => (problem.level === 'warning' || thing.kind === 'sign') && add(problem.text, problem.level),
      );
    const shared = placement.shared ? (characterTypes?.[type]?.lines.length ?? 0) : 0;
    if (thing.kind === 'sign' && !placement.lines.length) add('This sign has no words yet.');
    if (thing.kind === 'person' && !placement.lines.length && !shared && !placement.event && !placement.behaviours.length) add('They have nothing to say yet.', 'info');
  });

  byTile.forEach((group) => {
    // people who come and go often share a tile on purpose
    const always = group.filter((thing) => (thing.kind === 'character' ? false : isStanding(thing) && isAlways(thing.placement.here)));
    if (always.length > 1) always.slice(1).forEach((thing) => problems.push({ id: thing.id, text: `On the same tile as ${always[0].name}.`, level: 'warning' }));
    const people = group.filter(isDoer);
    people.forEach((one, i) => {
      const other = people.slice(0, i).find((before) => !(always.includes(one) && always.includes(before)) && sameTime(before, one, { projectData, data }) !== undefined);
      if (other) problems.push({ id: one.id, text: `On the same tile as ${other.name}${sameTime(other, one, { projectData, data })}.`, level: 'warning' });
    });
  });
  const load = crowdLoad(projectData, map, things.filter((thing) => thing.kind === 'person' || thing.kind === 'character').length);
  if (load) problems.push({ id: zoneId('a', map.dbSymbol, load.key), text: load.text, level: 'warning' });
  names.forEach((group, name) => {
    if (group.length > 1) group.slice(1).forEach((thing) => problems.push({ id: thing.id, text: `Another one here has the same name (${name}).`, level: 'info' }));
  });
  return problems;
};

const routeProblems = (route: string, add: (text: string) => void) => {
  const unknown = unknownRouteWords(route);
  if (unknown.length) add(`Its route has unknown words: ${unknown.join(', ')}.`);
};

/** Everything in the project that names a spot or area, in words */
export const zoneUsage = (projectData: ProjectData, data: WorldLogicData, map: StudioMap, key: string): string[] => {
  const subject = zoneSubject(map.dbSymbol, key);
  const about = (value: unknown) => {
    const question = value as { kind?: string; place?: string; signal?: string; subject?: string } | undefined;
    if (question?.kind === 'inside' || question?.kind === 'whereabouts') return question.place === subject;
    return question?.signal === 'place.entered' && question.subject === subject;
  };
  const asks = (entity: unknown) => {
    let found = false;
    walkJson(entity, (node) => {
      found ||= about(node) || about((node.window as { since?: unknown } | undefined)?.since);
    });
    return found;
  };
  const people = Object.values(projectData.characters ?? {});
  const does = (activity: StudioActivity | undefined) => (activity?.kind === 'stroll' && activity.area === key ? 'strolls here' : activity?.kind === 'round' && activity.stops.some((stop) => stop.spot === key) ? 'stops here on a round' : '');
  const guards = (job: StudioJob) => (job.kind !== 'blocks' ? '' : job.area === subject ? 'guards it' : job.aside === subject ? 'steps aside to it' : '');
  return [
    ...people.filter((person) => person.places.some((place) => place.map === map.id && place.spot === key)).map((person) => `${data.speakerName(person.dbSymbol)} stands here`),
    ...people.filter((person) => person.places.some((place) => place.map === map.id && place.by === key)).map((person) => `${data.speakerName(person.dbSymbol)} goes and comes by it`),
    // what they do here (H3.1)
    ...people.flatMap((person) => person.places.flatMap((place) => (place.map === map.id && does(place.activity) ? [`${data.speakerName(person.dbSymbol)} ${does(place.activity)}`] : []))),
    ...(projectData.eventPlacements?.[map.dbSymbol]?.placements ?? []).flatMap((p) => (does(p.activity) ? [`${p.who ? data.speakerName(p.who) : `event ${p.event}`} ${does(p.activity)}`] : [])),
    ...people.filter((person) => asks([person.lines, person.places, person.behaviours])).map((person) => `${data.speakerName(person.dbSymbol)} asks about it`),
    ...Object.values(projectData.characterTypes ?? {}).filter((type) => asks(type.lines)).map((type) => `${data.speakerName(`@${type.dbSymbol}`)} (background) asks about it`),
    ...Object.values(projectData.eventPlacements ?? {}).flatMap((file) => file.placements.filter((p) => asks([p.lines, p.here, p.behaviours])).map((p) => `${p.who ? data.speakerName(p.who) : `A ${thingKind(p) === 'rest' ? 'place to rest' : thingKind(p) ?? 'event'}`} on ${data.mapName(file.mapId)} asks about it`)),
    // doors that lead to it, guards who watch it or step aside to it (H2.2)
    ...Object.values(projectData.eventPlacements ?? {}).flatMap((file) =>
      file.placements.flatMap((p) =>
        p.behaviours.flatMap((job) => {
          const name = p.who ? data.speakerName(p.who) : 'A door';
          if (job.kind === 'door' && job.to?.map === map.id && job.to.spot === key) return [`${name} on ${data.mapName(file.mapId)} leads here`];
          return guards(job) ? [`${name} on ${data.mapName(file.mapId)} ${guards(job)}`] : [];
        }),
      ),
    ),
    ...people.flatMap((person) => person.behaviours.flatMap((job) => (guards(job) ? [`${data.speakerName(person.dbSymbol)} ${guards(job)}`] : []))),
    ...Object.values(projectData.events ?? {}).filter((event) => asks(event) || Object.values(event.commands).some((command) => command?.type === 'teleport_player' && command.spot === subject)).map((event) => `event ${event.dbSymbol}`),
    ...Object.values(projectData.quests ?? {}).filter(asks).map((quest) => `quest ${data.questName(quest.dbSymbol)}`),
    // those with a scene are listed above it on the card (H5.3)
    ...Object.values(projectData.worldStates ?? {}).flatMap(({ entries }) => entries.filter((entry) => !(isSituation(entry) && entry.scene) && asks(entry)).map((entry) => `“${entry.label || entry.key}” in Memory`)),
    ...Object.values(projectData.conversations ?? {}).filter(asks).map((conversation) => `conversation ${conversation.dbSymbol}`),
  ];
};
