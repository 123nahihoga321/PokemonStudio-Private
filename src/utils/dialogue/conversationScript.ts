import { CONVERSATION_BLOCK_VALIDATOR, type StudioChoiceOption, type StudioConversationBlock, type StudioConversationSpeaker } from '@modelEntities/conversation';
import type { StudioCondition, StudioEffect, StudioFactChange, StudioStateOp } from '@modelEntities/worldLogic';
import { CONDITION_VALIDATOR, EFFECT_LIST_VALIDATOR, isBandOp } from '@modelEntities/worldLogic';
import { BATTLE_WORDS, CHOOSE, CHOOSE_WORDS, isBattleWord, isChooseWord, isSceneBlock, looksLikeCommand, readCommand, writeCommand, type BattleWord, type ChooseWord } from './sceneScript';

// A scene as text, in the way the owner already writes dialogue, and back: what is pasted into the scene page and what is copied
// from it (H4.5; until then also a tab of its own, "Script").
//
//   Lyra (happy): The bridge is fixed, {player}!        a line (speaker, optional emotion)
//   Player: Finally.                                    the player speaks
//   Guard: Halt!                                        any other name: a free speaker name
//   The wind howls.                                     no "Name:" = narrator (or write "Narrator: ...")
//   Lyra: Want to cross first?                          a line right before options is the choice's question
//   > Yes [effects: verdale.bridge.crossed = true]      options; indented lines below an option are what follows it
//     Lyra: After you!
//     end crossed                                       ends the conversation with an outcome word
//   > Not yet [if: lyra.trust >= 5] [cancel]            option shown only when...; [cancel] = picked by the cancel key
//   if lyra.trust >= 5                                  branch; "else if ..." and "else" below it, children indented
//     Lyra: Friends now. [effects: lyra.trust + 1]
//   else
//     Lyra: Strangers.
//   [effects: verdale.coins + 1]                        effects on their own
//   #again                                              label of the next block;  -> again  jumps to it
//   [at the same time]                                 several things at once: its parts are indented below it (H5.4)
//     [walk vex to 12 7 8]                              begins with the step
//     [camera follows vex] [at 0.5]                     half a second later
//     Vex: Doran. [after 1]                             when the first part is over; [after 1, -0.5]: half a second before that
//   [wait 1]  [sound knock]  [battle vex, may lose]     everything else a scene does: see sceneScript.ts
//
// Facts: a name alone in a condition is "the player knows it"; effects `hear name`, `confirm name`, `refute name`, `tell name`.
// Conditions: `name`, `not name`, `name = 3`, `name != x`, `>=`, `<=`, `>`, `<`, joined with `and`.
// Effects: `name = value`, `name + 2`, `name - 2`, `toggle name`, separated by commas.
// Anything the short form cannot say is written as JSON inside the brackets, so script <-> blocks loses nothing.

export type ScriptStateRow = { uid: number; fullName: string; type: string };
export type ScriptCharacter = { dbSymbol: string; name: string };
export type ScriptContext = {
  characters: ScriptCharacter[];
  states: ScriptStateRow[];
  /** text id for a text of this conversation's file (reuses an id holding the same text, else hands out a new one) */
  textId: (text: string) => number;
  /** the same for the name of a speaker (without it: textId); lines of one speaker share it */
  nameId?: (name: string) => number;
  /** next block id */
  blockId: () => string;
  /** name of the background type the scene belongs to: that name is "this person" (text 0 of the file) */
  self?: string;
  /** what cannot be read stays as words where it stood, instead of being left out (pasting, H4.5) */
  keepUnread?: boolean;
};
export type ScriptProblem = { line: number; text: string };

/** Its parts are indented below it */
const TOGETHER = '[at the same time]';
type Line = { no: number; indent: number; content: string };
const OP_WORDS: Record<string, StudioStateOp> = { '=': 'eq', '==': 'eq', '!=': 'ne', '>=': 'ge', '<=': 'le', '>': 'gt', '<': 'lt' };
const OP_SYMBOLS: Partial<Record<StudioStateOp, string>> = { eq: '=', ne: '!=', ge: '>=', le: '<=', gt: '>', lt: '<' };

const literal = (raw: string): boolean | number | string => {
  const text = raw.trim();
  if (text === 'true' || text === 'on') return true;
  if (text === 'false' || text === 'off') return false;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  return text.replace(/^"(.*)"$/, '$1');
};

/** Splits "text [if: …] [effects: …] [cancel]" into the text and its bracket modifiers (read from the end) */
type Modifier = { key: string; value: string };
const peelModifiers = (content: string) => {
  const modifiers: Modifier[] = [];
  let text = content.trimEnd();
  while (text.endsWith(']')) {
    let depth = 0;
    let start = -1;
    for (let i = text.length - 1; i >= 0; i--) {
      if (text[i] === ']') depth++;
      if (text[i] === '[') depth--;
      if (depth === 0) {
        start = i;
        break;
      }
    }
    if (start < 0) break;
    const inside = text.slice(start + 1, -1);
    const match = /^(if|effects|side|cancel)\s*(?::\s*([\s\S]*))?$/.exec(inside.trim());
    if (!match) break;
    modifiers.unshift({ key: match[1], value: (match[2] ?? '').trim() });
    text = text.slice(0, start).trimEnd();
  }
  return { text, modifiers };
};

/** Words that were meant as a command (left by `keepUnread`, or typed): the game would say them */
export const looksUnread = (text: string) => looksLikeCommand(text.trim()) || /\[(if|else|effects|side|cancel)\b[^\]]*\]?/.test(text);

export class ConversationScriptParser {
  problems: ScriptProblem[] = [];
  /** rows of which something stayed as words */
  unread: number[] = [];
  private lines: Line[] = [];
  private index = 0;
  private stateByName: Map<string, ScriptStateRow>;
  private characterByName: Map<string, ScriptCharacter>;

  constructor(private context: ScriptContext) {
    this.stateByName = new Map(context.states.map((row) => [row.fullName.toLowerCase(), row]));
    this.characterByName = new Map();
    context.characters.forEach((c) => {
      this.characterByName.set(c.dbSymbol.toLowerCase(), c);
      if (c.name) this.characterByName.set(c.name.toLowerCase(), c);
    });
  }

  parse(script: string): StudioConversationBlock[] {
    this.lines = script
      .replace(/\t/g, '  ')
      .split(/\r?\n/)
      .map((raw, i) => ({ no: i + 1, indent: raw.length - raw.trimStart().length, content: raw.trim() }))
      .filter((line) => line.content && !line.content.startsWith('//'));
    this.index = 0;
    const blocks = this.lines.length ? this.parseList(this.lines[0].indent) : [];
    while (this.index < this.lines.length) {
      // a line less indented than the first one: keep reading at its level
      this.problem(this.lines[this.index].no, 'is less indented than the first line; read as if it were not');
      blocks.push(...this.parseList(this.lines[this.index].indent));
    }
    return blocks;
  }

  /** Reads a part; what it leaves unread is given back as words */
  private reading<T>(raw: string, no: number, read: () => T): { value: T; left?: string } {
    const before = this.problems.length;
    const value = read();
    if (!this.context.keepUnread || this.problems.length === before) return { value };
    if (!this.unread.includes(no)) this.unread.push(no);
    return { value, left: raw };
  }

  private words(raw: string): StudioConversationBlock {
    return { id: this.context.blockId(), kind: 'line', speaker: { type: 'narrator' }, emotion: '', text: this.context.textId(raw), side: '', effects: [] };
  }

  private problem(line: number, text: string) {
    this.problems.push({ line, text });
  }

  private parseList(level: number): StudioConversationBlock[] {
    const blocks: StudioConversationBlock[] = [];
    let label: string | undefined;
    const push = (block: StudioConversationBlock) => {
      if (label) block.label = label;
      label = undefined;
      blocks.push(block);
    };
    while (this.index < this.lines.length) {
      const line = this.lines[this.index];
      if (line.indent < level) break;
      if (line.indent > level) this.problem(line.no, 'is indented but nothing above it opens a block (option, if, else); read as not indented');
      const { content } = line;
      if (content.startsWith('>')) {
        push(this.parseChoice(line.indent));
        continue;
      }
      this.index++;
      if (content.startsWith('#')) {
        label = this.labelWord(content.slice(1), line.no);
      } else if (content.startsWith('->')) {
        push({ id: this.context.blockId(), kind: 'jump', target: this.labelWord(content.slice(2), line.no) });
      } else if (/^end(\s|$)/.test(content)) {
        push({ id: this.context.blockId(), kind: 'end', outcome: this.labelWord(content.slice(3), line.no) });
      } else if (/^if\s/.test(content)) {
        this.parseBranch(line, content.replace(/^if\s+/, '')).forEach(push);
      } else if (/^else\b/.test(content)) {
        this.problem(line.no, '"else" without an "if" right above it');
        const children = this.parseChildren(line.indent);
        if (this.context.keepUnread) {
          this.unread.push(line.no);
          [this.words(`[${content}]`), ...children].forEach(push);
        }
      } else if (/^\[effects\s*:/.test(content)) {
        const { modifiers } = peelModifiers(content);
        const { value: effects, left } = this.reading(content, line.no, () => this.effects(modifiers[0]?.value ?? '', line.no));
        if (left) push(this.words(left));
        if (!left || effects.length) push({ id: this.context.blockId(), kind: 'effects', effects });
      } else if (content === TOGETHER || looksLikeCommand(content)) {
        this.parseCommand(line, push);
      } else {
        push(this.parseLine(line));
      }
    }
    if (label) blocks.push({ id: this.context.blockId(), kind: 'effects', effects: [], label });
    return blocks;
  }

  private parseCommand(line: Line, push: (block: StudioConversationBlock) => void) {
    if (line.content === TOGETHER) {
      const parts = this.parseParts(line.indent);
      return push({ id: this.context.blockId(), kind: 'together', blocks: parts });
    }
    const [, choosing] = CHOOSE.exec(line.content) ?? [];
    const read = choosing === undefined ? readCommand(line.content) : this.readChoosing(choosing);
    if ('problem' in read) {
      this.problem(line.no, read.problem);
      if (this.context.keepUnread) {
        this.unread.push(line.no);
        push(this.words(line.content));
      }
      return undefined;
    }
    const block = { id: this.context.blockId(), ...read.block } as StudioConversationBlock;
    while (block.kind === 'battle' && this.lines[this.index]?.indent === line.indent && isBattleWord(this.lines[this.index].content)) {
      const word = this.lines[this.index++].content as BattleWord;
      block[BATTLE_WORDS[word]] = this.parseChildren(line.indent);
    }
    while (block.kind === 'choose_pokemon' && this.lines[this.index]?.indent === line.indent && isChooseWord(this.lines[this.index].content)) {
      const word = this.lines[this.index++].content as ChooseWord;
      block[CHOOSE_WORDS[word]] = this.parseChildren(line.indent);
    }
    return push(block);
  }

  /** "Choose a Pokémon" (P1.3): what is said about one that does not fit is a text of this scene */
  private readChoosing(json: string): { block: object } | { problem: string } {
    try {
      const { says, ...rest } = JSON.parse(json || '{}');
      const parsed = CONVERSATION_BLOCK_VALIDATOR.safeParse({ ...rest, id: 'x', kind: 'choose_pokemon', refuse: null });
      if (parsed.success) {
        const { id: _, ...block } = parsed.data;
        return { block: { ...block, refuse: this.context.textId(typeof says === 'string' ? decodeText(says) : '') } };
      }
    } catch {
      // reported below
    }
    return { problem: 'the choice of a Pokémon written as JSON is not valid' };
  }

  /** Parts of “at the same time”: each a step, with its time in brackets at the end */
  private parseParts(parentIndent: number) {
    const times: string[] = [];
    // the time is not part of the step: it is taken away before that is read
    for (let i = this.index; i < this.lines.length && this.lines[i].indent > parentIndent; i++) {
      const [, content, time] = /^(.*\S)\s*\[((?:at|after) [^\]]*)\]$/.exec(this.lines[i].content) ?? [];
      if (this.lines[i].indent === this.lines[this.index].indent) times.push(time ?? '');
      if (content) this.lines[i] = { ...this.lines[i], content };
    }
    const parts = this.parseChildren(parentIndent);
    return parts.map((part, i): StudioConversationBlock => {
      const [, how, amount, , more] = /^(at|after) (-?\d+(?:\.\d+)?)(\s*,\s*([+-]?\d+(?:\.\d+)?))?$/.exec(times[i] ?? '') ?? [];
      if (how === 'at') return { ...part, start: { at: Number(amount) } };
      const other = how && parts[Number(amount) - 1];
      return other ? { ...part, start: { at: Number(more ?? 0), after: other.id } } : part;
    });
  }

  private parseChildren(parentIndent: number) {
    const next = this.lines[this.index];
    if (!next || next.indent <= parentIndent) return [];
    return this.parseList(next.indent);
  }

  private parseBranch(line: Line, conditionText: string): StudioConversationBlock[] {
    const { value: condition, left } = this.reading(`[if ${conditionText}]`, line.no, () => this.condition(conditionText.replace(/:$/, ''), line.no));
    const unread = left ? [this.words(left)] : [];
    const then = this.parseChildren(line.indent);
    let otherwise: StudioConversationBlock[] = [];
    const next = this.lines[this.index];
    if (next && next.indent === line.indent && /^else\b/.test(next.content)) {
      this.index++;
      const rest = next.content.replace(/^else\s*/, '').replace(/:$/, '');
      if (/^if\s/.test(rest)) otherwise = this.parseBranch(next, rest.replace(/^if\s+/, ''));
      else otherwise = this.parseChildren(next.indent);
    }
    return [...unread, { id: this.context.blockId(), kind: 'branch', condition, then, else: otherwise }];
  }

  private parseChoice(indent: number): StudioConversationBlock {
    const options: StudioChoiceOption[] = [];
    let cancel: number | undefined;
    while (this.index < this.lines.length && this.lines[this.index].indent === indent && this.lines[this.index].content.startsWith('>')) {
      const line = this.lines[this.index++];
      const { text, modifiers } = peelModifiers(line.content.slice(1).trim());
      const option: StudioChoiceOption = { text: 0, effects: [], blocks: [] };
      const left = this.readModifiers(modifiers, line.no, ({ key, value }) => {
        if (key === 'if') option.condition = this.wholeCondition(value, line.no);
        else if (key === 'effects') option.effects = this.effects(value, line.no);
        else if (key === 'cancel') cancel = options.length;
        else this.problem(line.no, `[${key}] does not apply to an option`);
      });
      option.text = this.context.textId(decodeText(text + left));
      if (!text) this.problem(line.no, 'an option has no text');
      option.blocks = this.parseChildren(line.indent);
      options.push(option);
    }
    const block: StudioConversationBlock = { id: this.context.blockId(), kind: 'choice', options };
    if (cancel !== undefined) block.cancel = cancel;
    return block;
  }

  /** @returns the modifiers that could not be read, to be put behind the words */
  private readModifiers(modifiers: Modifier[], no: number, read: (modifier: Modifier) => void) {
    return modifiers.map((modifier) => this.reading(` [${modifier.key}${modifier.value ? `: ${modifier.value}` : ''}]`, no, () => read(modifier)).left ?? '').join('');
  }

  private parseLine(line: Line): StudioConversationBlock {
    const { text: body, modifiers } = peelModifiers(line.content);
    const own = OWN_SPEAKER.exec(body);
    const match = own ? null : /^([^:]{1,40}?)\s*(?:\(([a-z0-9_]+)\))?\s*:\s+([\s\S]*)$/.exec(body) ?? /^([^:]{1,40}?)\s*(?:\(([a-z0-9_]+)\))?\s*:$/.exec(body);
    let speaker: StudioConversationSpeaker = { type: 'narrator' };
    let emotion = '';
    let text = body;
    if (own) {
      speaker = { type: 'pokemon', pokemon: own[1] };
      text = own[2];
    }
    if (match && !/[.!?]$/.test(match[1])) {
      const name = match[1].trim();
      emotion = match[2] ?? '';
      text = match[3] ?? '';
      const lower = name.toLowerCase();
      const character = this.characterByName.get(lower);
      if (character) speaker = { type: 'character', character: character.dbSymbol };
      else if (this.context.self !== undefined && lower === this.context.self.toLowerCase()) speaker = { type: 'name', nameText: 0 };
      else if (lower === 'player') speaker = { type: 'player' };
      else if (lower !== 'narrator') speaker = { type: 'name', nameText: (this.context.nameId ?? this.context.textId)(name) };
      if (emotion && speaker.type !== 'character') this.problem(line.no, `only characters have emotions; (${emotion}) ignored`);
      if (speaker.type !== 'character') emotion = '';
    }
    if (!text.trim()) this.problem(line.no, 'a line has no text');
    const block: StudioConversationBlock = { id: this.context.blockId(), kind: 'line', speaker, emotion, text: 0, side: '', effects: [] };
    const left = this.readModifiers(modifiers, line.no, ({ key, value }) => {
      if (key === 'if') block.condition = this.wholeCondition(value, line.no);
      else if (key === 'effects') block.effects = this.effects(value, line.no);
      else if (key === 'side' && (value === 'left' || value === 'right')) block.side = value;
      else this.problem(line.no, `[${key}${value ? `: ${value}` : ''}] does not apply to a line`);
    });
    block.text = this.context.textId(decodeText(text + left));
    return block;
  }

  private labelWord(raw: string, no: number) {
    const word = raw.trim();
    if (word && !/^[a-z0-9_]+$/.test(word)) this.problem(no, `"${word}": labels and outcomes use lowercase letters, digits and _`);
    return word.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  private state(name: string, no: number) {
    const row = this.stateByName.get(name.trim().toLowerCase());
    if (!row) this.problem(no, `nothing in Memory is called "${name.trim()}"`);
    return row;
  }

  /** Half a condition would be another one: when it stays as words, there is none */
  private wholeCondition(text: string, no: number) {
    const before = this.problems.length;
    const condition = this.condition(text, no);
    return this.context.keepUnread && this.problems.length > before ? undefined : condition;
  }

  condition(text: string, no: number): StudioCondition {
    const raw = text.trim();
    if (raw.startsWith('{')) {
      try {
        const parsed = CONDITION_VALIDATOR.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {
        // reported below
      }
      this.problem(no, 'the condition written as JSON is not valid');
      return { all: [] };
    }
    const parts = raw.split(/\s+and\s+/).map((part) => part.trim()).filter(Boolean);
    const leaves: StudioCondition[] = [];
    parts.forEach((part) => {
      const negated = /^not\s+/.test(part);
      const body = part.replace(/^not\s+/, '');
      const match = /^([a-z0-9_.]+)\s*(==|!=|>=|<=|=|>|<)\s*(.+)$/.exec(body);
      const row = this.state(match ? match[1] : body, no);
      if (!row) return;
      const leaf: StudioCondition = row.type === 'situation' ? { kind: 'situation', uid: row.uid } : row.type === 'fact' ? { kind: 'fact', uid: row.uid, ask: 'known' } : match
        ? { kind: 'state', uid: row.uid, op: OP_WORDS[match[2]], value: literal(match[3]) }
        : { kind: 'state', uid: row.uid, op: 'is', value: true };
      leaves.push(negated ? { not: leaf } : leaf);
    });
    return leaves.length === 1 ? leaves[0] : { all: leaves };
  }

  effects(text: string, no: number): StudioEffect[] {
    const raw = text.trim();
    if (raw.startsWith('[')) {
      try {
        const parsed = EFFECT_LIST_VALIDATOR.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {
        // reported below
      }
      this.problem(no, 'the effects written as JSON are not valid');
      return [];
    }
    return raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .flatMap((part): StudioEffect[] => {
        const toggle = /^toggle\s+([a-z0-9_.]+)$/.exec(part);
        if (toggle) {
          const row = this.state(toggle[1], no);
          return row ? [{ kind: 'toggle_state', uid: row.uid }] : [];
        }
        const fact = /^(hear|confirm|refute|tell)\s+([a-z0-9_.]+)$/.exec(part);
        if (fact) {
          const row = this.state(fact[2], no);
          if (row && row.type !== 'fact') this.problem(no, `"${fact[2]}" is not a fact`);
          return row?.type === 'fact' ? [{ kind: 'fact', uid: row.uid, do: fact[1] as StudioFactChange }] : [];
        }
        const match = /^([a-z0-9_.]+)\s*(\+=|-=|\+|-|=)\s*(.+)$/.exec(part);
        if (!match) {
          this.problem(no, `cannot read the effect "${part}"`);
          return [];
        }
        const row = this.state(match[1], no);
        if (!row) return [];
        if (row.type === 'situation') {
          this.problem(no, `"${match[1]}" is a situation: it follows from its When and cannot be changed`);
          return [];
        }
        if (row.type === 'fact') {
          this.problem(no, `"${match[1]}" is a fact: write hear, confirm, refute or tell before its name`);
          return [];
        }
        if (match[2] === '=') return [{ kind: 'set_state', uid: row.uid, value: literal(match[3]) }];
        const amount = Number(match[3]);
        if (!Number.isInteger(amount)) {
          this.problem(no, `"${part}": add or remove a whole number`);
          return [];
        }
        return [{ kind: 'add_state', uid: row.uid, amount: match[2].startsWith('-') ? -amount : amount }];
      });
  }
}

export type ScriptWriterContext = {
  /** default-language text of a text id */
  text: (id: number) => string;
  characterName: (dbSymbol: string) => string;
  stateName: (uid: number) => string | undefined;
};

/** One of the player's own Pokémon says something (P2): “{chosen}: Woof.” */
const OWN_SPEAKER = /^\{(chosen|first|named:\d+)\}\s*:\s*([\s\S]*)$/;
/** A narration that the parser would read as a speaker, a command or a comment */
const looksLikeSyntax = (text: string) =>
  /^[^:]{1,40}?\s*(\([a-z0-9_]+\))?\s*:(\s|$)/.test(text) || OWN_SPEAKER.test(text) || /^(if\s|else\b|end(\s|$)|>|#|->|\[effects|\/\/)/.test(text) || looksLikeCommand(text) || isBattleWord(text) || isChooseWord(text) || text === TOGETHER;
/** Line breaks inside a text are written \n in the script */
const encodeText = (text: string) => text.replace(/\r?\n/g, '\\n');
const decodeText = (text: string) => text.replace(/\\n/g, '\n');

/** Blocks as script text (the reverse of the parser) */
export const conversationToScript = (blocks: StudioConversationBlock[], context: ScriptWriterContext): string => {
  const out: string[] = [];
  const conditionText = (condition: StudioCondition): string => {
    const simple = (c: StudioCondition): string | undefined => {
      if ('not' in c) {
        const inner = simple(c.not);
        return inner && !inner.includes(' ') ? `not ${inner}` : undefined;
      }
      if ('kind' in c && (c.kind === 'situation' || (c.kind === 'fact' && c.ask === 'known'))) return context.stateName(c.uid);
      if ('all' in c || 'any' in c || c.kind !== 'state' || isBandOp(c.op) || c.owner !== undefined || Array.isArray(c.value)) return undefined;
      const name = context.stateName(c.uid);
      if (!name) return undefined;
      if (c.op === 'is') return c.value === true ? name : c.value === false ? `not ${name}` : undefined;
      const symbol = OP_SYMBOLS[c.op];
      return symbol && (typeof c.value !== 'string' || /^[a-z0-9_]+$/i.test(c.value)) ? `${name} ${symbol} ${String(c.value)}` : undefined;
    };
    const parts = 'all' in condition ? condition.all.map(simple) : [simple(condition)];
    if ('all' in condition && condition.all.length === 0) return JSON.stringify(condition);
    return parts.every((p) => p !== undefined) ? parts.join(' and ') : JSON.stringify(condition);
  };
  const effectsText = (effects: StudioEffect[]): string => {
    const parts = effects.map((e) => {
      if (e.kind === 'fact') return e.do === 'learn' || e.who ? undefined : context.stateName(e.uid) && `${e.do} ${context.stateName(e.uid)}`;
      if ((e.kind !== 'set_state' && e.kind !== 'add_state' && e.kind !== 'toggle_state') || e.owner !== undefined) return undefined;
      const name = context.stateName(e.uid);
      if (!name) return undefined;
      if (e.kind === 'toggle_state') return `toggle ${name}`;
      if (e.kind === 'add_state') return `${name} ${e.amount < 0 ? '-' : '+'} ${Math.abs(e.amount)}`;
      return typeof e.value === 'string' && !/^[a-z0-9_]+$/i.test(e.value) ? undefined : `${name} = ${String(e.value)}`;
    });
    return parts.every((p) => p !== undefined) ? parts.join(', ') : JSON.stringify(effects);
  };
  const write = (list: StudioConversationBlock[], indent: string) => {
    list.forEach((block) => {
      if (block.label) out.push(`${indent}#${block.label}`);
      if (isSceneBlock(block)) {
        out.push(`${indent}${writeCommand(block)}`);
        if (block.kind === 'battle')
          (Object.keys(BATTLE_WORDS) as BattleWord[]).forEach((word) => {
            const after = block[BATTLE_WORDS[word]];
            if (!after.length) return;
            out.push(`${indent}${word}`);
            write(after, `${indent}  `);
          });
        return;
      }
      switch (block.kind) {
        case 'choose_pokemon': {
          const { asks, refuse, canCancel, fallen, notLast } = block;
          const says = refuse === null ? '' : encodeText(context.text(refuse));
          out.push(`${indent}[choose pokemon ${JSON.stringify({ asks, ...(says && { says }), ...(!canCancel && { canCancel }), ...(fallen && { fallen }), ...(notLast !== undefined && { notLast }) })}]`);
          (Object.keys(CHOOSE_WORDS) as ChooseWord[]).forEach((word) => {
            const after = block[CHOOSE_WORDS[word]];
            if (!after.length) return;
            out.push(`${indent}${word}`);
            write(after, `${indent}  `);
          });
          break;
        }
        case 'together': {
          out.push(`${indent}${TOGETHER}`);
          block.blocks.forEach((part) => {
            const first = out.length;
            write([{ ...part, label: undefined }], `${indent}  `);
            const { at = 0, after } = part.start ?? {};
            const other = block.blocks.findIndex(({ id }) => id === after);
            const more = at ? `, ${at > 0 ? '+' : ''}${at}` : '';
            const time = other >= 0 ? `after ${other + 1}${more}` : at ? `at ${at}` : '';
            // words that end like a time
            if (out.length > first && (time || /\[(at|after) [^\]]*\]$/.test(out[first]))) out[first] += ` [${time || 'at 0'}]`;
          });
          break;
        }
        case 'line': {
          const { speaker } = block;
          const name =
            speaker.type === 'character'
              ? context.characterName(speaker.character ?? '')
              : speaker.type === 'player'
                ? 'Player'
                : speaker.type === 'name'
                  ? context.text(speaker.nameText ?? 0)
                  : speaker.type === 'pokemon'
                    ? `{${speaker.pokemon ?? 'chosen'}}`
                    : '';
          const text = encodeText(context.text(block.text));
          // narration that would read back as something else is written with an explicit narrator
          const narration = looksLikeSyntax(text) ? `Narrator: ${text}` : text;
          let line = name ? `${indent}${name}${block.emotion ? ` (${block.emotion})` : ''}: ${text}` : `${indent}${narration}`;
          if (block.side) line += ` [side: ${block.side}]`;
          if (block.condition) line += ` [if: ${conditionText(block.condition)}]`;
          if (block.effects.length) line += ` [effects: ${effectsText(block.effects)}]`;
          out.push(line);
          break;
        }
        case 'choice':
          block.options.forEach((option, i) => {
            let line = `${indent}> ${encodeText(context.text(option.text))}`;
            if (option.condition) line += ` [if: ${conditionText(option.condition)}]`;
            if (option.effects.length) line += ` [effects: ${effectsText(option.effects)}]`;
            if (block.cancel === i) line += ' [cancel]';
            out.push(line);
            write(option.blocks, `${indent}  `);
          });
          break;
        case 'branch': {
          out.push(`${indent}if ${conditionText(block.condition)}`);
          write(block.then, `${indent}  `);
          if (block.else.length) {
            out.push(`${indent}else`);
            write(block.else, `${indent}  `);
          }
          break;
        }
        case 'effects':
          if (block.effects.length) out.push(`${indent}[effects: ${effectsText(block.effects)}]`);
          break;
        case 'jump':
          out.push(`${indent}-> ${block.target}`);
          break;
        case 'end':
          out.push(`${indent}end${block.outcome ? ` ${block.outcome}` : ''}`);
          break;
      }
    });
  };
  write(blocks, '');
  return out.join('\n');
};
