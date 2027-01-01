import React, { useMemo, useState } from 'react';
import { CHARACTER_VALIDATOR } from '@modelEntities/character';
import type { StudioDirection, StudioEventPlacement } from '@modelEntities/eventPlacements';
import type { StudioSpeaker } from '@modelEntities/characterType';
import { OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { readSpeaker } from '@hooks/useDialogueData';
import { useLineApi } from '@hooks/useLineApi';
import { withBarkLines } from '@utils/lines/lineEdits';
import {
  changeArea, changePlace, changeSpot, makeSimple, moveThings, placeCharacter, placeId, plainAppearance, removeThings, reorderPlace, simplePersonOf, turnThings,
} from '@utils/map/mapEdits';
import { arrivalOf, changeJob } from '@utils/map/mapJobs';
import { waysHere, wayWords } from '@utils/map/ways';
import { zoneUsage } from '@utils/map/mapProblems';
import { isThing, isWall, KIND_LABELS, type AreaThing, type CharacterThing, type DoorThing, type EventThing, type ItemThing, type MapThing, type OldThing, type PersonThing, type RestThing, type SignThing, type SpotThing } from '@utils/map/mapThings';
import { Facing, LinesOf, Part, Problems, STILL, TryTalk } from './cardParts';
import { CrowdPart } from './CrowdPart';
import { DoorPart, ItemPart, JobsPart, useOpenPage } from './JobCards';
import type { AreaTool } from './MapCanvas';
import { RestForm } from './RestForm';
import { MARKS } from './MapNodes';
import { Sprite } from './Sprite';
import { goThrough, speakersOf, type MapView } from './useMapView';
import { useTalk } from './useTalk';
import { WhatTheyDo } from './WhatTheyDo';
import { TheirDay } from '@components/world/day/TheirDay';
import { minutesOf, timeText } from '@utils/map/dayStrip';
import { ScenesOfPlace } from '@components/dialogue/SceneStarts';
import { toSceneName } from '@components/dialogue/ScenePick';
import { zoneSubject } from '@modelEntities/eventPlacements';

type Props<T extends MapThing = MapThing> = { view: MapView; thing: T; onOpenEditor: (id: string) => void; tool: AreaTool; setTool: (tool: AreaTool) => void; onPickTarget: (id: string) => void };

/** Everything about one thing, on the right of the map; the map stays usable */
export const ThingCard = (props: Props) => {
  const { view, thing, onOpenEditor } = props;
  const look = view.looks.get(thing.id);
  const problems = view.problems.filter((problem) => problem.id === thing.id);
  const turnable = thing.kind !== 'area' && thing.kind !== 'old' && thing.kind !== 'item' && thing.kind !== 'rest';
  const remove = () => {
    view.change((draft) => removeThings(draft, [thing.id]));
    view.select([]);
  };
  return (
    <div data-card={thing.id}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
        <span style={{ width: 44, height: 44, flex: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', background: 'var(--panel)', borderRadius: 8, overflow: 'hidden' }}>
          {look?.look.sprite ? <Sprite name={look.look.sprite} direction={thing.direction} fit={40} /> : isThing(thing) ? <span style={{ margin: 'auto', fontSize: 22 }}>{MARKS[thing.kind]}</span> : null}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{thing.name}</div>
          <div className="muted">
            {KIND_LABELS[thing.kind]}
            {look && !look.here && ' · not here now'}
          </div>
        </div>
        {turnable && <Facing value={thing.direction} onChange={(direction) => view.change((draft) => turnThings(draft, [thing.id], direction))} />}
      </div>
      <Problems problems={problems} />
      {thing.kind === 'person' && <PersonCard {...props} thing={thing} />}
      {thing.kind === 'sign' && <SignCard {...props} thing={thing} />}
      {thing.kind === 'door' && <DoorCard {...props} thing={thing} />}
      {thing.kind === 'item' && <ItemCard {...props} thing={thing} />}
      {thing.kind === 'rest' && <RestCard {...props} thing={thing} />}
      {thing.kind === 'character' && <CharacterCard {...props} thing={thing} />}
      {thing.kind === 'event' && <EventCard {...props} thing={thing} />}
      {thing.kind === 'spot' && <SpotCard {...props} thing={thing} />}
      {thing.kind === 'area' && <AreaCard {...props} thing={thing} />}
      {thing.kind === 'old' && <OldCard thing={thing} />}
      {thing.kind !== 'old' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {(thing.kind === 'person' || thing.kind === 'character' || thing.kind === 'event') && (
            <button type="button" title="The event graph: for what this card cannot do. They keep their words." onClick={() => onOpenEditor(thing.id)}>
              Open full editor
            </button>
          )}
          {thing.kind !== 'area' && <Position view={view} thing={thing} />}
          <button type="button" className="danger" style={{ marginLeft: 'auto' }} onClick={remove}>
            {thing.kind === 'character' ? 'Remove this place' : 'Delete'}
          </button>
        </div>
      )}
    </div>
  );
};

const Position = ({ view, thing }: { view: MapView; thing: MapThing }) => {
  const move = (x: number, y: number) => view.change((draft) => moveThings(draft, [thing.id], { x: x - thing.x, y: y - thing.y }, view.size));
  return (
    <span className="muted">
      x <NumberField label="X" value={thing.x} min={0} max={view.size.width - 1} onChange={(x) => move(x ?? 0, thing.y)} /> y <NumberField label="Y" value={thing.y} min={0} max={view.size.height - 1} onChange={(y) => move(thing.x, y ?? 0)} />
    </span>
  );
};

/** Whose lines this thing says, and what it would say now */
const useSpeakers = (view: MapView, thing: MapThing) => {
  const keys = speakersOf(thing, view.map);
  const id = keys.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const speakers = useMemo(() => keys.flatMap((key) => readSpeaker(view.projectData, key) ?? []).map((speaker) => withBarkLines(speaker)), [view.projectData, id]);
  const talkedTo = thing.kind === 'character' ? thing.character.dbSymbol : thing.kind === 'person' ? thing.placement.who : '';
  return { speakers, talk: useTalk(view, speakers, talkedTo) };
};
const wordsOf = (view: MapView, speakers: StudioSpeaker[]) => (from: number, text: number | null) => (text === null || !speakers[from] ? '' : view.text(speakers[from].csvFileId, text));

/** Their own lines, with a way to open one from elsewhere on the card and to add a gift */
const useOwnLines = (view: MapView, speaker: StudioSpeaker | undefined) => {
  const [request, setRequest] = useState<{ key: number } | undefined>();
  const api = useLineApi(speaker ?? NOBODY, view.data);
  const onGift = () => {
    const key = api.addGift();
    if (key !== undefined) setRequest({ key });
  };
  return { request, onGift, onOpenLine: (key: number) => setRequest({ key }) };
};
const NOBODY = CHARACTER_VALIDATOR.parse({ klass: 'Character', id: 0, dbSymbol: 'nobody', csvFileId: 0 }) as StudioSpeaker;

const placementEdit = (view: MapView, placement: StudioEventPlacement) => (change: Partial<StudioEventPlacement>) => view.change((draft) => draft.setPlacement(view.map.dbSymbol, placement.uid, change));

const Alias = ({ placement, set }: { placement: StudioEventPlacement; set: (change: Partial<StudioEventPlacement>) => void }) => (
  <Row label="Name for events">
    <CommitInput ariaLabel="Name for events" placeholder="none" title="Move and teleport nodes find it by this name" value={placement.alias} style={{ width: 150 }} onCommit={(value) => set({ alias: value.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') })} />
  </Row>
);

const PlacedSprite = ({ view, placement, none, set }: { view: MapView; placement: StudioEventPlacement; none: string; set: (change: Partial<StudioEventPlacement>) => void }) => {
  const look = placement.appearance?.appearance;
  const sprite = look && !look.isFromTileset ? look.characterName : '';
  return (
    <Row label="Look">
      <ProjectFileField
        label="Sprite"
        folder="graphics/characters"
        extensions={['.png']}
        value={sprite}
        onChange={(characterName) => set({ appearance: characterName ? { ...(placement.appearance ?? plainAppearance(placement.direction)), appearance: { isFromTileset: false, characterName, pattern: 0 } } : null })}
      />
      {!sprite && <span className="muted">{view.looks.get(`p:${view.map.dbSymbol}:${placement.uid}`)?.look.sprite ? `now ${none}` : none}</span>}
    </Row>
  );
};

const PersonCard = ({ view, thing, tool, setTool }: Props<PersonThing>) => {
  const { placement } = thing;
  const set = placementEdit(view, placement);
  const open = useOpenPage();
  const { speakers, talk } = useSpeakers(view, thing);
  const [own, shared] = speakers;
  const { request, onGift, onOpenLine } = useOwnLines(view, own);
  const typeName = view.data.speakerName(placement.who);
  const type = view.projectData.characterTypes?.[placement.who.slice(1)];
  return (
    <>
      <Part title="Says">
        <TryTalk talk={talk} name="them" words={wordsOf(view, speakers)} />
        {own && <LinesOf key={own.dbSymbol} view={view} speaker={own} title="Only this one says" talk={talk} from={0} request={request} hint={own.lines.length ? undefined : 'Nothing of their own: they say what every one of their type says.'} />}
        {type && (
          <label style={{ display: 'block', margin: '6px 0' }}>
            <input type="checkbox" checked={placement.shared} onChange={(e) => set({ shared: e.target.checked })} /> also says what every {typeName} says, after their own words
          </label>
        )}
        {shared && <LinesOf key={shared.dbSymbol} view={view} speaker={shared} title={`Every ${typeName} says`} talk={talk} from={1} folded={!!own?.lines.length} hint={`Changing these changes every ${typeName}, on every map.`} />}
      </Part>
      <JobsPart view={view} owner={{ map: view.map.dbSymbol, uid: placement.uid }} jobs={placement.behaviours} lines={own?.lines ?? []} onGift={onGift} onOpenLine={onOpenLine} setTool={setTool} />
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Always here." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      <Part title="What they do here">
        <WhatTheyDo view={view} thing={thing} activity={placement.activity} movement={placement.movement} graph={!!placement.event} onChange={set} tool={tool} setTool={setTool} />
      </Part>
      <Part title="More">
        <PlacedSprite view={view} placement={placement} none="one of their type's sprites" set={set} />
        <Alias placement={placement} set={set} />
        <button type="button" onClick={() => open('character', placement.who, '/world/characters')}>
          Open {typeName} in Characters
        </button>
      </Part>
    </>
  );
};

const SignCard = ({ view, thing }: Props<SignThing>) => {
  const { placement } = thing;
  const set = placementEdit(view, placement);
  const { speakers, talk } = useSpeakers(view, thing);
  return (
    <>
      <Part title="Says">
        {speakers[0] && <LinesOf key={speakers[0].dbSymbol} view={view} speaker={speakers[0]} title="Words" talk={talk} from={0} onlyTalk hint="A sign can change with the story: give its lines a When." />}
      </Part>
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Always here." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      <Part title="More">
        <PlacedSprite view={view} placement={placement} none="none: the sign is part of the map picture" set={set} />
        <Alias placement={placement} set={set} />
      </Part>
    </>
  );
};

const DoorCard = ({ view, thing, onPickTarget }: Props<DoorThing>) => {
  const { placement, job } = thing;
  const set = placementEdit(view, placement);
  const to = arrivalOf(view.projectData, job.to);
  const walkedInto = isWall(view.map, thing.x, thing.y) || !!view.looks.get(thing.id)?.look.sprite;
  return (
    <>
      <DoorPart
        view={view}
        uid={placement.uid}
        job={job}
        map={view.map}
        onPick={() => onPickTarget(thing.id)}
        onGo={to && (() => goThrough(view, thing))}
        arrival={
          to ? (
            <>
              <strong>{view.data.mapName(to.map.id)}</strong> <span className="muted">{to.door ? 'in front of the door on the other side' : to.spot ? `on the spot “${to.spot}”` : `on the tile x ${to.x} y ${to.y}`}</span>
            </>
          ) : (
            <span className="muted">Nowhere yet.</span>
          )
        }
      />
      <div className="muted" style={{ margin: '0 2px 8px' }}>
        {walkedInto ? 'Opens when the player walks into it.' : 'The player goes through by stepping on it.'} The arrows above say which way someone comes out here.
      </div>
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Always here." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      <Part title="More">
        <PlacedSprite view={view} placement={placement} none="none: the door is part of the map picture" set={set} />
        <Alias placement={placement} set={set} />
      </Part>
    </>
  );
};

const ItemCard = ({ view, thing }: Props<ItemThing>) => {
  const { placement, job } = thing;
  const set = placementEdit(view, placement);
  return (
    <>
      <ItemPart view={view} uid={placement.uid} job={job} />
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Always here." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      {!job.hidden && (
        <Part title="More">
          <PlacedSprite view={view} placement={placement} none="none yet" set={set} />
          <div className="muted">The next item you place starts with the same look.</div>
        </Part>
      )}
    </>
  );
};

/** A bed, a bench, a campfire (H3.2a) */
const RestCard = ({ view, thing }: Props<RestThing>) => {
  const { placement, job } = thing;
  const set = placementEdit(view, placement);
  const owner = { map: view.map.dbSymbol, uid: placement.uid };
  const change = (next: Partial<typeof job>) => view.change((draft) => changeJob(draft, owner, 0, next));
  const moves = (stepAnime: boolean) => set({ movement: { ...(placement.movement ?? STILL), stepAnime } });
  return (
    <>
      <Part title="Rest or wait here">
        <RestForm view={view} owner={owner} index={0} job={job} set={change} onCampfire={() => moves(true)} />
        <OptionalCondition label="Only when" none="At any time." value={job.when} onChange={(when) => change({ when })} data={view.data} />
        <div className="muted" style={{ marginTop: 4 }}>The player uses it from the tile next to it.</div>
      </Part>
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Always here." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      <Part title="More">
        <PlacedSprite view={view} placement={placement} none="none: it is part of the map picture" set={set} />
        <label style={{ display: 'block', margin: '4px 0' }} title="Its picture shows its four parts one after the other, as a fire that burns. Without a picture there is nothing to move">
          <input type="checkbox" checked={!!placement.movement?.stepAnime} onChange={(e) => moves(e.target.checked)} /> moves on the spot
        </label>
        <Alias placement={placement} set={set} />
      </Part>
    </>
  );
};

const CharacterCard = ({ view, thing, tool, setTool }: Props<CharacterThing>) => {
  const { character, place } = thing;
  const { speakers, talk } = useSpeakers(view, thing);
  const open = useOpenPage();
  const { request, onGift, onOpenLine } = useOwnLines(view, speakers[0]);
  const symbol = character.dbSymbol;
  const file = view.projectData.eventPlacements?.[view.map.dbSymbol];
  const set = (change: Parameters<typeof changePlace>[3]) => view.change((draft) => changePlace(draft, symbol, place.key, change));
  const goTo = (key: string, map: number) => {
    const target = Object.values(view.projectData.maps).find((entry) => entry.id === map);
    if (!target) return;
    const ids = [`c:${symbol}:${key}`];
    if (target.dbSymbol !== view.map.dbSymbol) view.openMap(target.dbSymbol, ids);
    else view.select(ids);
  };
  return (
    <>
      <Part title="Says">
        <TryTalk talk={talk} name={thing.name} words={wordsOf(view, speakers)} />
        {speakers[0] && <LinesOf key={symbol} view={view} speaker={speakers[0]} title={`${thing.name} says`} talk={talk} from={0} request={request} folded={speakers[0].lines.length > 6} />}
      </Part>
      <JobsPart view={view} owner={{ character: symbol }} jobs={character.behaviours} place={place.key} lines={speakers[0]?.lines ?? []} onGift={onGift} onOpenLine={onOpenLine} setTool={setTool} />
      <Part title="Their day">
        <TheirDay
          character={character}
          source={view.day}
          minute={minutesOf(view.time)}
          open={place.key}
          onEdit={view.editPlaces(symbol)}
          onAdd={(edit, hours) => {
            view.editPlaces(symbol)(edit);
            view.setFact('time', timeText(hours.from)); // or they would not be there yet
          }}
          onShow={(target) => goTo(target.key, target.map)}
          onRemove={(target) => view.change((draft) => removeThings(draft, [placeId(symbol, target.key)]))}
          onPickTile={(say, use) => setTool({ pick: { say, use } })}
        />
      </Part>
      <Part title="Places">
        <div className="muted" style={{ marginBottom: 4 }}>
          {thing.name} is at the first place whose “when” is true. They walk there, also in front of the player: through doors and over borders when it is on another map.
        </div>
        {character.places.map((entry, i) => {
          const current = entry.key === place.key;
          return (
            <div key={entry.key} data-place={entry.key} style={{ background: current ? 'var(--primary-soft)' : 'var(--card)', borderRadius: 8, padding: 6, margin: '4px 0' }}>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <span className="muted">{i + 1}.</span>
                <span role="button" style={{ flex: 1, cursor: 'pointer' }} onClick={() => goTo(entry.key, entry.map)}>
                  {view.data.mapName(entry.map)} <span className="muted">x {entry.x} y {entry.y}</span>
                </span>
                <button type="button" aria-label="Move up" disabled={!i} onClick={() => view.change((draft) => reorderPlace(draft, symbol, entry.key, -1))}>
                  ↑
                </button>
                <button type="button" aria-label="Move down" disabled={i === character.places.length - 1} onClick={() => view.change((draft) => reorderPlace(draft, symbol, entry.key, 1))}>
                  ↓
                </button>
              </div>
              {!current && <div className="muted">{entry.when ? `when ${describeCondition(entry.when, view.data)}` : 'otherwise'}</div>}
              {current && (
                <>
                  <OptionalCondition label="Here when" none={character.places.length > 1 ? 'Whenever no place above fits.' : 'Always here.'} value={place.when} onChange={(when) => set({ when })} data={view.data} />
                  {!!file?.spots.length && (
                    <Row label="On the spot">
                      <PickSelect label="Spot" none="none, on this tile" options={file.spots.map((spot) => ({ id: spot.key, label: spot.name || spot.key }))} value={place.spot} onChange={(spot) => set({ spot, ...(spot ? {} : { x: thing.x, y: thing.y }) })} />
                    </Row>
                  )}
                  {character.places.length > 1 && (
                    <Row label="Comes here">
                      <select aria-label="Comes here" value={place.comes ?? 'walks'} onChange={(e) => set({ comes: e.target.value === 'unseen' ? 'unseen' : undefined })}>
                        <option value="walks">walks</option>
                        <option value="unseen">only when nobody looks</option>
                      </select>
                    </Row>
                  )}
                  {character.places.some(({ map }) => map !== place.map) && <GoesBy view={view} character={character} place={place} spots={file?.spots ?? []} onChange={set} />}
                  <div className="muted" style={{ margin: '8px 0 4px' }}>What they do here</div>
                  <WhatTheyDo view={view} thing={thing} activity={place.activity} movement={place.movement} graph={!!place.event} onChange={set} tool={tool} setTool={setTool} />
                  {place.event && (
                    <Row label="Event graph">
                      <code>{view.eventName(place.event)}</code>
                      <button type="button" onClick={() => set({ event: '' })}>
                        Stop using it here
                      </button>
                    </Row>
                  )}
                </>
              )}
            </div>
          );
        })}
        <button type="button" title="A second place, next to this one, for another moment" onClick={() => view.change((draft) => placeCharacter(draft, view.map.dbSymbol, { x: Math.min(thing.x + 1, view.size.width - 1), y: thing.y }, symbol, { when: { all: [] } }))}>
          ＋ Another place, when…
        </button>
      </Part>
      <div style={{ marginBottom: 8 }}>
        <button type="button" onClick={() => open('character', symbol, '/world/characters')}>
          Open {thing.name} in Characters
        </button>
      </div>
    </>
  );
};

/** How they come here from another map, and leave again (H3.3) */
const GoesBy = ({ view, character, place, spots, onChange }: { view: MapView; character: CharacterThing['character']; place: CharacterThing['place']; spots: SpotThing['spot'][]; onChange: (change: { by: string | undefined }) => void }) => {
  const { projectData, data } = view;
  const ways = useMemo(() => waysHere(projectData, character.places, place), [projectData, character.places, place]);
  const by = spots.find(({ key }) => key === place.by);
  return (
    <>
      <Row label="Goes and comes by">
        <PickSelect label="Goes and comes by" none="doors and borders" options={spots.map((spot) => ({ id: spot.key, label: spot.name || spot.key }))} value={place.by ?? ''} onChange={(key) => onChange({ by: key || undefined })} />
      </Row>
      {!by && place.comes !== 'unseen' && ways.map(({ from, legs }) => (
        <div key={from.key} className="muted" data-way={from.key}>
          from {data.mapName(from.map)}: {legs ? wayWords(legs, data) : 'no way is known, so they walk into the picture'}
        </div>
      ))}
      {by && <div className="muted">From another map they appear on “{by.name || by.key}”, and there they are gone when they leave: a boat, a hole, a ladder.</div>}
    </>
  );
};

const EventCard = ({ view, thing, onOpenEditor }: Props<EventThing>) => {
  const { placement } = thing;
  const set = placementEdit(view, placement);
  const event = view.projectData.events?.[placement.event];
  const simple = simplePersonOf({ data: view.projectData }, placement);
  return (
    <>
      <Part title="Event">
        {event ? (
          <>
            <div>
              <code>{placement.event}</code> <span className="muted">{Object.keys(event.commands).length} blocks</span>
            </div>
            {(event.states ?? []).map((state, i) => (
              <div key={state.id} className={view.holds(state.condition) && (event.states ?? []).findIndex((s) => view.holds(s.condition)) === i ? undefined : 'muted'}>
                {i + 1}. {state.name}: {describeCondition(state.condition, view.data)}
              </div>
            ))}
            <button type="button" style={{ marginTop: 6 }} onClick={() => onOpenEditor(thing.id)}>
              Open the graph
            </button>
          </>
        ) : (
          <span className="warn">This event was deleted.</span>
        )}
      </Part>
      {simple && (
        <Part title="Only someone with lines">
          <div className="muted" style={{ marginBottom: 6 }}>
            This event has no graph and one state: the card can do all of it, without an event file.
          </div>
          <button
            type="button"
            className="primary"
            onClick={() =>
              void askConfirm('They become a simple person of this map. The empty event is removed if nothing else uses it. Ctrl+Z brings it back.', 'Make simple').then(
                (ok) => ok && view.change((draft) => makeSimple(draft, view.map.dbSymbol, placement.uid)),
              )
            }
          >
            Make this a simple person
          </button>
        </Part>
      )}
      <Part title="Here when">
        <OptionalCondition label="Here when" none="Whenever one of its states is active." value={placement.here} onChange={(here) => set({ here })} data={view.data} />
      </Part>
      <Part title="More">
        <Alias placement={placement} set={set} />
      </Part>
    </>
  );
};

const NameField = ({ value, onChange }: { value: string; onChange: (name: string) => void }) => (
  <Row label="Name">
    <CommitInput ariaLabel="Name" value={value} style={{ flex: 1 }} onCommit={(name) => onChange(name.trim() || value)} />
  </Row>
);
const Usage = ({ view, zone }: { view: MapView; zone: string }) => {
  const used = useMemo(() => zoneUsage(view.projectData, view.data, view.map, zone), [view.projectData, view.data, view.map, zone]);
  return (
    <Part title="Used by">
      {used.length ? used.map((entry) => <div key={entry}>{entry}</div>) : <span className="muted">Nothing else. A When can ask “The player is in a spot or area” or “Visited…”; quest goals can be done when the player walks in.</span>}
    </Part>
  );
};

/** Scenes that start when the player walks in (H5.3) */
const StartsHere = ({ view, zone, name }: { view: MapView; zone: string; name: string }) => (
  <Part title="Scenes that start here">
    <ScenesOfPlace key={zone} place={zoneSubject(view.map.dbSymbol, zone)} suggested={toSceneName(name)} data={view.data} />
  </Part>
);

const SpotCard = ({ view, thing }: Props<SpotThing>) => {
  const { spot } = thing;
  const set = (change: { name?: string; direction?: StudioDirection }) => view.change((draft) => changeSpot(draft, view.map.dbSymbol, spot.key, change));
  return (
    <>
      <Part title="Spot">
        <NameField key={spot.key} value={spot.name} onChange={(name) => set({ name })} />
        <div className="muted">Moving the spot moves everyone who stands on it.</div>
      </Part>
      <StartsHere view={view} zone={spot.key} name={spot.name} />
      <Usage view={view} zone={spot.key} />
    </>
  );
};

const AreaCard = ({ view, thing, setTool }: Props<AreaThing>) => {
  const { area } = thing;
  const set = (change: Parameters<typeof changeArea>[3]) => view.change((draft) => changeArea(draft, view.map.dbSymbol, area.key, change));
  return (
    <>
      <Part title="Area">
        <NameField key={area.key} value={area.name} onChange={(name) => set({ name })} />
        {area.rects.map((rect, i) => (
          <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
            <span className="muted" style={{ flex: 1 }}>
              x {rect.x} y {rect.y}, {rect.w} × {rect.h} tiles
            </span>
            {area.rects.length > 1 && (
              <button type="button" aria-label="Remove this part" onClick={() => set({ rects: area.rects.filter((_, j) => j !== i) })}>
                ✕
              </button>
            )}
          </div>
        ))}
        <button type="button" onClick={() => setTool({ area: thing.id })}>
          ＋ Draw another part
        </button>
        <div className="muted" style={{ marginTop: 4 }}>Drag it to move it, drag its corners to change its size.</div>
      </Part>
      <CrowdPart view={view} area={area} onChange={(crowd) => set({ crowd })} />
      <StartsHere view={view} zone={area.key} name={area.name} />
      <Usage view={view} zone={area.key} />
    </>
  );
};

const OldCard = ({ thing }: { thing: OldThing }) => (
  <Part title="Made elsewhere">
    <div>{thing.about}</div>
    <div className="muted">
      x {thing.x}, y {thing.y}. It keeps running as before; change it in its own editor.
    </div>
  </Part>
);

export const MANY = (view: MapView, ids: string[]) => ({
  remove: () => {
    view.change((draft) => removeThings(draft, ids));
    view.select([]);
  },
  turn: (direction: StudioDirection) => view.change((draft) => turnThings(draft, ids, direction)),
});
