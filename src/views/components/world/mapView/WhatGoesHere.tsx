import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { StudioCharacter } from '@modelEntities/character';
import { addSpot, placeCharacter, placeId, placeEvent, placePerson, placeSign, type Tile } from '@utils/map/mapEdits';
import { placeDoor, placeItem, placeRest, placeTrainer } from '@utils/map/mapJobs';
import { activePlace } from '@utils/map/mapThings';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { addHours, DAY, dayOf, hoursText, minutesOf, timeText } from '@utils/map/dayStrip';
import type { MapView } from './useMapView';
import { Sprite } from './Sprite';

type Group = 'Person' | 'Crowd' | 'Door' | 'Item' | 'Trainer' | 'Sign' | 'Place to rest' | 'Event' | 'Spot';
type Choice = { id: string; group: Group; label: string; hint?: string; sprite?: string; run: () => void };

const GROUPS: { group: Group; icon: string; hint: string }[] = [
  { group: 'Person', icon: '👤', hint: 'a character, or someone from the background' },
  { group: 'Crowd', icon: '👥', hint: 'people who fill a place: draw where' },
  { group: 'Door', icon: '🚪', hint: 'a door or passage to another map, or to elsewhere on this one' },
  { group: 'Item', icon: '🎒', hint: 'on the ground, to see or hidden' },
  { group: 'Trainer', icon: '⚔', hint: 'someone from Database › Trainers who wants to fight' },
  { group: 'Sign', icon: '🪧', hint: 'words on a board, a wall, a book' },
  { group: 'Place to rest', icon: '🛏', hint: 'a bed, a bench, a campfire: the time passes' },
  { group: 'Event', icon: '⚙', hint: 'an event graph, for one-off moments' },
  { group: 'Spot', icon: '⚑', hint: 'a named tile, for places of characters and memory' },
];
/** Things without a list of their own, and the words they are found by */
const FOUND_BY: Partial<Record<Group, string[]>> = { Crowd: ['crowd', 'people', 'market'], Door: ['door'], Sign: ['sign'], Spot: ['spot'], 'Place to rest': ['place to rest', 'rest', 'bed', 'bench', 'campfire', 'sleep', 'wait'] };
const SYMBOL = /^[a-z_][a-z0-9_]+$/;
const toSymbol = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^(\d)/, '_$1').replace(/_+$/, '');
/** Rows shown at once; typing finds the rest */
const SHOWN = 40;

type Props = { view: MapView; tile: Tile; at: { left: number; top: number }; onClose: () => void; onDrawArea: () => void; /** the same, with a crowd in it (H3.4) */ onDrawCrowd: () => void; /** asks where a new door leads */ onPickTarget: (id: string) => void };

/** "What goes here?": the menu of an empty tile. Two clicks for a person; typing searches everything */
export const WhatGoesHere = ({ view, tile, at, onClose, onDrawArea, onDrawCrowd, onPickTarget }: Props) => {
  const { map, change, data, projectData, holds } = view;
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<Group | undefined>();
  const [asking, setAsking] = useState<StudioCharacter | undefined>();
  const [place, setPlace] = useState(at);

  useLayoutEffect(() => {
    const box = ref.current;
    const around = box?.offsetParent;
    if (!box || !around) return;
    setPlace({ left: Math.max(4, Math.min(at.left, around.clientWidth - box.offsetWidth - 8)), top: Math.max(4, Math.min(at.top, around.clientHeight - box.offsetHeight - 8)) });
  }, [at, group, asking]);
  useEffect(() => {
    const outside = (event: Event) => event.target instanceof Node && !ref.current?.contains(event.target) && onClose();
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('mousedown', outside, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', outside, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const done = (edit: Parameters<typeof change>[0]) => {
    onClose();
    change(edit);
  };
  const choices = useMemo((): Choice[] => {
    const people = Object.values(projectData.characters ?? {}).map((character): Choice => {
      const now = activePlace(character, holds);
      return {
        id: `c:${character.dbSymbol}`, group: 'Person', label: data.speakerName(character.dbSymbol), sprite: character.sprite,
        hint: character.places.length ? `now at ${now ? data.mapName(now.map) : 'no place'}` : 'character, not on any map',
        run: () => (character.places.length ? setAsking(character) : done((draft) => placeCharacter(draft, map.dbSymbol, tile, character.dbSymbol))),
      };
    });
    const types = Object.values(projectData.characterTypes ?? {}).map((type): Choice => ({
      id: `@${type.dbSymbol}`, group: 'Person', label: data.speakerName(`@${type.dbSymbol}`), sprite: type.sprites.find(Boolean), hint: 'background',
      run: () => done((draft) => placePerson(draft, map.dbSymbol, tile, `@${type.dbSymbol}`)),
    }));
    const events = Object.values(projectData.events ?? {}).map((event): Choice => ({
      id: `e:${event.dbSymbol}`, group: 'Event', label: view.eventName(event.dbSymbol), hint: event.dbSymbol,
      run: () => done((draft) => placeEvent(draft, map.dbSymbol, tile, event.dbSymbol)),
    }));
    const items = data.itemOptions.map(({ id, label }): Choice => ({
      id: `i:${id}`, group: 'Item', label, hint: 'item', run: () => done((draft) => placeItem(draft, map.dbSymbol, tile, id)),
    }));
    const trainers = data.trainerOptions.map(({ id, label }): Choice => ({
      id: `t:${id}`, group: 'Trainer', label, sprite: projectData.trainers?.[id]?.resources?.character, hint: `trainer, ${view.trainerClass(id)}`,
      run: () => done((draft) => placeTrainer(draft, map.dbSymbol, tile, id, view.trainerClass(id))),
    }));
    const byLabel = (a: Choice, b: Choice) => a.label.localeCompare(b.label);
    return [...types.sort(byLabel), ...people.sort(byLabel), ...events.sort(byLabel), ...items, ...trainers];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectData, data, holds, map, tile]);

  const sign = () => done((draft) => placeSign(draft, map.dbSymbol, tile));
  const rest = () => done((draft) => placeRest(draft, map.dbSymbol, tile));
  const spot = (name = 'spot') => done((draft) => addSpot(draft, map.dbSymbol, tile, name));
  const door = () => {
    let id: string | undefined;
    done((draft) => (id = placeDoor(draft, map.dbSymbol, tile)));
    if (id) onPickTarget(id);
  };
  const crowd = () => {
    onClose();
    onDrawCrowd();
  };
  const pickGroup = (next: Group) => (next === 'Crowd' ? crowd() : next === 'Door' ? door() : next === 'Sign' ? sign() : next === 'Place to rest' ? rest() : next === 'Spot' ? spot() : setGroup(next));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = choices.filter((choice) => (!group || choice.group === group) && words.every((word) => `${choice.label} ${choice.id} ${choice.hint}`.toLowerCase().includes(word)));
  const listing = !!group || !!words.length;
  const extras = words.length && !group ? GROUPS.filter((entry) => (FOUND_BY[entry.group] ?? []).some((word) => word.startsWith(words[0]))) : [];
  const symbol = toSymbol(query);
  const makes = SYMBOL.test(symbol) && (!group || group === 'Person');
  const taken = (collection: 'characters' | 'characterTypes') => !!projectData[collection]?.[symbol];
  const create = (collection: 'characters' | 'characterTypes') =>
    done((draft) => {
      draft.newSpeaker(collection, symbol, query.trim());
      return collection === 'characters' ? placeCharacter(draft, map.dbSymbol, tile, symbol) : placePerson(draft, map.dbSymbol, tile, `@${symbol}`);
    });
  const newEvent = () => done((draft) => placeEvent(draft, map.dbSymbol, tile, draft.newEvent(query.trim() || 'New event')));

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="What goes here?"
      className="nowheel"
      style={{ position: 'absolute', ...place, width: 280, zIndex: 15, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 10, padding: 8, boxShadow: '0 8px 20px rgba(0,0,0,.45)' }}
    >
      {asking ? (
        <WhereElse character={asking} view={view} tile={tile} onDone={done} onBack={() => setAsking(undefined)} />
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            {group && (
              <button type="button" aria-label="Back" onClick={() => setGroup(undefined)}>
                ‹
              </button>
            )}
            <input
              autoFocus
              aria-label="Search what to place"
              placeholder={group ? `${group}: type to search` : 'What goes here? Type to search'}
              value={query}
              style={{ flex: 1 }}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (matches[0]?.run() ?? (extras[0] && pickGroup(extras[0].group)))}
            />
          </div>
          {!listing &&
            GROUPS.map((entry) => (
              <Row key={entry.group} icon={entry.icon} label={entry.group} hint={entry.hint} onPick={() => pickGroup(entry.group)} />
            ))}
          {!listing && <Row icon="▦" label="Area" hint="draw a named zone" onPick={() => (onClose(), onDrawArea())} />}
          {listing && (
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              {extras.map((entry) => (
                <Row key={entry.group} icon={entry.icon} label={entry.group} hint={entry.hint} onPick={() => pickGroup(entry.group)} />
              ))}
              {matches.slice(0, SHOWN).map((choice) => (
                <Row key={choice.id} sprite={choice.sprite} icon={choice.group === 'Person' ? '👤' : GROUPS.find((entry) => entry.group === choice.group)?.icon ?? ''} label={choice.label} hint={choice.hint} onPick={choice.run} />
              ))}
              {matches.length > SHOWN && <div className="muted">{matches.length - SHOWN} more: type to find them.</div>}
              {!matches.length && !extras.length && <div className="muted">{query ? `Nothing is called “${query}”.` : group === 'Trainer' ? 'No trainer yet: make one in Database › Trainers.' : 'Nobody yet. Type a name to make someone.'}</div>}
              {makes && !taken('characterTypes') && <Row icon="＋" label={`New background person “${query.trim()}”`} hint="many can share the look and lines" onPick={() => create('characterTypes')} />}
              {makes && !taken('characters') && <Row icon="＋" label={`New character “${query.trim()}”`} hint="one person with a name" onPick={() => create('characters')} />}
              {group === 'Event' && <Row icon="＋" label={query.trim() ? `New event “${query.trim()}”` : 'New event'} hint="an empty graph" onPick={newEvent} />}
            </div>
          )}
          <div className="muted" style={{ marginTop: 6, fontSize: 11 }}>
            x {tile.x}, y {tile.y}
          </div>
        </>
      )}
    </div>
  );
};

/** A named character is one person: placing them again moves them, or adds a place for another moment */
const WhereElse = ({ character, view, tile, onDone, onBack }: { character: StudioCharacter; view: MapView; tile: Tile; onDone: (edit: Parameters<MapView['change']>[0]) => void; onBack: () => void }) => {
  const { data, map, holds } = view;
  const name = data.speakerName(character.dbSymbol);
  const now = activePlace(character, holds) ?? character.places[character.places.length - 1];
  const hour = Math.floor(minutesOf(view.time) / 60) * 60;
  const [hours, setHours] = useState({ from: hour, to: (hour + 240) % DAY });
  const time = (side: 'from' | 'to') => <input type="time" aria-label={`Also here ${side}`} value={timeText(hours[side])} style={{ width: 92 }} onChange={(e) => e.target.value && setHours({ ...hours, [side]: minutesOf(e.target.value) })} />;
  const alsoFrom = () => {
    onDone((draft) => {
      const current = draft.character(character.dbSymbol);
      if (!current) return undefined;
      const { key, ...places } = addHours(current, dayOf(current, view.day), hours, { map: map.id, ...tile });
      draft.setCharacter(character.dbSymbol, places);
      return placeId(character.dbSymbol, key);
    });
    view.setFact('time', timeText(hours.from));
  };
  return (
    <div>
      <div style={{ marginBottom: 8 }}>
        <strong>{name}</strong> is one person and already has {character.places.length === 1 ? 'a place' : `${character.places.length} places`}:
        {character.places.map((place) => (
          <div key={place.key} className="muted">
            {data.mapName(place.map)}, x {place.x} y {place.y}
            {place.when ? `, when ${describeCondition(place.when, data)}` : ''}
          </div>
        ))}
      </div>
      <Row icon="→" label="Move them here" hint={character.places.length > 1 ? `from ${data.mapName(now.map)}, x ${now.x} y ${now.y}` : 'from there'} onPick={() => onDone((draft) => placeCharacter(draft, map.dbSymbol, tile, character.dbSymbol, { move: now.key }))} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '5px 6px' }}>
        <span style={{ width: 24, textAlign: 'center' }}>🕗</span> Also here, from {time('from')} to {time('to')}
        <button type="button" className="primary" disabled={hours.from === hours.to} title={hours.from === hours.to ? 'Pick two different times' : `Every day, ${hoursText(hours.from, hours.to || DAY)}`} onClick={alsoFrom}>
          Add
        </button>
      </div>
      <Row icon="＋" label="Also here, when…" hint="say when on their card" onPick={() => onDone((draft) => placeCharacter(draft, map.dbSymbol, tile, character.dbSymbol, { when: { all: [] } }))} />
      <button type="button" style={{ marginTop: 6 }} onClick={onBack}>
        ‹ Someone else
      </button>
    </div>
  );
};

const Row = ({ icon, sprite, label, hint, onPick }: { icon: string; sprite?: string; label: string; hint?: string; onPick: () => void }) => (
  <button type="button" className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', width: '100%', textAlign: 'left', background: 'transparent', padding: '5px 6px', color: 'var(--text)', fontSize: 13 }} onClick={onPick}>
    <span style={{ width: 24, flex: 'none', display: 'flex', justifyContent: 'center' }}>{sprite ? <Sprite name={sprite} direction={2} fit={24} /> : icon}</span>
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {hint && (
        <span className="muted" style={{ display: 'block', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {hint}
        </span>
      )}
    </span>
  </button>
);
