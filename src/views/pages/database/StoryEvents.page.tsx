import React, { useEffect, useRef, useState } from 'react';
import { useGlobalState } from '@src/GlobalStateProvider';

type Step = { t: string; [key: string]: any };
type Rule = { time: string; flag: string; quest: string; x: string; y: string; dir: string };
type Npc = { id: number; name: string; x: number; y: number; graphic: string; dir: string; trigger: string; event: string; behaviour?: string; route?: string; speed?: string; schedule?: Rule[] };
type Doc = { version: 1; values: Record<string, number>; events: Record<string, Step[]>; npcs?: Record<string, Npc[]> };
type MapInfo = { png: string; width: number; height: number; tile: number; graphics: string[] };

const NpcPlacer = ({ doc, onChange, maps, path, eventNames }: { doc: Doc; onChange: (npcs: Record<string, Npc[]>) => void; maps: { id: number; dbSymbol: string; tiledFilename: string }[]; path: string; eventNames: string[] }) => {
  const [mapId, setMapId] = useState(maps[0]?.id ?? 0);
  const [info, setInfo] = useState<MapInfo | null>(null);
  const [picked, setPicked] = useState(-1);
  const map = maps.find((m) => m.id === mapId);
  useEffect(() => {
    if (map) window.api.storyMapInfo({ path, tiledFilename: map.tiledFilename }, setInfo, () => setInfo(null));
    setPicked(-1);
  }, [mapId]);
  const npcs = doc.npcs?.[mapId] ?? [];
  const setList = (list: Npc[]) => onChange({ ...doc.npcs, [mapId]: list });
  const edit = (patch: Partial<Npc>) => setList(npcs.map((n, i) => (i === picked ? { ...n, ...patch } : n)));
  const [zoom, setZoom] = useState<number | null>(null); // null = fit the map in the window
  const [area, setArea] = useState({ w: 800, h: 500 });
  const [hover, setHover] = useState('');
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wrap.current) return undefined;
    const watch = new ResizeObserver(() => wrap.current && setArea({ w: wrap.current.clientWidth, h: wrap.current.clientHeight }));
    watch.observe(wrap.current);
    return () => watch.disconnect();
  }, [!!info]);
  const tile = info?.tile ?? 16;
  const fit = info ? Math.min(4, (area.w - 20) / (info.width * tile), (area.h - 20) / (info.height * tile)) : 1;
  const scale = zoom ?? fit;
  const cell = tile * scale;
  const grid = cell >= 8;
  const line = 'rgba(255,255,255,.18)';
  const layers = [...(grid ? [`linear-gradient(${line} 1px, transparent 1px)`, `linear-gradient(90deg, ${line} 1px, transparent 1px)`] : []), ...(info?.png ? [`url(${info.png})`] : [])];
  const sizes = [...(grid ? [`${cell}px ${cell}px`, `${cell}px ${cell}px`] : []), ...(info?.png ? ['100% 100%'] : [])];
  const [sprites, setSprites] = useState<Record<string, string>>({});
  const graphicsKey = npcs.map((n) => n.graphic).join('|');
  useEffect(() => {
    const need = [...new Set(npcs.map((n) => n.graphic).filter((g) => g && !(g in sprites)))];
    if (!need.length) return;
    window.api.storySprites(
      { path, names: need },
      (found) => setSprites((s) => ({ ...s, ...Object.fromEntries(need.map((g) => [g, found[g] ?? ''])) })),
      () => undefined
    );
  }, [graphicsKey]);
  const current = npcs[picked];
  const text = (key: 'name' | 'graphic' | 'event', hint: string, list?: string) => (
    <input placeholder={hint} title={hint} list={list} value={current[key]} onChange={(e) => edit({ [key]: e.target.value })} />
  );
  return (
    <div style={{ display: 'flex', gap: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <select value={mapId} onChange={(e) => setMapId(Number(e.target.value))}>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id} {m.dbSymbol}
            </option>
          ))}
        </select>
        {' '}
        <button onClick={() => setZoom(Math.max(0.1, scale / 1.25))}>−</button>
        <button onClick={() => setZoom(Math.min(8, scale * 1.25))}>+</button>
        <button onClick={() => setZoom(null)}>Fit whole map</button>
        <button onClick={() => setZoom(1)}>100%</button> {Math.round(scale * 100)}% {hover && `· tile ${hover}`}
        <p>{info?.png ? 'Click a tile to add an NPC, click an NPC to edit it.' : 'No map picture yet (open the map in Studio so it creates one). The grid still works.'}</p>
        {info && (
          <div ref={wrap} style={{ overflow: 'auto', height: 'calc(100vh - 200px)' }}>
          <div
            style={{
              position: 'relative',
              width: info.width * cell,
              height: info.height * cell,
              backgroundColor: '#333',
              backgroundImage: layers.join(', ') || 'none',
              backgroundSize: sizes.join(', '),
              imageRendering: 'pixelated',
            }}
            onMouseMove={(e) => {
              const area2 = e.currentTarget.getBoundingClientRect();
              setHover(`${Math.floor((e.clientX - area2.left) / cell)}, ${Math.floor((e.clientY - area2.top) / cell)}`);
            }}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const x = Math.floor((e.clientX - box.left) / cell);
              const y = Math.floor((e.clientY - box.top) / cell);
              setList([...npcs, { id: 0, name: `npc_${npcs.length + 1}`, x, y, graphic: '', dir: 'down', trigger: 'talk', event: '' }]);
              setPicked(npcs.length);
            }}
          >
            {npcs.map((n, i) => (
              <div
                key={i}
                title={n.name}
                onClick={(e) => (e.stopPropagation(), setPicked(i))}
                style={{ position: 'absolute', left: n.x * cell, top: n.y * cell, width: Math.max(cell, 6), height: Math.max(cell, 6), boxSizing: 'border-box', backgroundColor: i === picked ? '#fc08' : sprites[n.graphic] ? 'transparent' : '#5b4bb5cc', backgroundImage: sprites[n.graphic] ? `url(${sprites[n.graphic]})` : undefined, backgroundSize: '400% 400%', imageRendering: 'pixelated', border: '2px solid #fff', fontSize: 10, overflow: 'hidden', color: '#fff' }}
              >
                {cell >= 20 && !sprites[n.graphic] ? n.name : ''}
              </div>
            ))}
          </div>
          </div>
        )}
      </div>
      {current && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: 220, position: 'sticky', top: 0, alignSelf: 'flex-start' }}>
          <b>NPC at {current.x}, {current.y}</b>
          {text('name', 'name')}
          {text('graphic', 'sprite in graphics/characters', 'dl-graphics')}
          {sprites[current.graphic] && <div title="first frame of the sheet" style={{ width: 64, height: 64, backgroundImage: `url(${sprites[current.graphic]})`, backgroundSize: '400% 400%', imageRendering: 'pixelated' }} />}
          <select value={current.dir} onChange={(e) => edit({ dir: e.target.value })}>
            {['down', 'left', 'right', 'up'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select value={current.trigger} onChange={(e) => edit({ trigger: e.target.value })}>
            {['talk', 'touch', 'auto', 'parallel'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          {text('event', 'story event to run', 'dl-events')}
          {current.event && !eventNames.includes(current.event) && <span style={{ color: 'orange' }}>No story event with that name</span>}
          <select value={current.behaviour ?? 'stand'} onChange={(e) => edit({ behaviour: e.target.value })}>
            <option value="stand">stands still</option>
            <option value="wander">wanders around</option>
            <option value="approach">walks toward you</option>
            <option value="patrol">follows a patrol route</option>
          </select>
          {current.behaviour === 'patrol' && <Field field={['route', 'up 3, down 3', 'route']} value={current.route ?? ''} set={(v) => edit({ route: v })} />}
          {current.behaviour && current.behaviour !== 'stand' && (
            <select value={current.speed ?? '3'} onChange={(e) => edit({ speed: e.target.value })}>
              <option value="2">walks slowly</option>
              <option value="3">walks normally</option>
              <option value="4">walks fast</option>
            </select>
          )}
          <details>
            <summary>Daily routine &amp; story changes ({(current.schedule ?? []).length})</summary>
            {(current.schedule ?? []).map((r, k) => {
              const rule = (patch: Partial<Rule>) => edit({ schedule: (current.schedule ?? []).map((x, j) => (j === k ? { ...x, ...patch } : x)) });
              return (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, margin: '8px 0', borderTop: '1px solid #555', paddingTop: 4 }}>
                  <input placeholder="time, e.g. 08:00-18:00" value={r.time} onChange={(e) => rule({ time: e.target.value })} />
                  <input placeholder="only once this flag is on" list="dl-names" value={r.flag} onChange={(e) => rule({ flag: e.target.value })} />
                  <input placeholder="only once this quest is finished" list="dl-quests" value={r.quest} onChange={(e) => rule({ quest: e.target.value })} />
                  <span>
                    stands at <input style={{ width: 44 }} type="number" placeholder={String(current.x)} value={r.x} onChange={(e) => rule({ x: e.target.value })} />,
                    <input style={{ width: 44 }} type="number" placeholder={String(current.y)} value={r.y} onChange={(e) => rule({ y: e.target.value })} />
                    <select value={r.dir} onChange={(e) => rule({ dir: e.target.value })}>
                      {['', 'down', 'left', 'right', 'up'].map((d) => (
                        <option key={d} value={d}>{d || 'same facing'}</option>
                      ))}
                    </select>
                    <button onClick={() => edit({ schedule: (current.schedule ?? []).filter((_, j) => j !== k) })}>✕</button>
                  </span>
                </div>
              );
            })}
            <button onClick={() => edit({ schedule: [...(current.schedule ?? []), { time: '', flag: '', quest: '', x: '', y: '', dir: '' }] })}>＋ Add rule</button>
            <div style={{ fontSize: 11, opacity: 0.7 }}>When the map loads, the first rule that fits decides where this NPC stands. If rules exist and none fit, the NPC is not there.</div>
          </details>
          <button onClick={() => (setList(npcs.filter((_, i) => i !== picked)), setPicked(-1))}>Delete NPC</button>
        </div>
      )}
      <datalist id="dl-graphics">
        {info?.graphics.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
    </div>
  );
};
// label and fields per step. Field = [key, hint, kind]. kind: long, num, a|b (menu) or a suggestion list
const STEPS: Record<string, [string, [string, string, string?][]]> = {
  say: ['Say', [['speaker', 'Speaker'], ['text', 'What they say', 'long']]],
  choice: ['Player choice', [['speaker', 'Speaker (optional)'], ['prompt', 'Question or statement shown with the choices (optional)', 'long']]],
  stages: ['Talk in stages', []],
  stagecontrol: ['Stage control', [['action', '', 'next:go to the next stage|stay:stay on this stage|goto:go to stage…|restart:start over'], ['n', 'stage number', 'num']]],
  stop: ['Stop here (end the event)', []],
  if: ['If', [['kind', '', 'flag:flag is on|flag_off:flag is off|chance:random chance|value:value|relation:relationship|faction:faction standing|quest_done:quest is finished|quest_active:quest is in progress|quest_failed:quest has failed|beaten:trainer already beaten|has_item:player has item|money:player has money|has_pokemon:Pokémon in party|time:time of day|script:Ruby says yes']]],
  move: ['Move / behaviour', [['who', '', 'who'], ['route', 'click arrows or type: up 3, face_left', 'route'], ['loop', '', 'once|repeat'], ['after', '', 'wait|continue']]],
  waitmove: ['Wait for all moves to finish', []],
  picture: ['Show picture', [['name', 'file in Graphics/Pictures'], ['x', 'x', 'num'], ['y', 'y', 'num']]],
  unpicture: ['Hide picture', []],
  flash: ['Screen flash', []],
  wait: ['Wait', [['n', 'frames', 'num']]],
  warp: ['Teleport player', [['map', 'map', 'maps'], ['x', 'x', 'num'], ['y', 'y', 'num']]],
  fade: ['Fade screen', [['mode', '', 'out|in']]],
  shake: ['Shake screen', []],
  sound: ['Sound effect', [['name', 'file in audio/se']]],
  music: ['Music', [['name', 'file in audio/bgm']]],
  flag: ['Set flag', [['name', 'flag name', 'names'], ['on', '', 'on|off']]],
  value: ['Change value / relationship', [['name', 'e.g. gold', 'names'], ['mode', '', '1:add|0:set to'], ['n', 'amount', 'num']]],
  quest: ['Quest', [['action', '', 'start|fail|reward'], ['id', 'quest', 'quests']]],
  item: ['Give item', [['id', 'item', 'items'], ['n', 'count', 'num']]],
  pokemon: ['Give Pokémon', [['id', 'Pokémon', 'pokemon'], ['n', 'level', 'num']]],
  wild: ['Wild battle', [['id', 'Pokémon', 'pokemon'], ['n', 'level', 'num']]],
  trainer: ['Trainer battle', [['id', 'trainer number', 'trainers']]],
  emote: ['Emote bubble', [['type', '', 'exclamation|interrogation|love|joy|happy|sad|angry|sulk|music|nocomment'], ['who', '', 'who'], ['lift', 'lift above head (px)', 'num']]],
  camera: ['Camera pan', [['who', 'player or event number'], ['seconds', 'seconds', 'num']]],
  walk: ['Walk this NPC to a tile', [['x', 'x', 'num'], ['y', 'y', 'num']]],
  shop: ['Open shop', [['items', 'potion, antidote']]],
  remove: ['Remove this NPC for good', []],
  relate: ['Relationship change', [['who', 'character, e.g. doran'], ['attr', '', 'trust|friendship|respect|loyalty|fear|affection|rivalry|suspicion|gratitude|hostility|obligation'], ['n', 'change (+/-)', 'num']]],
  faction: ['Faction standing', [['who', 'faction name'], ['n', 'change (+/-)', 'num']]],
  once: ['Only the first time', []],
  objective: ['Quest objective done', [['id', 'quest', 'quests'], ['n', 'objective number', 'num']]],
  sprite: ['Change NPC look', [['who', '', 'who'], ['name', 'sprite in graphics/characters']]],
  takeitem: ['Take item', [['id', 'item', 'items'], ['n', 'count', 'num']]],
  money: ['Give / take money', [['n', 'amount (negative takes)', 'num']]],
  heal: ['Heal the party', []],
  call: ['Run another event', [['id', 'event', 'events']]],
  script: ['Ruby script (advanced)', [['text', 'code', 'long']]],
};
const GROUPS: Record<string, string[]> = {
  Talk: ['say', 'choice', 'emote'],
  Logic: ['if', 'once', 'stages', 'stagecontrol', 'stop', 'call', 'wait', 'script'],
  Movement: ['move', 'walk', 'waitmove', 'warp', 'camera', 'sprite', 'remove'],
  'Screen & sound': ['fade', 'shake', 'flash', 'picture', 'unpicture', 'sound', 'music'],
  'Story & rewards': ['quest', 'objective', 'relate', 'faction', 'flag', 'value', 'item', 'takeitem', 'money', 'heal', 'pokemon', 'shop', 'wild', 'trainer'],
};
let npcChoices: { id: number; name: string }[] = [];
let mapChoices: { id: number; dbSymbol: string }[] = [];
const slug = (t: string) => t.trim().toLowerCase().replace(/\W+/g, '_');
const names = (n: any): string[] => {
  if (n.t === 'relate') return [`rel_${slug(n.who)}_${n.attr}`];
  if (n.t === 'faction') return [`fac_${slug(n.who)}`];
  if (n.t === 'once') return [`once_${n.uid}`];
  if (n.t === 'stages') return [`stage_${n.uid}`, `stage_${n.uid}_adv`];
  if (n.t === 'if' && n.kind === 'relation') return [`rel_${slug(n.name)}`];
  if (n.t === 'if' && n.kind === 'faction') return [`fac_${slug(n.name)}`];
  return n.name && (['flag', 'value'].includes(n.t) || ['flag', 'value'].includes(n.kind)) ? [n.name] : [];
};
const create = (t: string): Step => {
  const step: Step = { t };
  STEPS[t][1].forEach(([k, , kind]) => (step[k] = kind?.includes('|') ? kind.split('|')[0].split(':')[0] : ''));
  if (t === 'stages') Object.assign(step, { uid: Math.random().toString(36).slice(2, 8), stages: [{ steps: [] }, { steps: [] }] });
  if (t === 'once') Object.assign(step, { uid: Math.random().toString(36).slice(2, 8), steps: [] });
  if (t === 'choice') step.options = [{ label: 'Yes', steps: [] }, { label: 'No', steps: [] }];
  if (t === 'if') Object.assign(step, { then: [], else: [] });
  return step;
};

let dragged: { list: Step[]; index: number } | null = null;
let clipboard: Step | null = null;
const make = (t: string, patch: object = {}): Step => ({ ...create(t), ...patch });
const say = (text: string) => make('say', { text });
type Recipe = { icon: string; about: string; ask: [string, string, string?][]; build: (a: Record<string, string>, id: string) => Step[] };
const RECIPES: Record<string, Recipe> = {
  'Talk to someone': { icon: '💬', about: 'An NPC says something.', ask: [['speaker', 'Who is speaking?'], ['text', 'What do they say?', 'long']], build: (a) => [make('say', { speaker: a.speaker, text: a.text })] },
  Sign: { icon: '🪧', about: 'Text the player reads.', ask: [['text', 'What does it say?', 'long']], build: (a) => [say(a.text)] },
  'Quest giver': {
    icon: '📜',
    about: 'Offers a quest, then thanks and rewards.',
    ask: [['quest', 'Which quest?', 'quests'], ['offer', 'What do they say to offer it?', 'long'], ['thanks', 'What do they say when it is done?', 'long']],
    build: (a) => [
      make('if', {
        kind: 'quest_done', name: a.quest, then: [say(a.thanks), make('quest', { action: 'reward', id: a.quest })],
        else: [make('if', { kind: 'quest_active', name: a.quest, then: [say('Still working on it? Good luck.')], else: [say(a.offer), make('choice', { options: [{ label: 'Accept', steps: [make('quest', { id: a.quest }), say('Thank you!')] }, { label: 'Not now', steps: [say('Come back when you are ready.')] }] })] })],
      }),
    ],
  },
  'Gift (once)': {
    icon: '🎁', about: 'Gives an item one time only.',
    ask: [['item', 'Which item?', 'items'], ['count', 'How many?', 'num'], ['text', 'What do they say?', 'long']],
    build: (a, id) => [make('if', { kind: 'flag', name: `${id}_given`, then: [say('I already gave you my gift.')], else: [say(a.text), make('item', { id: a.item, n: a.count || '1' }), make('flag', { name: `${id}_given` })] })],
  },
  Shopkeeper: { icon: '🛒', about: 'Greets and opens a shop.', ask: [['text', 'Greeting', 'long'], ['items', 'Items for sale (e.g. potion, antidote)']], build: (a) => [say(a.text), make('shop', { items: a.items })] },
  'Trainer battle': {
    icon: '⚔️', about: 'Challenges the player once.',
    ask: [['trainer', 'Which trainer?', 'trainers'], ['before', 'Says before the fight', 'long'], ['after', 'Says after losing', 'long']],
    build: (a) => [make('if', { kind: 'beaten', then: [say(a.after)], else: [say(a.before), make('trainer', { id: a.trainer })] })],
  },
  'Relationship choice': {
    icon: '❤️', about: 'A choice that raises or lowers a feeling.',
    ask: [['who', 'Which character? (e.g. doran)'], ['attr', 'Which feeling?', 'trust|friendship|respect|loyalty|fear|affection|rivalry|suspicion|gratitude|hostility|obligation'], ['line', 'What do they ask or say?', 'long'], ['yes', 'Answer that raises it'], ['no', 'Answer that lowers it']],
    build: (a) => [say(a.line), make('choice', { options: [{ label: a.yes, steps: [make('relate', { who: a.who, attr: a.attr, n: '1' })] }, { label: a.no, steps: [make('relate', { who: a.who, attr: a.attr, n: '-1' })] }] })],
  },
  'Door / warp': { icon: '🌀', about: 'Moves the player to another map.', ask: [['map', 'Where to?', 'maps'], ['x', 'x', 'num'], ['y', 'y', 'num']], build: (a) => [make('fade'), make('warp', { map: a.map, x: a.x, y: a.y }), make('fade', { mode: 'in' })] },
  Cutscene: { icon: '🎬', about: 'Fade, scene, dialogue. Add moves after.', ask: [['text', 'First line of dialogue', 'long']], build: (a) => [make('fade'), make('wait', { n: '20' }), make('fade', { mode: 'in' }), say(a.text)] },
  'Delivery request': {
    icon: '📦', about: 'Wants items; takes them when delivered.',
    ask: [['item', 'Which item do they want?', 'items'], ['count', 'How many?', 'num'], ['ask', 'What do they say when asking?', 'long'], ['thanks', 'What do they say when you deliver?', 'long']],
    build: (a, id) => [make('if', { kind: 'flag', name: `${id}_done`, then: [say('Thanks again!')], else: [make('if', { kind: 'has_item', name: a.item, n: a.count || '1', then: [say(a.thanks), make('takeitem', { id: a.item, n: a.count || '1' }), make('flag', { name: `${id}_done` })], else: [say(a.ask)] })] })],
  },
  Healer: { icon: '🩹', about: 'Heals the whole party.', ask: [['text', 'What do they say?', 'long']], build: (a) => [say(a.text), make('fade'), make('heal'), make('wait', { n: '20' }), make('fade', { mode: 'in' }), say('Your Pokémon are fully healed.')] },
  'Conversation in stages': {
    icon: '🪜', about: 'Different talk each time the player returns.',
    ask: [['one', 'Stage 1: what they say the first time', 'long'], ['two', 'Stage 2: the next time', 'long'], ['three', 'Stage 3: every time after', 'long']],
    build: (a) => [make('stages', { stages: [{ steps: [say(a.one)] }, { steps: [say(a.two)] }, { steps: [say(a.three)] }] })],
  },
  'Empty event': { icon: '⬜', about: 'Start from nothing.', ask: [], build: () => [] },
};

const Wizard = ({ existing, onCreate, onCancel }: { existing: string[]; onCreate: (id: string, steps: Step[]) => void; onCancel: () => void }) => {
  const [pick, setPick] = useState('');
  const [a, setA] = useState<Record<string, string>>({});
  const recipe = RECIPES[pick];
  const id = slug(a.event ?? '');
  const start = (key: string) => {
    setPick(key);
    setA({ event: '', ...Object.fromEntries(RECIPES[key].ask.map(([k, , kind]) => [k, kind?.includes('|') ? kind.split('|')[0] : ''])) });
  };
  if (!recipe)
    return (
      <div>
        <h3>What do you want to make?</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
          {Object.entries(RECIPES).map(([key, r]) => (
            <button key={key} onClick={() => start(key)} style={{ textAlign: 'left', padding: 10, background: '#2a2a35', color: '#eee', border: '1px solid #555', borderRadius: 8 }}>
              <div style={{ fontSize: 22 }}>{r.icon}</div>
              <b>{key}</b>
              <div style={{ opacity: 0.7, fontSize: 12 }}>{r.about}</div>
            </button>
          ))}
        </div>
        <p><button onClick={onCancel}>Cancel</button></p>
      </div>
    );
  return (
    <div style={{ maxWidth: 520 }}>
      <h3>{recipe.icon} {pick}</h3>
      {[['event', 'Name this event (e.g. marek_intro)'] as [string, string, string?], ...recipe.ask].map((f) => (
        <div key={f[0]} style={{ margin: '8px 0' }}>
          <div>{f[1]}</div>
          <Field field={[f[0], f[1], f[2]]} value={a[f[0]] ?? ''} set={(v) => setA({ ...a, [f[0]]: v })} />
        </div>
      ))}
      {existing.includes(id) && <div style={{ color: 'orange' }}>An event with that name already exists.</div>}
      <button disabled={!id || existing.includes(id)} onClick={() => onCreate(id, recipe.build(a, id))}>Create event</button> <button onClick={() => setPick('')}>Back</button>
    </div>
  );
};

const check = (doc: Doc, lists: Record<string, string[]>) => {
  const issues: { event: string; text: string }[] = [];
  Object.entries(doc.events).forEach(([event, steps]) => {
    const bad = (text: string) => issues.push({ event, text });
    const walk = (list: Step[]) =>
      list.forEach((s) => {
        const label = STEPS[s.t][0];
        STEPS[s.t][1].forEach(([k, , kind]) => {
          if (!kind || ['num', 'long'].includes(kind) || kind.includes('|')) return;
          if (s[k] === '') bad(`${label}: ${k} is empty`);
          else if (lists[kind] && !lists[kind].includes(String(s[k]))) bad(`${label}: "${s[k]}" is not a known ${kind}`);
        });
        if (s.t === 'say' && !s.text) bad('Say: no text');
        if (s.t === 'if' && s.kind === 'has_item' && !lists.items.includes(s.name)) bad(`If: "${s.name}" is not a known item`);
        if (s.t === 'call' && s.id === event) bad('Run another event: calls itself');
        if (s.t === 'if' && ['flag', 'value', 'time'].includes(s.kind) && !s.name) bad('If / else: name is empty');
        if (['flag', 'value'].includes(s.t) && !s.name) bad(`${label}: name is empty`);
        if (s.t === 'if' && s.kind?.startsWith('quest_') && !lists.quests.includes(s.name)) bad(`If / else: "${s.name}" is not a known quest`);
        s.options?.forEach((o: { steps: Step[] }) => walk(o.steps));
        walk(s.then ?? []);
        walk(s.steps ?? []);
        s.stages?.forEach((st: { steps: Step[] }) => walk(st.steps));
        walk(s.else ?? []);
      });
    if (!steps.length) bad('is empty');
    walk(steps);
  });
  return issues;
};

const Preview = ({ steps, events }: { steps: Step[]; events: Record<string, Step[]> }) => {
  const [log, setLog] = useState<string[]>([]);
  const [ask, setAsk] = useState<{ q: string; options: string[]; pick: (i: number) => void } | null>(null);
  const line = (t: string) => setLog((l) => [...l, t]);
  const choose = (q: string, options: string[]) => new Promise<number>((pick) => setAsk({ q, options, pick: (i) => (setAsk(null), pick(i)) }));
  const run = async (list: Step[], depth = 0): Promise<void> => {
    for (const s of list) {
      if (s.t === 'say') line(`${s.speaker || '…'}: ${s.text}`);
      else if (s.t === 'choice') {
        if (s.prompt) line(`${s.speaker || '…'}: ${s.prompt}`);
        const i = await choose('Player chooses', s.options.map((o: { label: string }) => o.label));
        line(`▶ ${s.options[i].label}`);
        await run(s.options[i].steps, depth);
      } else if (s.t === 'if') await run((await choose(`If ${s.invert === 'yes' ? 'NOT ' : ''}${s.kind} ${s.name ?? ''} ${s.n ?? ''}?`, ['Yes', 'No'])) === 0 ? s.then : s.else, depth);
      else if (s.t === 'once') await run(s.steps, depth);
      else if (s.t === 'stages') await run(s.stages[await choose('Which stage is the player on?', s.stages.map((_: unknown, k: number) => `Stage ${k + 1}`))].steps, depth);
      else if (s.t === 'call' && depth < 5) await run(events[s.id] ?? [], depth + 1);
      else line(`· ${STEPS[s.t][0]}: ${STEPS[s.t][1].map((f) => s[f[0]]).filter(Boolean).join(', ')}`);
    }
  };
  useEffect(() => void run(steps).then(() => line('— end —')), []);
  return (
    <div style={{ background: '#1d1d26', padding: 10, borderRadius: 8, margin: '8px 0' }}>
      {log.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
      {ask && (
        <div>
          <i>{ask.q}</i> {ask.options.map((o, i) => <button key={i} onClick={() => ask.pick(i)}>{o}</button>)}
        </div>
      )}
    </div>
  );
};

const Field = ({ field, value, set }: { field: [string, string, string?]; value: any; set: (v: any) => void }) => {
  const [, hint, kind] = field;
  if (kind === 'not')
    return (
      <label>
        <input type="checkbox" checked={value === 'yes'} onChange={(e) => set(e.target.checked ? 'yes' : 'no')} /> NOT
      </label>
    );
  if (kind === 'who' || kind === 'maps')
    return (
      <select value={value} onChange={(e) => set(e.target.value)}>
        {kind === 'who' ? [{ id: 'this', name: 'This NPC' }, { id: 'player', name: 'Player' }, ...npcChoices.map((n) => ({ id: String(n.id), name: `NPC: ${n.name}` }))].map((o) => <option key={o.id} value={o.id}>{o.name}</option>) : [{ id: '', dbSymbol: 'choose a map' }, ...mapChoices].map((m) => <option key={m.id} value={m.id}>{m.id} {m.dbSymbol}</option>)}
      </select>
    );
  if (kind === 'route')
    return (
      <span>
        <input style={{ width: 220 }} placeholder={hint} value={value} onChange={(e) => set(e.target.value)} />
        {[['↑', 'up'], ['↓', 'down'], ['←', 'left'], ['→', 'right'], ['⟲', 'face_player'], ['⏱', 'wait 30']].map(([label, word]) => (
          <button key={word} onClick={() => set(`${value ? `${value}, ` : ''}${word}`)}>{label}</button>
        ))}
        <button onClick={() => set('')}>clear</button>
      </span>
    );
  if (kind === 'long') return <textarea placeholder={hint} value={value} rows={2} style={{ width: '100%' }} onChange={(e) => set(e.target.value)} />;
  if (kind?.includes('|'))
    return (
      <select value={value} onChange={(e) => set(e.target.value)}>
        {kind.split('|').map((o) => (
          <option key={o} value={o.split(':')[0]}>{o.split(':')[1] ?? o}</option>
        ))}
      </select>
    );
  return <input style={{ borderColor: value === '' && kind && kind !== 'num' ? 'orange' : undefined }} placeholder={hint} title={hint} list={kind && !['num', 'long'].includes(kind) ? `dl-${kind}` : undefined} type={kind === 'num' ? 'number' : 'text'} value={value} onChange={(e) => set(e.target.value)} />;
};

const ICONS: Record<string, string> = { say: '💬', choice: '🔀', emote: '💭', if: '❓', once: '1️⃣', call: '↪️', wait: '⏳', script: '🧩', move: '🚶', walk: '👣', waitmove: '⏱', warp: '🌀', camera: '🎥', sprite: '🎭', remove: '🗑', fade: '🌑', shake: '📳', flash: '⚡', picture: '🖼', unpicture: '🚫', sound: '🔊', music: '🎵', quest: '📜', objective: '✅', relate: '❤️', faction: '🏴', flag: '🚩', value: '🔢', item: '🎁', pokemon: '🐾', shop: '🛒', wild: '🌿', trainer: '⚔️', takeitem: '📤', money: '💰', heal: '🩹', stages: '🪜', stagecontrol: '🎚', stop: '⛔' };
const COLORS: Record<string, string> = { Talk: '#4a90d9', Logic: '#8e6bd9', Movement: '#4caf7d', 'Screen & sound': '#e0913a', 'Story & rewards': '#d9b84a' };
const groupOf = (t: string) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(t)) ?? 'Logic';
type F = [string, string, string?];
const IF_NAME: Record<string, F> = { flag: ['name', 'flag name', 'names'], flag_off: ['name', 'flag name', 'names'], value: ['name', 'value name', 'names'], relation: ['name', '"doran trust"'], faction: ['name', 'faction name'], quest_done: ['name', 'quest', 'quests'], quest_active: ['name', 'quest', 'quests'], quest_failed: ['name', 'quest', 'quests'], has_item: ['name', 'item', 'items'], has_pokemon: ['name', 'Pokémon', 'pokemon'], time: ['name', '08:00-18:00'], script: ['name', 'Ruby condition'] };
const fieldsFor = (s: Step): F[] => {
  if (s.t !== 'if') return STEPS[s.t][1];
  const hint = s.kind === 'chance' ? 'percent chance' : s.kind === 'has_item' ? 'how many' : 'amount';
  return [
    ['invert', '', 'not'],
    STEPS.if[1][0],
    ...(IF_NAME[s.kind] ? [IF_NAME[s.kind]] : []),
    ...(['value', 'relation', 'faction'].includes(s.kind) ? ([['cmp', '', '1:at least|2:at most|0:exactly|5:not equal to']] as F[]) : []),
    ...(['value', 'relation', 'faction', 'has_item', 'money', 'chance'].includes(s.kind) ? ([['n', hint, 'num']] as F[]) : []),
  ];
};
const small = { fontSize: 12, padding: '0 6px' };

// Must stay outside the page component so inputs keep focus while typing
const StepList = ({ steps, onChange, hint = 'Nothing here yet' }: { steps: Step[]; onChange: (s: Step[]) => void; hint?: string }) => {
  const [palette, setPalette] = useState(false);
  const set = (i: number, patch: object) => onChange(steps.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => {
    const next = [...steps];
    if (next[i + d]) [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const add = (t: string) => {
    const added = t === 'paste' ? clipboard && structuredClone(clipboard) : create(t);
    if (added) onChange([...steps, added]);
    setPalette(false);
  };
  return (
    <div style={{ borderLeft: '2px dashed #555', paddingLeft: 10, marginLeft: 4 }}>
      {!steps.length && <div style={{ opacity: 0.5, fontStyle: 'italic', padding: 4 }}>{hint}</div>}
      {steps.map((step, i) => {
        const fields = fieldsFor(step);
        return (
          <div
            key={i}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.stopPropagation();
              if (dragged?.list !== steps) return;
              const next = [...steps];
              next.splice(i, 0, ...next.splice(dragged.index, 1));
              dragged = null;
              onChange(next);
            }}
            style={{ background: '#2a2a35', borderLeft: `4px solid ${COLORS[groupOf(step.t)]}`, borderRadius: 8, padding: '6px 8px', margin: '6px 0' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span draggable title="Drag to reorder" style={{ cursor: 'grab' }} onDragStart={(e) => (e.stopPropagation(), (dragged = { list: steps, index: i }))}>⠿</span>
              <span>{ICONS[step.t]}</span>
              <b>{STEPS[step.t][0]}</b>
              {fields.filter((f) => f[2] !== 'long').map((f) => <Field key={f[0]} field={f} value={step[f[0]] ?? ''} set={(v) => set(i, { [f[0]]: v })} />)}
              <span style={{ marginLeft: 'auto', opacity: 0.8 }}>
                <button style={small} title="Move up" onClick={() => move(i, -1)}>↑</button>
                <button style={small} title="Move down" onClick={() => move(i, 1)}>↓</button>
                <button style={small} title="Fold / unfold" onClick={() => set(i, { closed: !step.closed })}>{step.closed ? '▸' : '▾'}</button>
                <button style={small} title="Copy (then paste elsewhere)" onClick={() => (clipboard = step)}>Copy</button>
                <button style={small} title="Duplicate" onClick={() => onChange([...steps.slice(0, i + 1), structuredClone(step), ...steps.slice(i + 1)])}>⧉</button>
                <button style={small} title="Delete" onClick={() => onChange(steps.filter((_, j) => j !== i))}>✕</button>
              </span>
            </div>
            {step.closed && <i style={{ opacity: 0.6 }}>{fields.map((f) => step[f[0]]).filter(Boolean).join(' · ')}</i>}
            {!step.closed && (
              <>
                {fields.filter((f) => f[2] === 'long').map((f) => <Field key={f[0]} field={f} value={step[f[0]] ?? ''} set={(v) => set(i, { [f[0]]: v })} />)}
                {step.options?.map((o: { label: string; steps: Step[] }, k: number) => {
                  const option = (patch: object) => set(i, { options: step.options.map((x: object, j: number) => (j === k ? { ...x, ...patch } : x)) });
                  return (
                    <div key={k} style={{ marginTop: 6 }}>
                      ▶ If the player picks <input value={o.label} onChange={(e) => option({ label: e.target.value })} />
                      {step.options.length > 2 && <button style={small} onClick={() => set(i, { options: step.options.filter((_: unknown, j: number) => j !== k) })}>✕</button>}
                      <StepList steps={o.steps} onChange={(x) => option({ steps: x })} hint="…then (add what happens)" />
                    </div>
                  );
                })}
                {step.t === 'choice' && step.options.length < 4 && <button style={small} onClick={() => set(i, { options: [...step.options, { label: 'Maybe', steps: [] }] })}>＋ another option</button>}
                {step.t === 'stages' && (
                  <>
                    {step.stages.map((st: { steps: Step[] }, k: number) => (
                      <div key={k} style={{ marginTop: 6 }}>
                        <b>Stage {k + 1}</b> <i style={{ opacity: 0.7 }}>{k === step.stages.length - 1 ? '(repeats from then on)' : '(plays once, then moves on)'}</i>
                        {step.stages.length > 2 && <button style={small} onClick={() => set(i, { stages: step.stages.filter((_: unknown, j: number) => j !== k) })}>✕</button>}
                        <StepList steps={st.steps} onChange={(x) => set(i, { stages: step.stages.map((y: object, j: number) => (j === k ? { steps: x } : y)) })} hint="What happens at this stage…" />
                      </div>
                    ))}
                    <button style={small} onClick={() => set(i, { stages: [...step.stages, { steps: [] }] })}>＋ Add a stage</button>
                  </>
                )}
                {step.t === 'once' && <StepList steps={step.steps} onChange={(x) => set(i, { steps: x })} hint="Runs only the first time (add steps)" />}
                {step.t === 'if' && (
                  <>
                    <div style={{ marginTop: 6 }}>✔ Then</div>
                    <StepList steps={step.then} onChange={(x) => set(i, { then: x })} hint="…then (add what happens)" />
                    {step.else.length || step.elseOpen ? (
                      <>
                        <div style={{ marginTop: 6 }}>✘ Otherwise</div>
                        <StepList steps={step.else} onChange={(x) => set(i, { else: x })} hint="…otherwise (add what happens)" />
                      </>
                    ) : (
                      <button style={small} onClick={() => set(i, { elseOpen: true })}>＋ Otherwise…</button>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        );
      })}
      <button onClick={() => setPalette(!palette)}>＋ Add step</button>
      {palette && (
        <div style={{ background: '#1d1d26', padding: 8, borderRadius: 8, margin: '6px 0' }}>
          {Object.entries(GROUPS).map(([g, types]) => (
            <div key={g} style={{ marginBottom: 4 }}>
              <div style={{ color: COLORS[g], fontSize: 12 }}>{g}</div>
              {types.map((t) => <button key={t} onClick={() => add(t)}>{ICONS[t]} {STEPS[t][0]}</button>)}
            </div>
          ))}
          {clipboard && <button onClick={() => add('paste')}>📋 Paste copied step</button>}
        </div>
      )}
    </div>
  );
};

export const StoryEventsPage = () => {
  const [state] = useGlobalState();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [history, setHistory] = useState<Doc[]>([]);
  const [current, setCurrent] = useState('');
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [wizard, setWizard] = useState(false);
  const [tab, setTab] = useState('events');
  const [preview, setPreview] = useState(0);
  const path = state.projectPath ?? '';

  useEffect(() => {
    window.api.storyEvents(
      { path },
      ({ content, scriptPath }) => {
        setDoc(content ? JSON.parse(content) : { version: 1, values: {}, events: {} });
        setStatus(`Game script installed: ${scriptPath}`);
      },
      ({ errorMessage }) => setStatus(errorMessage)
    );
  }, [path]);
  if (!doc) return <div style={{ color: '#eee' }}>{status || 'Loading…'}</div>;

  const change = (events: Doc['events']) => {
    setHistory([...history.slice(-200), doc]);
    setDoc({ ...doc, events });
    setStatus('Not saved');
  };
  const save = () => {
    // give every flag/value name a permanent game switch/variable number
    const values = { ...doc.values };
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      names(node).forEach((n) => (values[n] ??= 901 + Object.keys(values).length));
      Object.values(node).forEach(visit);
    };
    visit(doc.events);
    const npcs = structuredClone(doc.npcs ?? {});
    Object.values(npcs).forEach((list) => {
      let top = Math.max(5000, ...list.map((n) => n.id));
      list.forEach((n) => (n.id ||= ++top));
    });
    Object.values(npcs).flat().forEach((n) => n.schedule?.forEach((r) => r.flag && (values[r.flag] ??= 901 + Object.keys(values).length)));
    const next = { ...doc, values, npcs };
    window.api.storyEvents(
      { path, content: JSON.stringify(next, null, 1) },
      () => (setDoc(next), setStatus('Saved')),
      ({ errorMessage }) => setStatus(errorMessage)
    );
  };
  const add = (build: (id: string) => Step[]) => {
    const id = name.trim().replace(/\W+/g, '_');
    if (!id || doc.events[id]) return setStatus('Type a new, unused name first');
    change({ ...doc.events, [id]: build(id) });
    setCurrent(id);
    setName('');
  };
  const remove = () => {
    if (!window.confirm(`Delete ${current}?`)) return;
    const { [current]: _, ...rest } = doc.events;
    change(rest);
    setCurrent('');
  };
  const rename = () => {
    const id = name.trim().replace(/\W+/g, '_');
    if (!id || doc.events[id]) return setStatus('Type a new, unused name first');
    const retarget = (key: string, v: any) => (v?.t === 'call' && v.id === current ? { ...v, id } : v);
    const entries = Object.entries(doc.events).map(([k, v]) => [k === current ? id : k, v]);
    change(JSON.parse(JSON.stringify(Object.fromEntries(entries)), retarget));
    setCurrent(id);
    setName('');
  };
  const data = state.projectData;
  npcChoices = Object.values(doc.npcs ?? {}).flat();
  mapChoices = Object.values(data.maps);
  const known = new Set<string>();
  const collect = (n: any) => {
    if (n && typeof n === 'object') {
      if (n.name && (['flag', 'value'].includes(n.t) || ['flag', 'value'].includes(n.kind))) known.add(n.name);
      Object.values(n).forEach(collect);
    }
  };
  collect(doc.events);
  const tabs = ['events', 'npcs'].map((t) => (
    <button key={t} disabled={tab === t} onClick={() => setTab(t)}>
      {t === 'events' ? 'Events' : 'NPC placement'}
    </button>
  ));
  const lists: Record<string, string[]> = {
    pokemon: Object.keys(data.pokemon),
    items: Object.keys(data.items),
    quests: Object.keys(data.quests),
    events: Object.keys(doc.events),
  };
  const steps = doc.events[current];
  if (wizard)
    return (
      <div style={{ flex: 1, overflow: 'auto', color: '#eee', padding: 16 }}>
        <Wizard existing={Object.keys(doc.events)} onCancel={() => setWizard(false)} onCreate={(id, built) => (change({ ...doc.events, [id]: built }), setCurrent(id), setWizard(false))} />
      </div>
    );
  if (tab === 'npcs')
    return (
      <div style={{ flex: 1, overflow: 'auto', color: '#eee', padding: 16 }}>
        {tabs} <button onClick={save}>Save</button> {status}
        <NpcPlacer
          doc={doc}
          maps={Object.values(data.maps)}
          path={path}
          eventNames={Object.keys(doc.events)}
          onChange={(npcs) => (setHistory([...history.slice(-200), doc]), setDoc({ ...doc, npcs }), setStatus('Not saved'))}
        />
        <datalist id="dl-names">
          {[...known].map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
        <datalist id="dl-quests">
          {lists.quests.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
        <datalist id="dl-events">
          {Object.keys(doc.events).map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </div>
    );
  const issues = check(doc, lists);

  return (
    <div style={{ display: 'flex', flex: 1, color: '#eee', gap: 16, padding: 16, overflow: 'hidden' }} onKeyDown={(e) => e.ctrlKey && e.key === 's' && save()}>
      <div style={{ width: 220, overflow: 'auto' }}>
        <button onClick={() => setWizard(true)}>＋ New event</button>
        <input placeholder="new name (for Rename / Duplicate)" value={name} onChange={(e) => setName(e.target.value)} />
        {steps && (
          <>
            <button onClick={() => add(() => structuredClone(steps))}>Duplicate as</button>
            <button onClick={rename}>Rename to</button>
            <button onClick={remove}>Delete</button>
          </>
        )}
        <input placeholder="search events" value={search} onChange={(e) => setSearch(e.target.value)} />
        {Object.keys(doc.events)
          .filter((id) => id.includes(search))
          .map((id) => (
          <div key={id} style={{ cursor: 'pointer', padding: 4, background: id === current ? '#5b4bb5' : 'none' }} onClick={() => setCurrent(id)}>
            {id}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, overflow: 'auto' }}>
        {tabs} <button onClick={save}>Save (Ctrl+S)</button>
        <button
          disabled={!history.length}
          onClick={() => {
            setDoc(history[history.length - 1]);
            setHistory(history.slice(0, -1));
          }}
        >
          Undo
        </button>{' '}
        {status}
        <details>
          <summary>{issues.length ? `⚠ ${issues.length} problems to fix` : '✓ No problems found'}</summary>
          {issues.map((i, n) => (
            <div key={n} style={{ cursor: 'pointer' }} onClick={() => setCurrent(i.event)}>
              {i.event}: {i.text}
            </div>
          ))}
        </details>
        {steps && (
          <>
            <p>
              Run it by choosing <b>{current}</b> for an NPC in the NPC placement tab.
            </p>
            <button onClick={() => setPreview(preview + 1)}>▶ Preview this event</button>
            {preview > 0 && <Preview key={preview} steps={steps} events={doc.events} />}
            <StepList steps={steps} onChange={(s) => change({ ...doc.events, [current]: s })} />
          </>
        )}
      </div>
      {Object.entries(lists).map(([key, options]) => (
        <datalist key={key} id={`dl-${key}`}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      ))}
      <datalist id="dl-names">
        {[...known].map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <datalist id="dl-trainers">
        {Object.values(data.trainers).map((t) => (
          <option key={t.id} value={t.id}>
            {t.dbSymbol}
          </option>
        ))}
      </datalist>
    </div>
  );
};
