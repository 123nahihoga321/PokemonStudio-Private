import React, { useEffect, useRef, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import styled from 'styled-components';
import { useNavigate } from 'react-router-dom';
import { getEntityNameText, getText } from '@utils/ReadingProjectText';
import { QUEST_CUSTOM_OBJECTIVE_TEXT_ID, type StudioQuestObjective } from '@modelEntities/quest';
import { useGlobalState } from '@src/GlobalStateProvider';

type Step = { t: string; [key: string]: any };
type DebugDoc = { enabled: boolean; flags: Record<string, boolean>; values: Record<string, number>; money: number; items: { id: string; n: string }[] };
const EMPTY_DEBUG: DebugDoc = { enabled: false, flags: {}, values: {}, money: 0, items: [] };
type Rule = { time: string; flag: string; quest: string; x: string; y: string; dir: string };
type Npc = { id: number; name: string; x: number; y: number; graphic: string; dir: string; trigger: string; event: string; behaviour?: string; route?: string; speed?: string; schedule?: Rule[] };
type Doc = { version: 1; values: Record<string, number>; events: Record<string, Step[]>; npcs?: Record<string, Npc[]>; quests?: Record<string, Record<string, Step[]>> };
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
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, margin: '8px 0', borderTop: '1px solid var(--line)', paddingTop: 4 }}>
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
  dialogue: ['Conversation', [['text', 'Marek: The tide is late again.\n\nYou should not be out here.\n\nDoran: He is with me.', 'dialogue']]],
  say: ['Say one line', [['speaker', 'Speaker'], ['text', 'What they say', 'long']]],
  choice: ['Player choice', [['speaker', 'Speaker (optional)'], ['prompt', 'Question or statement shown with the choices (optional)', 'long']]],
  stages: ['Talk in stages', []],
  stop: ['Stop here (end the event)', []],
  if: ['If', [['kind', '', 'flag:flag is on|flag_off:flag is off|chance:random chance|value:value|relation:relationship|faction:faction standing|quest:quest is…|objective:quest objective is done|beaten:trainer already beaten|has_item:player has item|money:player has money|has_pokemon:Pokémon in party|time:time of day|script:Ruby says yes']]],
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
  quest: ['Quest', [['action', '', 'start:start it|objective:complete an objective|reveal:reveal a hidden objective|finish:finish it now|fail:fail it|reward:give its rewards'], ['id', 'quest', 'quests'], ['n', 'objective', 'objectives']]],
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
  objective: ['Quest objective (old style)', [['id', 'quest', 'quests'], ['n', 'objective number', 'num']]],
  sprite: ['Change NPC look', [['who', '', 'who'], ['name', 'sprite in graphics/characters']]],
  takeitem: ['Take item', [['id', 'item', 'items'], ['n', 'count', 'num']]],
  money: ['Give / take money', [['n', 'amount (negative takes)', 'num']]],
  heal: ['Heal the party', []],
  call: ['Run another event', [['id', 'event', 'events']]],
  script: ['Ruby script (advanced)', [['text', 'code', 'long']]],
};
const info = (t: string): [string, F[]] => STEPS[t] ?? ['Unknown step', []];
const GROUPS: Record<string, string[]> = {
  Talk: ['dialogue', 'say', 'choice', 'emote'],
  Logic: ['if', 'once', 'stages', 'stop', 'call', 'wait', 'script'],
  Movement: ['move', 'walk', 'waitmove', 'warp', 'camera', 'sprite', 'remove'],
  'Screen & sound': ['fade', 'shake', 'flash', 'picture', 'unpicture', 'sound', 'music'],
  'Story & rewards': ['quest', 'relate', 'faction', 'flag', 'value', 'item', 'takeitem', 'money', 'heal', 'pokemon', 'shop', 'wild', 'trainer'],
};
let npcChoices: { id: number; name: string }[] = [];
// Quests as Studio defines them, refreshed on every render of the page
type ObjectiveInfo = { label: string; auto: boolean; hidden: boolean; custom?: number };
type QuestInfo = { name: string; primary: boolean; requires: string[]; earnings: number; objectives: ObjectiveInfo[] };
let questInfo: Record<string, QuestInfo> = {};
let onExtract: ((step: Step) => void) | null = null;
let onOpen: ((id: string) => void) | null = null;
const QUEST_STATES = 'available:can be started now|not_started:not started yet|active:in progress|finished:finished|unrewarded:finished, reward not given yet|rewarded:finished and rewarded|failed:failed';
const STATE_LABEL: Record<string, string> = Object.fromEntries(QUEST_STATES.split('|').map((o) => o.split(':') as [string, string]));
// Objective types PSDK advances by itself (bag, battles, Pokédex, eggs); the others need an event
const AUTO_OBJECTIVES = ['objective_obtain_item', 'objective_see_pokemon', 'objective_beat_pokemon', 'objective_catch_pokemon', 'objective_obtain_egg'];
const describeObjective = (o: StudioQuestObjective, text: (textId: number) => string, item: (s: string) => string, mon: (s: string) => string): ObjectiveInfo => {
  const a = o.objectiveMethodArgs as any[];
  const times = (n: unknown) => (Number(n) > 1 ? ` ×${n}` : '');
  const catchWhat = Array.isArray(a[0]) ? a[0].map((c: { type: string; value: unknown }) => (c.type === 'pokemon' ? mon(String(c.value)) : `${c.type} ${c.value}`)).join(', ') : '';
  const labels: Record<string, string> = {
    objective_speak_to: `Talk to ${a[1] ?? '?'}`,
    objective_beat_npc: `Beat ${a[1] ?? '?'}${times(a[2])}`,
    objective_obtain_item: `Obtain ${item(String(a[0]))}${times(a[1])}`,
    objective_see_pokemon: `See ${mon(String(a[0]))}`,
    objective_beat_pokemon: `Defeat ${mon(String(a[0]))}${times(a[1])}`,
    objective_catch_pokemon: `Catch ${catchWhat || 'a Pokémon'}${times(a[1])}`,
    objective_obtain_egg: `Obtain an egg${times(a[0])}`,
    objective_hatch_egg: `Hatch an egg${times(a[1])}`,
    objective_custom: text(Number(a[1])) || `Custom objective ${Number(a[0]) + 1}`,
  };
  // milestone 4: story objectives have a key and mostly track themselves
  const tracked = !!o.verdia?.track && !['manual', 'count'].includes(o.verdia.track.kind);
  return { label: labels[o.objectiveMethodName] ?? o.verdia?.key ?? o.objectiveMethodName, auto: tracked || AUTO_OBJECTIVES.includes(o.objectiveMethodName), hidden: o.hiddenByDefault, custom: o.objectiveMethodName === 'objective_custom' ? Number(a[0]) : undefined };
};
// A Conversation's text: blank line = next message box, "Name:" switches speaker, "Narrator:" shows no name
const boxes = (text: string) => {
  let who = '';
  return String(text ?? '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      const m = b.match(/^([^\n:]{1,30}):\s*/);
      if (m) {
        who = /^narrator$/i.test(m[1].trim()) ? '' : m[1].trim();
        b = b.slice(m[0].length);
      }
      return { who, text: b };
    });
};
const replaceNode = (node: any, target: unknown, by: unknown): any =>
  node === target ? by : Array.isArray(node) ? node.map((n) => replaceNode(n, target, by)) : node && typeof node === 'object' ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, replaceNode(v, target, by)])) : node;
const foldAll = (node: any, closed: boolean): any =>
  Array.isArray(node) ? node.map((n) => foldAll(n, closed)) : node && typeof node === 'object' ? { ...Object.fromEntries(Object.entries(node).map(([k, v]) => [k, foldAll(v, closed)])), ...(STEPS[node.t] ? { closed } : {}) } : node;
const inner = (s: Step): number =>
  [...(s.then ?? []), ...(s.else ?? []), ...(s.steps ?? []), ...(s.options ?? []).flatMap((o: { steps: Step[] }) => o.steps), ...(s.stages ?? []).flatMap((st: { steps: Step[] }) => st.steps)].reduce((n: number, x: Step) => n + 1 + inner(x), 0);
// Which events start, advance, check or reward each quest: key "quest|action" or "quest|objective|index"
const questUsage = (doc: Doc) => {
  const use: Record<string, Set<string>> = {};
  const note = (key: string, ev: string) => (use[key] ??= new Set<string>()).add(ev);
  const walk = (node: any, ev: string) => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, ev));
    if (!node || typeof node !== 'object') return;
    if (node.t === 'quest' && node.id) {
      note(`${node.id}|${node.action}`, ev);
      if (['objective', 'reveal'].includes(node.action) && node.n !== '') note(`${node.id}|${node.action}|${node.n}`, ev);
    }
    if (node.t === 'objective' && node.id) {
      const index = questInfo[node.id]?.objectives.findIndex((o) => o.custom === Number(node.n)) ?? -1;
      if (index >= 0) note(`${node.id}|objective|${index}`, ev);
    }
    if (node.kind && node.name && ['quest', 'objective', 'quest_done', 'quest_active', 'quest_failed'].includes(node.kind)) note(`${node.name}|check`, ev);
    Object.values(node).forEach((v) => walk(v, ev));
  };
  Object.entries(doc.events).forEach(([id, steps]) => walk(steps, id));
  return use;
};
const describeCond = (s: Step) => {
  const kinds: Record<string, string> = Object.fromEntries(String(STEPS.if[1][0][2]).split('|').map((o) => o.split(':') as [string, string]));
  const quest = questInfo[s.name]?.name ?? s.name;
  if (s.kind === 'quest') return `quest “${quest}” is ${STATE_LABEL[s.state] ?? s.state}`;
  if (s.kind === 'objective') return `“${questInfo[s.name]?.objectives[Number(s.n)]?.label ?? `objective ${Number(s.n) + 1}`}” is done (${quest})`;
  return `${kinds[s.kind] ?? s.kind} ${s.name ?? ''} ${s.n ?? ''}`.trim();
};
let mapChoices: { id: number; dbSymbol: string }[] = [];
const slug = (t: string) => t.trim().toLowerCase().replace(/\W+/g, '_');
const names = (n: any): string[] => {
  if (n.t === 'relate') return [`rel_${slug(n.who)}_${n.attr}`];
  if (n.t === 'faction') return [`fac_${slug(n.who)}`];
  if (n.t === 'once') return [`once_${n.uid}`];
  if (n.t === 'if' && n.kind === 'relation') return [`rel_${slug(n.name)}`];
  if (n.t === 'if' && n.kind === 'faction') return [`fac_${slug(n.name)}`];
  return n.name && (['flag', 'value'].includes(n.t) || ['flag', 'value', 'flag_off'].includes(n.kind)) ? [n.name] : [];
};
// Older saves may hold steps that no longer exist (e.g. "stage control") or stages without a condition
const LEGACY_QUEST: Record<string, string> = { quest_done: 'finished', quest_active: 'active', quest_failed: 'failed' };
const fixCond = (c: any) => (c && LEGACY_QUEST[c.kind] ? { ...c, kind: 'quest', state: LEGACY_QUEST[c.kind] } : c);
const migrate = (doc: Doc): { doc: Doc; notes: string[] } => {
  const notes: string[] = [];
  const fix = (list: Step[] | undefined, where: string): Step[] =>
    (list ?? [])
      .filter((s) => STEPS[s.t] || (notes.push(`${where}: removed old step "${s.t}"`), false))
      .map((s) => ({
        ...s,
        ...(s.options ? { options: s.options.map((o: { steps: Step[] }) => ({ ...o, steps: fix(o.steps, where) })) } : {}),
        ...(s.t === 'if' ? { ...fixCond(s), then: fix(s.then, where), else: fix(s.else, where) } : {}),
        ...(s.t === 'once' ? { steps: fix(s.steps, where) } : {}),
        ...(s.t === 'stages'
          ? {
              stages: (s.stages ?? []).map((st: { cond?: Step; steps: Step[] }, k: number, all: unknown[]) => {
                if (!st.cond) notes.push(`${where}: stage ${k + 1} needs a condition`);
                return { ...st, cond: fixCond(st.cond) ?? (k === all.length - 1 ? { kind: 'always' } : { t: 'if', kind: 'flag', name: '' }), steps: fix(st.steps, where) };
              }),
            }
          : {}),
      }));
  const events = Object.fromEntries(Object.entries(doc.events ?? {}).map(([id, steps]) => [id, fix(steps, id)]));
  const quests = Object.fromEntries(Object.entries(doc.quests ?? {}).map(([q, phases]) => [q, Object.fromEntries(Object.entries(phases).map(([phase, list]) => [phase, fix(list, `quest ${q}`)]))]));
  return { doc: { ...doc, events, quests, values: doc.values ?? {} }, notes };
};
const create = (t: string): Step => {
  const step: Step = { t };
  STEPS[t][1].forEach(([k, , kind]) => (step[k] = kind?.includes('|') ? kind.split('|')[0].split(':')[0] : ''));
  if (t === 'stages') Object.assign(step, { stages: [{ cond: { t: 'if', kind: 'flag', name: '' }, steps: [] }, { cond: { kind: 'always' }, steps: [] }] });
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
  'Talk to someone': { icon: '💬', about: 'A conversation of any length, in one card.', ask: [['text', 'What is said? Blank line = next box, "Name:" sets the speaker.', 'dialogue']], build: (a) => [make('dialogue', { text: a.text })] },
  Sign: { icon: '🪧', about: 'Text the player reads.', ask: [['text', 'What does it say?', 'long']], build: (a) => [say(a.text)] },
  'Quest giver': {
    icon: '📜',
    about: 'Offers a quest, reminds you, then thanks and rewards you.',
    ask: [['quest', 'Which quest?', 'quests'], ['offer', 'How do they offer it?', 'long'], ['reminder', 'What do they say while you work on it?', 'dialogue'], ['thanks', 'What do they say when you come back done?', 'dialogue']],
    build: (a) => [
      make('stages', {
        stages: [
          { cond: { t: 'if', kind: 'quest', name: a.quest, state: 'rewarded' }, steps: [say('Thanks again for your help.')] },
          { cond: { t: 'if', kind: 'quest', name: a.quest, state: 'finished' }, steps: [make('dialogue', { text: a.thanks }), make('quest', { action: 'reward', id: a.quest })] },
          { cond: { t: 'if', kind: 'quest', name: a.quest, state: 'active' }, steps: [make('dialogue', { text: a.reminder })] },
          { cond: { t: 'if', kind: 'quest', name: a.quest, state: 'available' }, steps: [make('choice', { prompt: a.offer, options: [{ label: 'Accept', steps: [make('quest', { action: 'start', id: a.quest }), say('Thank you!')] }, { label: 'Not now', steps: [say('Come back when you are ready.')] }] })] },
          { cond: { kind: 'always' }, steps: [say('I might need help some other time.')] },
        ],
      }),
    ],
  },
  'Quest objective by talking': {
    icon: '✅',
    about: 'Talking to this NPC completes one objective of a quest.',
    ask: [['quest', 'Which quest?', 'quests'], ['objective', 'Which objective does it complete?', 'objectives'], ['text', 'What is said when it completes?', 'dialogue'], ['done', 'What do they say afterwards?', 'long'], ['idle', 'What do they say when the quest is not in progress?', 'long']],
    build: (a) => [
      make('stages', {
        stages: [
          { cond: { t: 'if', kind: 'objective', name: a.quest, n: a.objective || '0' }, steps: [say(a.done)] },
          { cond: { t: 'if', kind: 'quest', name: a.quest, state: 'active' }, steps: [make('dialogue', { text: a.text }), make('quest', { action: 'objective', id: a.quest, n: a.objective || '0' })] },
          { cond: { kind: 'always' }, steps: [say(a.idle)] },
        ],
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
  'Conversation by story progress': {
    icon: '🪜', about: 'A different talk once something has happened.',
    ask: [['flag', 'Flag that marks the story moving on (e.g. met_marek)'], ['first', 'What they say before that', 'long'], ['later', 'What they say once that flag is on', 'long']],
    build: (a) => [make('stages', { stages: [{ cond: { t: 'if', kind: 'flag', name: a.flag }, steps: [say(a.later)] }, { cond: { kind: 'always' }, steps: [say(a.first), make('flag', { name: a.flag })] }] })],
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
            <button key={key} onClick={() => start(key)} style={{ textAlign: 'left', padding: 10, background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--line)', borderRadius: 8 }}>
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
          <Field field={[f[0], f[1], f[2]]} value={a[f[0]] ?? ''} set={(v) => setA({ ...a, [f[0]]: v })} ctx={{ t: 'if', name: a.quest }} />
        </div>
      ))}
      {existing.includes(id) && <div style={{ color: 'orange' }}>An event with that name already exists.</div>}
      <button disabled={!id || existing.includes(id)} onClick={() => onCreate(id, recipe.build(a, id))}>Create event</button> <button onClick={() => setPick('')}>Back</button>
    </div>
  );
};

const check = (doc: Doc, lists: Record<string, string[]>) => {
  const issues: { event: string; text: string }[] = [];
  const everything: [string, Step[]][] = [
    ...Object.entries(doc.events),
    ...Object.entries(doc.quests ?? {}).flatMap(([q, phases]) => Object.entries(phases).map(([phase, list]) => [`quest ${q} (${phase})`, list] as [string, Step[]])),
  ];
  everything.forEach(([event, steps]) => {
    const bad = (text: string) => issues.push({ event, text });
    const walk = (list: Step[]) =>
      list.forEach((s) => {
        const label = info(s.t)[0];
        fieldsFor(s).forEach(([k, , kind]) => {
          if (!kind || ['num', 'long', 'not', 'dialogue', 'who', 'maps', 'route'].includes(kind) || kind.includes('|')) return;
          if (s[k] === '') bad(`${label}: ${k} is empty`);
          else if (lists[kind] && !lists[kind].includes(String(s[k]))) bad(`${label}: "${s[k]}" is not a known ${kind}`);
        });
        if (s.t === 'say' && !s.text) bad('Say: no text');
        if (s.t === 'dialogue' && !boxes(s.text).length) bad('Conversation: no text');
        const quest = s.t === 'quest' ? s.id : s.name;
        if (((s.t === 'quest' && ['objective', 'reveal'].includes(s.action)) || (s.t === 'if' && s.kind === 'objective')) && questInfo[quest] && s.n !== '' && !questInfo[quest].objectives[Number(s.n)])
          bad(`${label}: that objective no longer exists in “${questInfo[quest].name}”`);
        if (s.t === 'call' && s.id === event) bad('Run another event: calls itself');
        if (s.t === 'if' && ['time', 'relation', 'faction', 'script'].includes(s.kind) && !s.name) bad('If: name is empty');
        if (['flag', 'value'].includes(s.t) && !s.name) bad(`${label}: name is empty`);
        s.options?.forEach((o: { steps: Step[] }) => walk(o.steps));
        walk(s.then ?? []);
        walk(s.steps ?? []);
        s.stages?.forEach((st: { cond?: Step; steps: Step[] }, k: number) => {
          if (st.cond?.kind === 'always' && k < s.stages.length - 1) bad(`Stage ${k + 1} is "otherwise", so the stages below it never play`);
          if (['flag', 'flag_off', 'value'].includes(st.cond?.kind) && !st.cond?.name) bad(`Stage ${k + 1}: name is empty`);
          walk(st.steps);
        });
        walk(s.else ?? []);
      });
    if (!steps.length && doc.events[event]) bad('is empty');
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
      else if (s.t === 'dialogue') boxes(s.text).forEach((b) => line(`${b.who || '…'}: ${b.text}`));
      else if (s.t === 'choice') {
        if (s.prompt) line(`${s.speaker || '…'}: ${s.prompt}`);
        const i = await choose('Player chooses', s.options.map((o: { label: string }) => o.label));
        line(`▶ ${s.options[i].label}`);
        await run(s.options[i].steps, depth);
      } else if (s.t === 'if') await run((await choose(`If ${s.invert === 'yes' ? 'NOT ' : ''}${describeCond(s)}?`, ['Yes', 'No'])) === 0 ? s.then : s.else, depth);
      else if (s.t === 'once') await run(s.steps, depth);
      else if (s.t === 'stages') await run(s.stages[await choose('Which stage plays?', s.stages.map((st: { cond?: Step }, k: number) => `Stage ${k + 1}: ${st.cond?.kind === 'always' ? 'otherwise' : `${st.cond?.invert === 'yes' ? 'NOT ' : ''}${describeCond(st.cond ?? { t: 'if' })}`}`))].steps, depth);
      else if (s.t === 'call' && depth < 5) await run(events[s.id] ?? [], depth + 1);
      else if (s.t === 'quest') line(`· Quest “${questInfo[s.id]?.name ?? s.id}”: ${STEPS.quest[1][0][2]?.split('|').find((o) => o.startsWith(`${s.action}:`))?.split(':')[1] ?? s.action}${['objective', 'reveal'].includes(s.action) ? ` (${questInfo[s.id]?.objectives[Number(s.n)]?.label ?? '?'})` : ''}`);
      else line(`· ${info(s.t)[0]}: ${info(s.t)[1].map((f) => s[f[0]]).filter(Boolean).join(', ')}`);
    }
  };
  useEffect(() => void run(steps).then(() => line('— end —')), []);
  return (
    <div style={{ background: 'var(--panel)', padding: 10, borderRadius: 8, margin: '8px 0' }}>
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

const ATTRS = ['trust', 'friendship', 'respect', 'loyalty', 'fear', 'affection', 'rivalry', 'suspicion', 'gratitude', 'hostility', 'obligation'];
const Chips = ({ events, open }: { events: Set<string>; open: (e: string) => void }) => (
  <>
    {[...events].map((e) => (
      <button key={e} style={{ margin: '0 4px 4px 0' }} onClick={() => open(e)}>{e}</button>
    ))}
  </>
);
const Section = ({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) => (
  <div style={{ background: 'var(--panel)', borderRadius: 10, padding: 14, marginBottom: 14 }}>
    <h3 style={{ margin: 0 }}>{title}</h3>
    <div style={{ color: 'var(--muted)', marginBottom: 8 }}>{hint}</div>
    {children}
  </div>
);

// Everything the story remembers, and which events and NPCs touch it
const WorldState = ({ doc, open, rename }: { doc: Doc; open: (event: string) => void; rename: (from: string, to: string) => void }) => {
  const usage = new Map<string, Set<string>>();
  const note = (name: string, label: string) => usage.set(name, (usage.get(name) ?? new Set<string>()).add(label));
  const walk = (node: any, label: string) => {
    if (!node || typeof node !== 'object') return;
    names(node).forEach((n) => note(n, label));
    Object.values(node).forEach((v) => walk(v, label));
  };
  Object.entries(doc.events).forEach(([id, steps]) => walk(steps, id));
  Object.entries(doc.quests ?? {}).forEach(([q, phases]) => walk(phases, `quest ${q}`));
  Object.values(doc.npcs ?? {}).flat().forEach((n) => n.schedule?.forEach((r) => r.flag && note(r.flag, `NPC ${n.name}`)));
  const all = [...usage.entries()].sort(([a], [b]) => a.localeCompare(b));
  const rel = all.filter(([n]) => n.startsWith('rel_'));
  const fac = all.filter(([n]) => n.startsWith('fac_'));
  const flags = all.filter(([n]) => !/^(rel_|fac_|once_)/.test(n));
  const parsed = rel.map(([n, e]) => {
    const attr = ATTRS.find((a) => n.endsWith(`_${a}`)) ?? '';
    return { who: n.slice(4, n.length - attr.length - 1), attr, events: e };
  });
  const people = [...new Set(parsed.map((r) => r.who))];
  const attrs = ATTRS.filter((a) => parsed.some((r) => r.attr === a));
  const openEvent = (e: string) => doc.events[e] && open(e);
  return (
    <div style={{ maxWidth: 900, marginTop: 12 }}>
      <Section title="Relationships" hint="Who your story tracks, and how. Click an event to open it.">
        {people.length ? (
          <table style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead>
              <tr><th style={{ textAlign: 'left' }}>Character</th>{attrs.map((a) => <th key={a} style={{ textAlign: 'left' }}>{a}</th>)}</tr>
            </thead>
            <tbody>
              {people.map((who) => (
                <tr key={who} style={{ borderTop: '1px solid var(--line)' }}>
                  <td style={{ padding: 6 }}><b>{who}</b></td>
                  {attrs.map((a) => <td key={a}><Chips open={openEvent} events={parsed.find((r) => r.who === who && r.attr === a)?.events ?? new Set()} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        ) : <i>No relationship steps yet. Add “Relationship change” to an event.</i>}
      </Section>
      <Section title="Factions" hint="Standing with each faction.">
        {fac.length ? fac.map(([n, e]) => <div key={n} style={{ padding: 4 }}><b>{n.slice(4)}</b> <Chips open={openEvent} events={e} /></div>) : <i>No faction steps yet.</i>}
      </Section>
      <Section title="Flags and values" hint="Rename safely: saved games keep working, and every event that uses the name is updated.">
        {flags.length ? flags.map(([n, e]) => (
          <div key={n} style={{ padding: 4, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input defaultValue={n} onBlur={(ev) => ev.target.value !== n && rename(n, ev.target.value)} />
            <span style={{ color: 'var(--muted)' }}>{doc.values[n] ? `#${doc.values[n]}` : 'not saved yet'}</span>
            <Chips open={openEvent} events={e} />
          </div>
        )) : <i>No flags or values yet.</i>}
      </Section>
    </div>
  );
};

// Developer-only: choose the story state the game starts in when launched in debug mode
const DebugPanel = ({ debug, setDebug, doc, save }: { debug: DebugDoc; setDebug: (d: DebugDoc) => void; doc: Doc; save: () => void }) => {
  const flags = new Set<string>();
  const values = new Set<string>();
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    names(node).filter((n) => !n.startsWith('once_')).forEach((n) => (['value', 'relate', 'faction'].includes(node.t) || ['value', 'relation', 'faction'].includes(node.kind) ? values : flags).add(n));
    Object.values(node).forEach(walk);
  };
  walk(doc.events);
  walk(doc.quests);
  const set = (patch: Partial<DebugDoc>) => setDebug({ ...debug, ...patch });
  const setItem = (i: number, patch: object) => set({ items: debug.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <div style={{ maxWidth: 760, marginTop: 12 }}>
      <Section title="Debug start state" hint="Applied once each time the game starts in debug mode (psdk debug). Never applied in a release build.">
        <label><input type="checkbox" checked={debug.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> Apply this state when the game starts in debug mode</label>
      </Section>
      <Section title="Flags" hint="Leave alone, force on, or force off.">
        {flags.size ? [...flags].map((n) => (
          <div key={n} style={{ padding: 3 }}>
            <select value={debug.flags[n] === undefined ? '' : debug.flags[n] ? 'on' : 'off'} onChange={(e) => {
              const next = { ...debug.flags };
              if (e.target.value === '') delete next[n]; else next[n] = e.target.value === 'on';
              set({ flags: next });
            }}>
              <option value="">leave</option><option value="on">on</option><option value="off">off</option>
            </select> {n}
          </div>
        )) : <i>No flags used by any event yet.</i>}
      </Section>
      <Section title="Values, relationships and factions" hint="Set a number to start with. Blank leaves it alone.">
        {values.size ? [...values].map((n) => (
          <div key={n} style={{ padding: 3 }}>
            <input type="number" style={{ width: 80 }} value={debug.values[n] ?? ''} onChange={(e) => {
              const next = { ...debug.values };
              if (e.target.value === '') delete next[n]; else next[n] = Number(e.target.value);
              set({ values: next });
            }} /> {n}
          </div>
        )) : <i>None used yet.</i>}
      </Section>
      <Section title="Money and items" hint="Added to the player's bag at start.">
        Money <input type="number" style={{ width: 100 }} value={debug.money} onChange={(e) => set({ money: Number(e.target.value) })} />
        {debug.items.map((it, i) => (
          <div key={i} style={{ padding: 3 }}>
            <input list="dl-items" placeholder="item" value={it.id} onChange={(e) => setItem(i, { id: e.target.value })} />
            <input type="number" style={{ width: 60 }} value={it.n} onChange={(e) => setItem(i, { n: e.target.value })} />
            <button onClick={() => set({ items: debug.items.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <div><button onClick={() => set({ items: [...debug.items, { id: '', n: '1' }] })}>＋ Add item</button></div>
      </Section>
      <button className="primary" onClick={save}>Save debug state</button>
    </div>
  );
};

const EFFECTS = ['flag', 'value', 'relate', 'faction', 'item', 'takeitem', 'money', 'heal'];
const PHASES: [string, string][] = [['start', 'When the quest starts'], ['finish', 'When the quest is finished'], ['fail', 'When the quest fails']];

// One place per quest: what Studio defines, which events drive it, what can never happen, and its world outcomes
const QuestHub = ({ doc, onChange, open, edit }: { doc: Doc; onChange: (q: NonNullable<Doc['quests']>) => void; open: (event: string) => void; edit: (quest: string) => void }) => {
  const quests = Object.keys(questInfo);
  const [picked, setPicked] = useState(quests[0] ?? '');
  const [filter, setFilter] = useState('');
  const use = questUsage(doc);
  const chips = (key: string, none: string) => (use[key]?.size ? <Chips events={use[key]} open={open} /> : <i style={{ color: 'var(--muted)' }}>{none}</i>);
  const warnings = (q: string) => {
    const quest = questInfo[q];
    const found: string[] = [];
    if (!quest) return found;
    if (!use[`${q}|start`]) found.push('No event starts this quest.');
    quest.objectives.forEach((o, i) => !o.auto && !use[`${q}|objective|${i}`] && found.push(`Nothing completes objective ${i + 1} (“${o.label}”), so the quest can never finish.`));
    if (quest.earnings && !use[`${q}|reward`]) found.push('It has rewards, but no event gives them. Add Quest → give its rewards.');
    quest.requires.filter((r) => !questInfo[r]).forEach((r) => found.push(`It requires “${r}”, which no longer exists.`));
    return found;
  };
  const quest = questInfo[picked];
  const current = doc.quests?.[picked] ?? {};
  const issues = warnings(picked);
  return (
    <div style={{ display: 'flex', gap: 16, marginTop: 12 }}>
      <div style={{ width: 260, maxHeight: '75vh', overflow: 'auto', background: 'var(--panel)', borderRadius: 10, padding: 10 }}>
        <input placeholder="search quests" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 6 }} />
        {quests.length ? (
          quests
            .filter((q) => `${q} ${questInfo[q].name}`.toLowerCase().includes(filter.toLowerCase()))
            .map((q) => {
              const count = warnings(q).length;
              return (
                <div key={q} onClick={() => setPicked(q)} style={{ cursor: 'pointer', padding: '6px 10px', borderRadius: 6, background: q === picked ? 'var(--primary-soft)' : 'none', color: q === picked ? 'var(--primary)' : 'inherit' }}>
                  {questInfo[q].primary ? '★ ' : ''}
                  {questInfo[q].name} {count > 0 && <span style={{ color: 'var(--warning)' }}>⚠{count}</span>}
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{q}</div>
                </div>
              );
            })
        ) : (
          <i>No quests in this project yet. Create them in Studio's quest editor.</i>
        )}
      </div>
      {quest && (
        <div style={{ flex: 1, maxWidth: 900 }}>
          <h3>
            {quest.name} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {quest.primary ? 'main quest' : 'side quest'}</span> <button onClick={() => edit(picked)}>Edit name, objectives and rewards ↗</button>
          </h3>
          <Section title={issues.length ? `⚠ ${issues.length} problem${issues.length > 1 ? 's' : ''}` : '✓ This quest can be started and finished'} hint="Based on your story events and the quest's objectives.">
            {issues.map((w) => (
              <div key={w} style={{ color: 'var(--warning)', padding: 2 }}>{w}</div>
            ))}
          </Section>
          <Section title="Flow" hint="Click an event to open it.">
            <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 6, alignItems: 'center' }}>
              <b>Requires</b>
              <span>{quest.requires.length ? quest.requires.map((r) => questInfo[r]?.name ?? r).join(', ') : <i style={{ color: 'var(--muted)' }}>nothing (set links in the Quest graph)</i>}</span>
              <b>Started by</b>
              <span>{chips(`${picked}|start`, 'no event yet')}</span>
              <b>Checked by</b>
              <span>{chips(`${picked}|check`, 'no event checks it')}</span>
              <b>Rewards given by</b>
              <span>{quest.earnings ? chips(`${picked}|reward`, 'no event yet') : <i style={{ color: 'var(--muted)' }}>it has no rewards</i>}</span>
              <b>Failed by</b>
              <span>{chips(`${picked}|fail`, 'nothing fails it')}</span>
            </div>
          </Section>
          <Section title="Objectives" hint="The quest finishes by itself once every objective is done.">
            {quest.objectives.length ? (
              <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                <tbody>
                  {quest.objectives.map((o, i) => (
                    <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
                      <td style={{ padding: 6, width: 24 }}>{i + 1}</td>
                      <td style={{ padding: 6 }}>
                        {o.label}
                        {o.hidden && <div style={{ fontSize: 11, color: 'var(--muted)' }}>hidden until revealed · revealed by {use[`${picked}|reveal|${i}`]?.size ? [...use[`${picked}|reveal|${i}`]].join(', ') : 'completing it'}</div>}
                      </td>
                      <td style={{ padding: 6 }}>
                        {use[`${picked}|objective|${i}`]?.size ? (
                          <>
                            completed by <Chips events={use[`${picked}|objective|${i}`]} open={open} />
                            {o.auto && <i style={{ color: 'var(--muted)' }}>also tracked by the game</i>}
                          </>
                        ) : o.auto ? (
                          <i style={{ color: 'var(--muted)' }}>the game tracks this by itself</i>
                        ) : (
                          <span style={{ color: 'var(--warning)' }}>⚠ nothing completes it yet</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <i>No objectives yet. Add them in the quest editor.</i>
            )}
          </Section>
          <Section title="World outcomes" hint="Applied automatically when the quest reaches that point. State changes only, no dialogue.">
            {PHASES.map(([phase, title]) => (
              <div key={phase} style={{ marginTop: 8 }}>
                <b>{title}</b>
                <StepList allowed={EFFECTS} steps={current[phase] ?? []} hint="Nothing yet. Add a relationship, faction, flag, item or money change." onChange={(steps) => onChange({ ...doc.quests, [picked]: { ...current, [phase]: steps } })} />
              </div>
            ))}
          </Section>
        </div>
      )}
    </div>
  );
};

const Field = ({ field, value, set, ctx }: { field: [string, string, string?]; value: any; set: (v: any) => void; ctx?: Step }) => {
  const [, hint, kind] = field;
  if (kind === 'quests' && Object.keys(questInfo).length)
    return (
      <select value={value} style={{ borderColor: value ? undefined : 'orange' }} onChange={(e) => set(e.target.value)}>
        <option value="">choose a quest</option>
        {value && !questInfo[value] && <option value={value}>{value} (missing)</option>}
        {Object.entries(questInfo).map(([sym, q]) => (
          <option key={sym} value={sym}>{q.name}</option>
        ))}
      </select>
    );
  if (kind === 'objectives') {
    const objectives = questInfo[ctx?.t === 'quest' ? ctx.id : ctx?.name]?.objectives ?? [];
    return (
      <select value={value} style={{ borderColor: value === '' ? 'orange' : undefined }} onChange={(e) => set(e.target.value)}>
        <option value="">{objectives.length ? 'choose an objective' : 'choose a quest first'}</option>
        {objectives.map((o, i) => (
          <option key={i} value={String(i)}>{i + 1}. {o.label}{o.hidden ? ' (hidden)' : ''}</option>
        ))}
      </select>
    );
  }
  if (kind === 'dialogue') {
    const count = boxes(value).length;
    return (
      <div style={{ width: '100%' }}>
        <textarea placeholder={hint} value={value} rows={Math.min(18, Math.max(4, String(value ?? '').split('\n').length + 1))} onChange={(e) => set(e.target.value)} />
        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
          {count} message box{count === 1 ? '' : 'es'} · blank line = next box · “Name:” switches speaker · “Narrator:” shows no name · {'{value_name}'} shows a number
        </div>
      </div>
    );
  }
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

const ICONS: Record<string, string> = { dialogue: '🗨', say: '💬', choice: '🔀', emote: '💭', if: '❓', once: '1️⃣', call: '↪️', wait: '⏳', script: '🧩', move: '🚶', walk: '👣', waitmove: '⏱', warp: '🌀', camera: '🎥', sprite: '🎭', remove: '🗑', fade: '🌑', shake: '📳', flash: '⚡', picture: '🖼', unpicture: '🚫', sound: '🔊', music: '🎵', quest: '📜', objective: '✅', relate: '❤️', faction: '🏴', flag: '🚩', value: '🔢', item: '🎁', pokemon: '🐾', shop: '🛒', wild: '🌿', trainer: '⚔️', takeitem: '📤', money: '💰', heal: '🩹', stages: '🪜', stagecontrol: '🎚', stop: '⛔' };
const COLORS: Record<string, string> = { Talk: 'var(--info)', Logic: 'var(--primary)', Movement: 'var(--success)', 'Screen & sound': 'var(--warning)', 'Story & rewards': '#d9b84a' };
const groupOf = (t: string) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(t)) ?? 'Logic';
type F = [string, string, string?];
const IF_NAME: Record<string, F> = { quest: ['name', 'quest', 'quests'], objective: ['name', 'quest', 'quests'], flag: ['name', 'flag name', 'names'], flag_off: ['name', 'flag name', 'names'], value: ['name', 'value name', 'names'], relation: ['name', '"doran trust"'], faction: ['name', 'faction name'], quest_done: ['name', 'quest', 'quests'], quest_active: ['name', 'quest', 'quests'], quest_failed: ['name', 'quest', 'quests'], has_item: ['name', 'item', 'items'], has_pokemon: ['name', 'Pokémon', 'pokemon'], time: ['name', '08:00-18:00'], script: ['name', 'Ruby condition'] };
const condFields = (s: Step, stage = false): F[] => {
  const hint = s.kind === 'chance' ? 'percent chance' : s.kind === 'has_item' ? 'how many' : 'amount';
  const kind: F = stage ? ['kind', '', `always:otherwise (nothing above matched)|${STEPS.if[1][0][2]}`] : STEPS.if[1][0];
  return [
    ...(s.kind === 'always' ? [] : ([['invert', '', 'not']] as F[])),
    kind,
    ...(IF_NAME[s.kind] ? [IF_NAME[s.kind]] : []),
    ...(s.kind === 'quest' ? ([['state', '', QUEST_STATES]] as F[]) : []),
    ...(s.kind === 'objective' ? ([['n', 'objective', 'objectives']] as F[]) : []),
    ...(['value', 'relation', 'faction'].includes(s.kind) ? ([['cmp', '', '1:at least|2:at most|0:exactly|5:not equal to']] as F[]) : []),
    ...(['value', 'relation', 'faction', 'has_item', 'money', 'chance'].includes(s.kind) ? ([['n', hint, 'num']] as F[]) : []),
  ];
};
const fieldsFor = (s: Step): F[] => {
  if (s.t === 'if') return condFields(s);
  if (s.t === 'quest') return info('quest')[1].filter((f) => f[0] !== 'n' || ['objective', 'reveal'].includes(s.action));
  return info(s.t)[1];
};
const isLong = (f: F) => f[2] === 'long' || f[2] === 'dialogue';
const small = { fontSize: 12, padding: '0 6px' };

// Must stay outside the page component so inputs keep focus while typing
const StepList = ({ steps, onChange, hint = 'Nothing here yet', allowed }: { steps: Step[]; onChange: (s: Step[]) => void; hint?: string; allowed?: string[] }) => {
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState('');
  const set = (i: number, patch: object) => onChange(steps.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => {
    const next = [...steps];
    if (next[i + d]) [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const add = (t: string) => {
    const added = t === 'paste' ? clipboard && structuredClone(clipboard) : create(t);
    if (added && (!allowed || allowed.includes(added.t))) onChange([...steps, added]);
    setPalette(false);
  };
  return (
    <div style={{ borderLeft: '2px dashed var(--line)', paddingLeft: 10, marginLeft: 4 }}>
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
            style={{ background: 'var(--card)', border: '1px solid var(--line)', borderLeft: `4px solid ${COLORS[groupOf(step.t)]}`, borderRadius: 8, padding: '6px 8px', margin: '6px 0' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span draggable title="Drag to reorder" style={{ cursor: 'grab' }} onDragStart={(e) => (e.stopPropagation(), (dragged = { list: steps, index: i }))}>⠿</span>
              <span>{ICONS[step.t]}</span>
              <b>{info(step.t)[0]}</b>
              {fields.filter((f) => !isLong(f)).map((f) => <Field key={f[0]} field={f} value={step[f[0]] ?? ''} set={(v) => set(i, { [f[0]]: v })} ctx={step} />)}
              <span style={{ marginLeft: 'auto', opacity: 0.8 }}>
                {step.t === 'call' && step.id && <button style={small} title="Open that event" onClick={() => onOpen?.(step.id)}>Open ↗</button>}
                {onExtract && <button style={small} title="Move this step (and everything inside it) into its own event, run from here" onClick={() => onExtract?.(step)}>⇱ Own event</button>}
                <button style={small} title="Move up" onClick={() => move(i, -1)}>↑</button>
                <button style={small} title="Move down" onClick={() => move(i, 1)}>↓</button>
                <button style={small} title="Fold / unfold" onClick={() => set(i, { closed: !step.closed })}>{step.closed ? '▸' : '▾'}</button>
                <button style={small} title="Copy (then paste elsewhere)" onClick={() => (clipboard = step)}>Copy</button>
                <button style={small} title="Duplicate" onClick={() => onChange([...steps.slice(0, i + 1), structuredClone(step), ...steps.slice(i + 1)])}>⧉</button>
                <button style={small} title="Delete" onClick={() => onChange(steps.filter((_, j) => j !== i))}>✕</button>
              </span>
            </div>
            {step.closed && <i style={{ opacity: 0.6 }}>{[...fields.map((f) => String(step[f[0]] ?? '').split('\n')[0].slice(0, 60)), inner(step) ? `${inner(step)} steps inside` : ''].filter(Boolean).join(' · ')}</i>}
            {!step.closed && (
              <>
                {fields.filter(isLong).map((f) => <Field key={f[0]} field={f} value={step[f[0]] ?? ''} set={(v) => set(i, { [f[0]]: v })} ctx={step} />)}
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
                    <div style={{ opacity: 0.7, fontSize: 12, marginTop: 4 }}>Checked from the top: the first stage whose condition is true plays. End with an “otherwise” stage as the default.</div>
                    {step.stages.map((st: { cond: Step; steps: Step[] }, k: number) => {
                      const stage = (patch: object) => set(i, { stages: step.stages.map((y: object, j: number) => (j === k ? { ...y, ...patch } : y)) });
                      const shift = (d: number) => {
                        const next = [...step.stages];
                        if (next[k + d]) [next[k], next[k + d]] = [next[k + d], next[k]];
                        set(i, { stages: next });
                      };
                      return (
                        <div key={k} style={{ marginTop: 8 }}>
                          <b>Stage {k + 1}</b> when{' '}
                          {condFields({ ...st.cond, t: 'if' }, true).map((f) => (
                            <Field key={f[0]} field={f} value={st.cond[f[0]] ?? ''} set={(v) => stage({ cond: { ...st.cond, t: 'if', [f[0]]: v } })} ctx={st.cond} />
                          ))}
                          <button style={small} title="Check earlier" onClick={() => shift(-1)}>↑</button>
                          <button style={small} title="Check later" onClick={() => shift(1)}>↓</button>
                          {step.stages.length > 1 && <button style={small} onClick={() => set(i, { stages: step.stages.filter((_: unknown, j: number) => j !== k) })}>✕</button>}
                          <StepList steps={st.steps} onChange={(x) => stage({ steps: x })} hint="What happens at this stage…" />
                        </div>
                      );
                    })}
                    <button style={small} onClick={() => set(i, { stages: [{ cond: { t: 'if', kind: 'flag', name: '' }, steps: [] }, ...step.stages] })}>＋ Add a stage on top</button>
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
        <div style={{ background: 'var(--panel)', padding: 8, borderRadius: 8, margin: '6px 0' }}>
          <input autoFocus placeholder="Search steps…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '100%', marginBottom: 6 }} />
          {Object.entries(GROUPS).map(([g, types]) => {
            const shown = types.filter((t) => (!allowed || allowed.includes(t)) && STEPS[t][0].toLowerCase().includes(query.toLowerCase()));
            return (
              shown.length > 0 && (
                <div key={g} style={{ marginBottom: 6 }}>
                  <div style={{ color: COLORS[g], fontSize: 12, fontWeight: 600 }}>{g}</div>
                  {shown.map((t) => <button key={t} style={{ margin: '2px 4px 2px 0' }} onClick={() => add(t)}>{ICONS[t]} {STEPS[t][0]}</button>)}
                </div>
              )
            );
          })}
          {clipboard && <button onClick={() => add('paste')}>📋 Paste copied step</button>}
        </div>
      )}
    </div>
  );
};

const Shell = styled.div`
  --card: ${({ theme }) => theme.colors.dark16};
  --panel: ${({ theme }) => theme.colors.dark12};
  --field: ${({ theme }) => theme.colors.dark8};
  --line: ${({ theme }) => theme.colors.dark22};
  --text: ${({ theme }) => theme.colors.text100};
  --muted: ${({ theme }) => theme.colors.text400};
  --primary: ${({ theme }) => theme.colors.primaryBase};
  --primary-soft: ${({ theme }) => theme.colors.primarySoft};
  --info: ${({ theme }) => theme.colors.infoBase};
  --success: ${({ theme }) => theme.colors.successBase};
  --warning: ${({ theme }) => theme.colors.warningBase};
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  color: var(--text);
  font-size: 13px;
  h3 { font-weight: 600; margin: 0 0 6px; }
  button { font: inherit; font-size: 12px; cursor: pointer; border: 0; border-radius: 6px; padding: 5px 10px; color: var(--muted); background: ${({ theme }) => theme.colors.dark20}; }
  button:hover:not(:disabled) { background: ${({ theme }) => theme.colors.dark22}; color: var(--text); }
  button:disabled { opacity: 0.5; cursor: default; }
  button.primary { background: var(--primary); color: var(--text); }
  button.primary:hover:not(:disabled) { background: ${({ theme }) => theme.colors.primaryHover}; }
  button.tab { background: transparent; font-size: 13px; padding: 6px 14px; }
  button.tab:disabled { background: var(--primary-soft); color: var(--primary); opacity: 1; font-weight: 600; }
  input, select, textarea { font: inherit; color: var(--text); background: var(--field); border: 1px solid var(--line); border-radius: 6px; padding: 5px 8px; }
  input:focus, select:focus, textarea:focus { outline: none; border-color: var(--primary); }
  textarea { width: 100%; resize: vertical; box-sizing: border-box; margin-top: 4px; }
  summary { cursor: pointer; color: var(--muted); }
  details { background: var(--panel); border-radius: 8px; padding: 6px 10px; margin: 6px 0; }
  code { background: var(--field); padding: 1px 5px; border-radius: 4px; }
  th { color: var(--muted); font-weight: 500; font-size: 12px; }
`;

class StoryBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: 16 }}>
        <h3>Story events hit a problem</h3>
        <pre style={{ whiteSpace: 'pre-wrap', color: 'var(--muted)' }}>{error.message}</pre>
        <button onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

export const StoryEventsPage = () => (
  <Shell>
    <StoryBoundary>
      <StoryEvents />
    </StoryBoundary>
  </Shell>
);

const StoryEvents = () => {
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
  const [debug, setDebug] = useState<DebugDoc | null>(null);
  const [trail, setTrail] = useState<string[]>([]);
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [, setState] = useGlobalState();
  const navigate = useNavigate();
  const path = state.projectPath ?? '';

  useEffect(() => {
    window.api.storyEvents(
      { path },
      ({ content, scriptPath }) => {
        const loaded = migrate(content ? JSON.parse(content) : { version: 1, values: {}, events: {} });
        setDoc(loaded.doc);
        setStatus(loaded.notes.length ? `Updated older events (not saved yet): ${loaded.notes.slice(0, 3).join('; ')}${loaded.notes.length > 3 ? '…' : ''}` : `Game script installed: ${scriptPath}`);
      },
      ({ errorMessage }) => setStatus(errorMessage)
    );
  }, [path]);
  useEffect(() => {
    window.api.storyEvents({ path, file: 'debug' }, ({ content }) => setDebug(content ? { ...EMPTY_DEBUG, ...JSON.parse(content) } : EMPTY_DEBUG), () => undefined);
  }, [path]);
  if (!doc) return <div style={{ color: 'var(--text)' }}>{status || 'Loading…'}</div>;

  const change = (events: Doc['events']) => {
    setHistory([...history.slice(-200), doc]);
    setDoc({ ...doc, events });
    setStatus('Not saved');
  };
  const save = () => {
    // give every flag/value name a permanent game switch/variable number: never one used before (even by a deleted
    // value), never one the World state database owns
    const values = { ...doc.values };
    const taken = new Set<number>(Object.values(values));
    Object.values(state.projectData.worldStates ?? {}).forEach((g) => g.entries.forEach((e) => [e.switchId, e.variableId].forEach((id) => id && taken.add(id))));
    let nextFree = Math.max(900, ...Object.values(values)) + 1;
    const fresh = () => {
      while (taken.has(nextFree)) nextFree++;
      taken.add(nextFree);
      return nextFree;
    };
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      names(node).forEach((n) => (values[n] ??= fresh()));
      Object.values(node).forEach(visit);
    };
    visit(doc.events);
    visit(doc.quests);
    const npcs = structuredClone(doc.npcs ?? {});
    Object.values(npcs).forEach((list) => {
      let top = Math.max(5000, ...list.map((n) => n.id));
      list.forEach((n) => (n.id ||= ++top));
    });
    Object.values(npcs).flat().forEach((n) => n.schedule?.forEach((r) => r.flag && (values[r.flag] ??= fresh())));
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
  const remove = async () => {
    if (!(await askConfirm(`Delete ${current}?`))) return;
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
  const textOf = (fileId: number, textId: number) => {
    try {
      const language = state.projectConfig.language_config.defaultLanguage;
      return getText({ texts: state.projectText, languages: state.projectStudio.languagesTranslation, defaultLanguage: language }, fileId, textId, language);
    } catch {
      return '';
    }
  };
  const nameOf = (entity: any, fallback: string) => {
    try {
      return (entity && getEntityNameText(entity, state)) || fallback;
    } catch {
      return fallback;
    }
  };
  questInfo = Object.fromEntries(
    Object.values(data.quests ?? {}).map((q: any) => [
      q.dbSymbol,
      {
        name: nameOf(q, q.dbSymbol),
        primary: !!q.isPrimary,
        requires: q.requires ?? [],
        earnings: (q.earnings ?? []).length,
        objectives: (q.objectives ?? []).map((o: StudioQuestObjective) => describeObjective(o, (id) => textOf(QUEST_CUSTOM_OBJECTIVE_TEXT_ID, id), (sym) => nameOf(data.items?.[sym], sym), (sym) => nameOf(data.pokemon?.[sym], sym))),
      },
    ])
  );
  const pick = (id: string) => (setCurrent(id), setTrail([]), setPreview(0));
  onOpen = (id) => {
    if (!doc.events[id]) return setStatus(`No event called “${id}”`);
    setTrail([...trail, current]);
    setCurrent(id);
    setPreview(0);
  };
  onExtract = (target) => {
    const base = `${current}_${target.t}`;
    let id = base;
    for (let k = 2; doc.events[id]; k++) id = `${base}_${k}`;
    change({ ...doc.events, [current]: replaceNode(doc.events[current], target, { t: 'call', id }), [id]: [target] });
    setStatus(`Moved into “${id}” (rename it from the list if you like).`);
  };
  const editQuest = (sym: string) => {
    setState((s: any) => ({ ...s, selectedDataIdentifier: { ...s.selectedDataIdentifier, quest: sym } }));
    navigate('/database/quests');
  };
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
  collect(doc.quests);
  const tabs = ['events', 'npcs', 'quests', 'world', 'playtest'].map((t) => (
    <button key={t} className="tab" disabled={tab === t} onClick={() => setTab(t)}>
      {{ events: 'Events', npcs: 'NPC placement', quests: 'Quests', world: 'World state', playtest: 'Playtest' }[t]}
    </button>
  ));
  const lists: Record<string, string[]> = {
    pokemon: Object.keys(data.pokemon),
    items: Object.keys(data.items),
    quests: Object.keys(data.quests),
    events: Object.keys(doc.events),
  };
  const steps = doc.events[current];
  if (tab === 'quests')
    return (
      <div style={{ flex: 1, overflow: 'auto', color: 'var(--text)', padding: 16 }}>
        {tabs} <button className="primary" onClick={save}>Save</button> {status}
        <QuestHub doc={doc} open={(e) => (pick(e), setTab('events'))} edit={editQuest} onChange={(quests) => (setHistory([...history.slice(-200), doc]), setDoc({ ...doc, quests }), setStatus('Not saved'))} />
      </div>
    );
  if (tab === 'playtest')
    return (
      <div style={{ flex: 1, overflow: 'auto', color: 'var(--text)', padding: 16 }}>
        {tabs} {status}
        <DebugPanel
          debug={debug ?? EMPTY_DEBUG}
          setDebug={setDebug}
          doc={doc}
          save={() => window.api.storyEvents({ path, file: 'debug', content: JSON.stringify(debug ?? EMPTY_DEBUG, null, 1) }, () => setStatus('Debug state saved'), ({ errorMessage }) => setStatus(errorMessage))}
        />
        <datalist id="dl-items">
          {lists.items.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </div>
    );
  if (tab === 'world')
    return (
      <div style={{ flex: 1, overflow: 'auto', color: 'var(--text)', padding: 16 }}>
        {tabs} <button className="primary" onClick={save}>Save</button> {status}
        <WorldState
          doc={doc}
          open={(e) => (pick(e), setTab('events'))}
          rename={(from, to) => {
            const next = slug(to);
            if (!next || next === from || doc.values[next]) return setStatus('Pick a new, unused name');
            const fix = (node: any): any =>
              Array.isArray(node) ? node.map(fix) : node && typeof node === 'object'
                ? Object.fromEntries(Object.entries(node).map(([k, v]) => [k, k === 'name' && v === from && (['flag', 'value'].includes(node.t) || ['flag', 'flag_off', 'value'].includes(node.kind)) ? next : fix(v)]))
                : node;
            const { [from]: id, ...rest } = doc.values;
            setHistory([...history.slice(-200), doc]);
            setDoc({ ...doc, events: fix(doc.events), values: id === undefined ? rest : { ...rest, [next]: id }, npcs: JSON.parse(JSON.stringify(doc.npcs ?? {}), (k, v) => (k === 'flag' && v === from ? next : v)) });
            setStatus('Not saved');
          }}
        />
      </div>
    );
  if (wizard)
    return (
      <div style={{ flex: 1, overflow: 'auto', color: 'var(--text)', padding: 16 }}>
        <Wizard existing={Object.keys(doc.events)} onCancel={() => setWizard(false)} onCreate={(id, built) => (change({ ...doc.events, [id]: built }), setCurrent(id), setWizard(false))} />
      </div>
    );
  if (tab === 'npcs')
    return (
      <div style={{ flex: 1, overflow: 'auto', color: 'var(--text)', padding: 16 }}>
        {tabs} <button className="primary" onClick={save}>Save</button> {status}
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
    <div style={{ display: 'flex', flex: 1, color: 'var(--text)', gap: 16, padding: 16, overflow: 'hidden' }} onKeyDown={(e) => e.ctrlKey && e.key === 's' && save()}>
      <div style={{ width: 240, overflow: 'auto', background: 'var(--panel)', borderRadius: 10, padding: 10 }}>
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
        {(() => {
          const visible = Object.keys(doc.events).filter((id) => id.includes(search)).sort();
          const prefix = (id: string) => (id.includes('_') ? id.split('_')[0] : '');
          const groups: Record<string, string[]> = {};
          visible.forEach((id) => {
            const g = prefix(id) && visible.filter((x) => prefix(x) === prefix(id)).length > 1 ? prefix(id) : '';
            (groups[g] ??= []).push(id);
          });
          const row = (id: string, indent = false) => (
            <div key={id} style={{ cursor: 'pointer', padding: '6px 10px', marginLeft: indent ? 12 : 0, borderRadius: 6, background: id === current ? 'var(--primary-soft)' : 'none', color: id === current ? 'var(--primary)' : 'inherit' }} onClick={() => pick(id)}>
              {id}
            </div>
          );
          return Object.keys(groups)
            .sort()
            .map((g) =>
              !g ? (
                groups[g].map((id) => row(id))
              ) : (
                <div key={g}>
                  <div style={{ cursor: 'pointer', padding: '6px 4px', color: 'var(--muted)', fontWeight: 600 }} onClick={() => setClosedGroups(closedGroups.includes(g) ? closedGroups.filter((x) => x !== g) : [...closedGroups, g])}>
                    {closedGroups.includes(g) && !search ? '▸' : '▾'} {g} ({groups[g].length})
                  </div>
                  {(!closedGroups.includes(g) || search) && groups[g].map((id) => row(id, true))}
                </div>
              )
            );
        })()}
      </div>
      <div style={{ flex: 1, overflow: 'auto' }}>
        {tabs} <button className="primary" onClick={save}>Save (Ctrl+S)</button>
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
            <div key={n} style={{ cursor: 'pointer' }} onClick={() => (doc.events[i.event] ? pick(i.event) : setTab('quests'))}>
              {i.event}: {i.text}
            </div>
          ))}
        </details>
        {steps && (
          <>
            {trail.length > 0 && (
              <button style={{ marginTop: 8 }} onClick={() => (setCurrent(trail[trail.length - 1]), setTrail(trail.slice(0, -1)), setPreview(0))}>
                ← Back to {trail[trail.length - 1]}
              </button>
            )}
            <h3 style={{ marginTop: 10 }}>{current}</h3>
            {(() => {
              const calls = (node: any): boolean => (Array.isArray(node) ? node.some(calls) : !!node && typeof node === 'object' && ((node.t === 'call' && node.id === current) || Object.values(node).some(calls)));
              const npcs = Object.entries(doc.npcs ?? {}).flatMap(([map, list]) => list.filter((n) => n.event === current).map((n) => `NPC ${n.name} (map ${map})`));
              const callers = Object.keys(doc.events).filter((id) => id !== current && calls(doc.events[id]));
              return (
                <div style={{ color: 'var(--muted)', marginBottom: 8 }}>
                  {npcs.length || callers.length ? (
                    <>
                      Used by {npcs.join(', ')}
                      {npcs.length > 0 && callers.length > 0 && ', '}
                      {callers.map((id) => (
                        <button key={id} style={{ margin: '0 4px' }} onClick={() => onOpen?.(id)}>{id}</button>
                      ))}
                    </>
                  ) : (
                    'Not used yet: choose it for an NPC in NPC placement, or run it from another event.'
                  )}
                </div>
              );
            })()}
            <button onClick={() => setPreview(preview + 1)}>▶ Preview this event</button>
            <button onClick={() => change({ ...doc.events, [current]: foldAll(steps, true) })}>Fold all</button>
            <button onClick={() => change({ ...doc.events, [current]: foldAll(steps, false) })}>Unfold all</button>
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
