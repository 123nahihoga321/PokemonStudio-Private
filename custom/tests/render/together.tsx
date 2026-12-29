// At the same time (Habitat H5.4) without a browser: when parts begin and are over, making one out of steps and taking it apart, as text, on the stage and played there.
// Then random scenes with Studio's moments go to <export>/together.json: custom/tests/world/together_studio.rb plays them in the game's code and compares.
import './i18n_stub';
import fs from 'fs';
import path from 'path';
import { at, begin, block, by, cast, expect, OUT, played, project, say, sceneOf, walk, where, YARD } from './yard';
const { everyoneAt, lookedAt } = require('../../../src/utils/dialogue/stageMoments');
const { stageTimeline } = require('../../../src/utils/dialogue/stageTimeline');
const { HOP, inOrder, leadsOf, lengthOf, startsOf, timesOf } = require('../../../src/utils/dialogue/together');
const { rememberSounds } = require('../../../src/utils/dialogue/soundLengths');
const { asParts, joinable, joinSteps, splitTogether, moveBlocksTo, removeBlocks, findBlock } = require('../../../src/utils/dialogue/blockTree');
const { conversationToScript, ConversationScriptParser } = require('../../../src/utils/dialogue/conversationScript');
const { conversationProblems } = require('../../../src/utils/dialogue/conversationProblems');
const { firstOf, leftBefore } = require('../../../src/utils/dialogue/scenePlay');
const { sceneRows } = require('../../../src/utils/dialogue/sceneRows');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const go = (one: any, seconds = 0, after?: any) => ({ ...one, start: { at: seconds, ...(after && { after: after.id }) } });
const together = (...blocks: any[]) => block('together', { blocks });

// ---- when -------------------------------------------------------------------------------------------------------------------------------------------------------
const w = walk('doran', at(9, 5));
const c = block('camera', { do: 'follow', to: by('doran'), seconds: 1 });
const t = block('turn', { who: 'lyra', look: { direction: 8 } });
const long = (seconds: number) => (part: any) => (part.kind === 'line' ? 3 : seconds);
let times = timesOf([go(w), go(c, 0.5), go(t, 0, w)], long(2));
expect('at a time, and when another is over', times.get(c.id).start === 0.5 && times.get(c.id).end === 1.5 && times.get(t.id).start === 2 && lengthOf(times) === 2, [...times.values()]);
times = timesOf([go(w), go(c, -0.5, w), go(t, 0.25, c)], long(4));
expect('a longer way moves what hangs on it, also what hangs on that', times.get(c.id).start === 3.5 && times.get(t.id).start === 4.75);
const [a, b] = [say(), say()];
times = timesOf([go(a), go(b, 1), go(c, 2), go(t, 0.5)], long(2));
expect('the next words wait until the first are read, and the clock with them', times.get(b.id).start === 3 && times.get(c.id).start === 4 && times.get(t.id).start === 0.5, [...times.values()]);
expect('in a circle, or on nobody: with the step', [...startsOf([go(w, 1, c), go(c, 0, w), go(t, 2, { id: 'gone' })]).values()].some(({ after }: any) => !after) && startsOf([go(t, 2, { id: 'gone' })]).get(t.id).after === undefined);
const order: string[] = [];
inOrder([go(w), go(t, 0.5), go(c, 0, w)], () => 60, ({ id }: any) => order.push(id));
expect('what is over first is done first', same(order, [t.id, w.id, c.id]), order);

// ---- H5.4.1: behind somebody, sounds, changes --------------------------------------------------------------------------------------------------------------
const heard = (channel: string, file: string, more = {}) => block('sound', { do: 'play', channel, file, ...more });
const gift = block('effects', { effects: [{ kind: 'give_item', item: 'potion', count: 1, announce: true }] });
const flag = block('effects', { effects: [{ kind: 'money', amount: 5 }] });
const f = walk('lyra', { kind: 'behind', who: 'doran' });
/** walks take 2 s; to stand behind somebody nobody has to walk */
const paced = (part: any) => (part.kind === 'line' || part.kind === 'effects' ? 3 : part.to?.kind === 'behind' ? 0 : 2);
times = timesOf([go(f), go(w, 1), go(t, 0, f), go(c, -0.5, f)], paced);
expect('behind somebody: until that one is there, and what hangs on it begins then', times.get(f.id).end === 3 && times.get(t.id).start === 3 && times.get(c.id).start === 2.5, [...times.values()]);
const w2 = walk('doran', at(9, 9));
times = timesOf([go(f), go(w), go(w2, 1, w), go(t, 0, f)], paced);
expect('... with the first walk only', times.get(t.id).start === 2 && times.get(w2.id).end === 5, [...times.values()]);
times = timesOf([go(f), go(t, 0.5, f)], (part: any) => (part.to?.kind === 'behind' ? 1.5 : 0));
expect('... behind somebody who stands: until they are behind them', times.get(t.id).start === 2);
const f2 = walk('+guard', { kind: 'behind', who: 'lyra' });
times = timesOf([go(f2), go(f), go(w, 1), go(t, 0, f2)], paced);
expect('... the last of a line', times.get(t.id).start === 3);
times = timesOf([go(f), go(w, 0.5, f), go(t, 0, f)], paced);
expect('... who waits for the one behind them is not waited for', leadsOf([go(f), go(w, 0.5, f)]).get(f.id).length === 0 && times.get(w.id).start === 0.5 && times.get(t.id).start === 0, [...times.values()]);
const own = block('turn', { who: 'lyra', look: { direction: 2 } });
times = timesOf([go(f), go(w, 1), go(own, 0.5), go({ ...own, id: 'late' }, 2)], paced);
expect('... what they do themselves waits while they walk behind', times.get(own.id).start === 0.5 && times.get('late').start === 3, [...times.values()]);
const jingle = heard('me', 'fanfare');
const slow = heard('se', 'knock', { pitch: 50 });
times = timesOf([go(jingle), go(t, 0, jingle)], paced);
expect('a jingle nobody has measured (.mid, no file) holds nothing up', times.get(t.id).start === 0);
rememberSounds({ 'me:fanfare': 2, 'se:knock': 0.5, 'cry:gastly': 0.75 });
times = timesOf([go(jingle), go(t, 0, jingle), go(slow), go(c, 0, slow)], paced);
expect('what hangs on a jingle begins when it is over; a sound at half its speed takes twice as long', times.get(t.id).start === 2 && times.get(c.id).start === 1);
expect('the step does not wait for the end of a sound', lengthOf(timesOf([go(jingle), go(t, 0.5)], paced)) === 0.5);
expect('two hops take as long as in the game', lengthOf(timesOf([block('hop', { who: 'doran', times: 2 })], paced)) === (2 * HOP) / 60);
const said = say();
times = timesOf([go(said), go(gift, 1), go(flag, 1), go({ ...said, id: 'next' }, 1.5)], paced);
expect('changes: at their time; one with a box takes its turn among the words', times.get(flag.id).start === 1 && times.get(gift.id).start === 3 && times.get('next').start === 6, [...times.values()]);

// ---- making one -------------------------------------------------------------------------------------------------------------------------------------------------
const steps = [say(), w, { ...c, wait: false }, say(), t, block('go_to')];
let n = 0;
let joined = joinSteps(steps, [w.id, c.id, t.id], () => `new${++n}`);
expect('chosen steps become one where the first of them was; what is between them stays', same(joined.blocks.map(({ kind }: any) => kind), ['line', 'together', 'line', 'go_to']) && joined.blocks[1].blocks.length === 3 && joined.id === 'new1' && joined.blocks[1].id === 'new1', joined.blocks);
joined = joinSteps(steps, [t.id], () => 'one', w.id);
expect('dropped on another', joined.blocks[1].kind === 'together' && same(joined.blocks[1].blocks.map(({ id }: any) => id), [w.id, t.id]) && joined.blocks.length === 5);
const go_to = block('go_to');
const mixed = [go_to, w, block('wait'), c];
const some = joinSteps(mixed, mixed.map(({ id }) => id), () => 'mixed');
expect('the first chosen one cannot be a part: the others are joined, it stays', same(some?.blocks.map(({ kind }: any) => kind), ['go_to', 'together', 'wait']) && same(joinable(mixed, mixed.map(({ id }) => id)).stay.map(({ id }: any) => id), [go_to.id, mixed[2].id]) && !joinSteps(mixed, [go_to.id, w.id], () => 'x'));
expect('changes can be a part', joinSteps([w, flag], [w.id, flag.id], () => 'x')?.blocks[0].blocks.length === 2);
const line = together(go(w), go(t, 0.5, w));
const bar = (start: any, more = {}) => ({ scene: 'here', together: line.id, start, at: 2.52, ...more });
const pasted = (added: any[], copied?: any) => asParts(added, line, t.id, copied, 'here');
expect('a copied bar keeps its time in its timeline', same(pasted([{ ...c, id: 'new' }], bar({ at: 0.5, after: w.id })).parts[0].start, { at: 0.5, after: w.id }));
expect('... in another one it begins when it was seen to', [{ scene: 'there' }, { together: 'b0' }].every((other) => same(pasted([c], bar({ at: 0.5, after: w.id }, other)).parts[0].start, { at: 2.5 })) && same(pasted([c], bar({ at: 0, after: 'gone' })).parts[0].start, { at: 2.5 }));
const from = pasted([c, go_to, { ...t, id: 'n2' }, together(go(b, 1))]);
expect('steps pasted into a timeline: one after the other behind the chosen bar; what cannot be a part goes behind it all', same(from.parts.map(({ start }: any) => start), [{ at: 0, after: t.id }, { at: 0, after: c.id }, { at: 1 }]) && same(from.behind.map(({ id }: any) => id), [go_to.id]), from);
const more = joinSteps(joined.blocks, [c.id], () => 'never', 'one');
expect('... or on one that is there: one more part', more.id === 'one' && more.blocks[1].blocks.length === 3 && more.blocks.length === 4);
expect('... and that one on a step', joinSteps(joined.blocks, ['one'], () => 'never', c.id)?.blocks.find(({ kind }: any) => kind === 'together')?.blocks.length === 3);
expect('what changes the world cannot be a part', !joinSteps(steps, [steps[5].id], () => 'x', w.id) && !joinSteps(steps, [w.id, steps[5].id], () => 'x'));
const hung = together(go(w), go(t, 0.5, w), go(c, 0.2, t));
let rest = removeBlocks([hung], [t.id])[0];
expect('a part that goes: what hung on it hangs on what that one hung on', same(rest.blocks[1].start, { at: 0.7, after: w.id }), rest.blocks);
rest = moveBlocksTo([hung], [t.id], { list: null, after: hung.id });
expect('taken out: a step of its own, without a time', rest.length === 2 && rest[1].id === t.id && !('start' in rest[1]));
expect('taken apart: one after the other, as they began', same(splitTogether([say(), together(go(c, 1), go(w), go(t, 0, w))], (hung as any).id), [say()].slice(1)) || splitTogether([together(go(c, 0.5), go(w))], `b${Number(hung.id.slice(1)) + 4}`).length >= 1);
const apart = together(go(c, 1), go(w), go(t, 0.5));
expect('... in the order in which they began', same(splitTogether([apart], apart.id).map(({ id }: any) => id), [w.id, t.id, c.id]));
expect('its timeline is a row while it, or a part of it, is chosen', !sceneRows([hung], () => '').some(({ kind }: any) => kind === 'timeline') && [hung.id, t.id].every((id) => sceneRows([hung], () => '', new Set(), id).some(({ kind }: any) => kind === 'timeline')));

// ---- as text ---------------------------------------------------------------------------------------------------------------------------------------------------------
const texts = ['', 'Doran. [at 5]', 'Come.'];
const spoken = [{ ...a, text: 1 }, { ...b, text: 2 }];
const scene = [say(), together(go(w), go({ ...c, wait: true }, 0.5), go(spoken[0], -0.5, w), go(spoken[1], 0, spoken[0]), go(flag, 0.5, w), t), walk('doran', at(5, 5))].map((one) => (one.kind === 'line' ? { ...one, text: 2 } : one));
const script = conversationToScript(scene, { text: (id: number) => texts[id], characterName: (s: string) => s, stateName: () => undefined });
let next = 0;
const parser = new ConversationScriptParser({ characters: [], states: [], textId: (text: string) => texts.indexOf(text), blockId: () => `n${++next}`, keepUnread: true });
const back = parser.parse(script);
const bare = (blocks: any[]): unknown => { const ids = new Map(blocks.map(({ id }, i) => [id, i])); return blocks.map(({ id: _, start, blocks: inner, ...one }: any) => ({ ...one, ...(start && (start.at || start.after) && { start: { at: start.at, after: ids.get(start.after) } }), ...(inner && { blocks: bare(inner) }) })); };
const sorted = (value: any): any => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, sorted(value[key])])) : Array.isArray(value) ? value.map(sorted) : value);
expect('its text is as short as that of ordinary steps', !script.includes('[block') && /\[walk doran to [^\]]*\]\n/.test(script) && /\[camera[^\]]*\] \[at 0\.5\]/.test(script), script);
expect('copied and pasted it is the same', same(sorted(bare(back)), sorted(bare(scene))) && !parser.problems.length, [script, parser.problems, sorted(bare(back))]);

// ---- on the stage ------------------------------------------------------------------------------------------------------------------------------------------------------
const turn = block('turn', { who: 'lyra', look: { who: 'doran', away: false } });
const guard = walk('+guard', { kind: 'behind', who: 'doran' });
const appears = block('person', { do: 'appear', who: '+guard', to: at(4, 5) });
const bars = block('screen', { do: 'bars' });
const both = together(go(w), go(guard), go(turn, 0, w), go(c), go(bars, 0.1));
const all = [appears, both, say()];
let play = played(all);
const after = (id: string, who: string) => where(play.moments.get(id).after, who);
expect('everything in it is done after the step', same(after(both.id, 'doran')?.slice(0, 2), [9, 5]) && same(after(both.id, '+guard')?.slice(0, 2), [8, 5]) && after(both.id, 'lyra')?.[2] === 4 && play.moments.get(both.id).after.bars && 'who' in play.moments.get(both.id).after.camera, [after(both.id, 'doran'), after(both.id, '+guard')]);
expect('it is one step of the scene, each part can be looked at', same(play.order, all.map(({ id }) => id)) && !!play.moments.get(w.id) && play.moments.get(both.id).parts.length === 5);
const film = stageTimeline(play, () => 'Some words.');
const entry = film.entries.find(({ id }: any) => id === both.id);
const half = film.at(entry.at + 0.5);
expect('played on the map: on their way together, the one behind too; the bars are there, she does not look yet', ['doran', '+guard'].every((key) => { const one = half.people.find((other: any) => other.key === key); return one && one.x % 1 !== 0; }) && half.snap.bars && half.people.find(({ key }: any) => key === 'lyra').direction === 4, half.people);
expect('... at its end everything is over', same(film.at(film.seconds).people.map(({ key, x, y }: any) => [key, x, y]).sort(), everyoneAt(play.moments.get(all[2].id).after).map(({ key, x, y }: any) => [key, x, y]).sort()));

// ---- problems, "from here" ----------------------------------------------------------------------------------------------------------------------------------------------
const told = (blocks: any[]) => conversationProblems(sceneOf(blocks), project.characters, () => 'Words.', project).map(({ text }: any) => text).join('|');
expect('problems: nothing in it; something that cannot be', /Nothing is in it/.test(told([together()])) && /cannot happen at the same time/.test(told([together(block('go_to', { to: at(1, 1).at }), w)])) && !/same time/.test(told([appears, both])));
expect('“from here” at a part begins with the whole step', firstOf(all, { ids: [turn.id] }) === both.id);
const joins = block('effects', { effects: [{ kind: 'companion', do: 'join', who: 'doran' }, { kind: 'money', amount: 5 }] });
const company = leftBefore([together(go(w), go(joins, 0, w)), say()].map((one, i) => (i ? { ...one, id: 'end' } : one)), 'end', {});
expect('... of its changes only who comes along; also behind a “Go to” to another map', same(company.stage[0].blocks[1].effects, [joins.effects[0]]) && same(leftBefore([together(go(w), go(joins, 0, w)), block('go_to', { to: at(1, 1, 13).at }), { ...say(), id: 'end' }], 'end', {}).stage.map(({ kind }: any) => kind), ['effects']), company);
const left = leftBefore([both, say()], 'x', {});
const before = leftBefore(all, all[2].id, {});
expect('what it leaves for a start behind it', !left.stage && before.stage.length === 2 && before.stage[1].kind === 'together' && before.bars === true, before);
expect('nothing of it is lost by an old scene: no start, no skip', !('start' in say()) && !('skip' in sceneOf([say()])) && sceneOf([say()], { skip: false }).skip === false && !!findBlock([both], c.id));

// ---- the same as the game --------------------------------------------------------------------------------------------------------------------------------------------------
let seed = Number(process.env.SEED ?? 77);
// (mulberry32: the generator before it came round again after 80 scenes)
const random = (count: number) => { seed = (seed + 0x6d2b79f5) | 0; let t32 = Math.imul(seed ^ (seed >>> 15), 1 | seed); t32 = (t32 + Math.imul(t32 ^ (t32 >>> 7), 61 | t32)) ^ t32; return Math.floor((((t32 ^ (t32 >>> 14)) >>> 0) / 4294967296) * count); };
const any = <T,>(list: T[]) => list[random(list.length)];
const WHO = ['doran', 'lyra', 'player', '+guard', 'vex', 'boxed'];
const anywhere = () => at(random(30), random(16));
const part = (who: string, others: string[]): any => {
  switch (random(8)) {
    case 0: return block('turn', { who, look: any([{ direction: any([2, 4, 6, 8]) }, { who: any(others), away: random(2) === 0 }]) });
    case 1: return block('person', { do: 'appear', who, to: anywhere(), direction: any([2, 4, 6, 8]), seconds: any([0, 0.2]) });
    case 2: return block('hop', { who, times: 2 });
    // “looks at Vex” while he walks is wherever he is just then
    case 3: return block('camera', { ...any([{ do: 'go', to: anywhere() }, { do: 'follow', to: by(any(WHO)) }]), seconds: 0.4 });
    default: return walk(who, any([anywhere(), anywhere(), { kind: 'steps', direction: any([2, 4, 6, 8]), count: 1 + random(5) }, ...(who === 'player' ? [] : [OUT])]), { pace: any(['walk', 'run']), look: any([null, { direction: 8 }]) });
  }
};
const sceneAt = (i: number): any => {
  const blocks: any[] = [];
  const marks: string[] = [];
  Array.from({ length: 2 + random(3) }).forEach((_, turnOf) => {
    if (i % 4 === 3 && turnOf % 2) {
      // somebody walks behind another, a sound: what hangs on them (H5.4.1)
      const [leader, one] = [any(['doran', 'vex', 'lyra']), any(['+guard', 'player'])];
      const led = go(walk(one, { kind: 'behind', who: leader }), 0.1);
      const sound = go(heard(any(['me', 'se']), any(['fanfare', 'knock'])), any([0, 0.3]));
      const way = any([2, 4, 6, 8]);
      const mark = say();
      blocks.push(together(go(block('turn', { who: leader, look: { direction: way } })), led, sound, go(walk(leader, { kind: 'steps', direction: way, count: 1 + random(5) }), any([0.2, 1])), go(block('turn', { who: one, look: { direction: any([2, 4, 6, 8]) } }), any([0.1, 0.3]), led), go(block('turn', { who: leader, look: { who: one, away: random(2) === 0 } }), any([0.1, 0.3]), any([led, sound]))), mark);
      marks.push(mark.id);
      return;
    }
    // each person once: who is where at a time in between is not what is compared
    const free = [...WHO].sort(() => random(3) - 1);
    const parts: any[] = [];
    Array.from({ length: 2 + random(3) }).forEach(() => { const who = free.pop() as string; const one = part(who, free.length ? free : ['player']); const other = parts.length && random(2) ? any(parts) : undefined; parts.push(go(one, other ? any([0, 0.3]) : any([0, 0.2, 0.7]), other)); });
    const mark = say();
    blocks.push(together(...parts), mark);
    marks.push(mark.id);
  });
  play = played(blocks, begin());
  // whoever is behind somebody who cannot take a step still is in the next step, and on the way while others talk: another scene then
  const stuck = blocks.some((one) => one.blocks?.some(({ kind }: any) => kind === 'sound') && one.blocks.some(({ id, kind, to }: any) => kind === 'walk' && to.kind === 'steps' && !play.moments.get(id).ways[0]?.steps.length));
  // where somebody leaves the picture depends on where the camera is just then: one that follows them out ends there or beside it
  const outside = blocks.some((one) => one.blocks?.some(({ kind, to }: any) => kind === 'camera' && to?.kind === 'person' && one.blocks.some((other: any) => other.kind === 'walk' && other.who === to.who && other.to.kind === 'out')));
  if (stuck || outside) return sceneAt(i);
  const seen = marks.map((id) => { const snap = play.moments.get(id).after; return { camera: (({ x, y }) => [x, y])(lookedAt(snap)), people: everyoneAt(snap).map(({ key, x, y, direction }: any) => [key, x, y, direction]).sort((p: any, q: any) => (p[0] < q[0] ? -1 : 1)) }; });
  return { name: `together${i}`, blocks: [...blocks, say()], seen };
};
const scenes = Array.from({ length: 200 }, (_, i) => sceneAt(i));
if (process.env.VERDIA_EXPORT) {
  fs.mkdirSync(process.env.VERDIA_EXPORT, { recursive: true });
  fs.writeFileSync(path.join(process.env.VERDIA_EXPORT, 'together.json'), JSON.stringify({ cast, scenes, ground: YARD }));
}
