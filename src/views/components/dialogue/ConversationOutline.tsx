import React, { useRef, useState } from 'react';
import { SUGGESTED_EMOTIONS, type StudioCharacter } from '@modelEntities/character';
import {
  BLOCK_ROLES,
  type StudioConversation,
  type StudioConversationBlock,
  type StudioConversationBlockKind,
  type StudioConversationSpeaker,
  type StudioLineBlock,
} from '@modelEntities/conversation';
import { ALWAYS, type StudioCondition, type StudioEffect } from '@modelEntities/worldLogic';
import { CommitInput, TextField } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor } from '@components/worldLogic/EffectEditor';
import { tellingOption } from '@components/worldLogic/FactFields';
import { StatePicker } from '@components/worldLogic/StatePicker';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import { ConversationIds, createBlock, insertAfter, moveBlock, removeBlock, updateBlock } from '@utils/dialogue/blockTree';
import { BattleForm, battleOutcomes, BubbleForm, GoToForm, PictureForm, SceneForm, ScreenForm, Seconds, SoundForm } from './SceneBlocks';

// The outline of a scene: its blocks as cards. Used by World › Scenes and by scenes written inside a line.

const KIND_LABELS: Record<StudioConversationBlockKind, string> = {
  line: 'Line', choice: 'Choice',
  wait: 'Wait', bubble: 'Bubble', sound: 'Sound', screen: 'Screen', picture: 'Picture',
  effects: 'Effects', go_to: 'Go to', battle: 'Battle',
  branch: 'If / else', scene: 'Play a scene', jump: 'Jump', end: 'End',
};
const KIND_GROUPS: [(typeof BLOCK_ROLES)[StudioConversationBlockKind], string][] = [['say', 'Say'], ['show', 'Show'], ['change', 'Change the world'], ['flow', 'Order']];
const TEXT_VARIABLES = ['{player}', '{money}', '{state:…}', '{item:…}', '{pokemon:…}', '{character:…}'];

export type OutlineContext = {
  conversation: StudioConversation;
  characters: Record<string, StudioCharacter>;
  data: WorldLogicData;
  labels: string[];
  problems: Map<string, string[]>;
  text: (id: number) => string;
  setText: (id: number, value: string) => void;
  /** change blocks; `ids` hands out new text/block ids */
  edit: (fn: (blocks: StudioConversationBlock[], ids: ConversationIds) => StudioConversationBlock[]) => void;
  characterName: (symbol: string) => string;
  /** name of the background type whose line this scene is in (its own name is text 0 of the file) */
  selfName?: string;
};

export const BlockList = ({ blocks, ctx, onAppend, depth = 0 }: { blocks: StudioConversationBlock[]; ctx: OutlineContext; onAppend: (kind: StudioConversationBlockKind) => void; depth?: number }) => (
  <div>
    {blocks.map((block, index) => (
      <BlockView key={block.id} block={block} ctx={ctx} first={index === 0} last={index === blocks.length - 1} depth={depth} />
    ))}
    <AddBar onAdd={onAppend} label={blocks.length ? '＋' : '＋ Add'} />
  </div>
);

const AddBar = ({ onAdd, label }: { onAdd: (kind: StudioConversationBlockKind) => void; label: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ display: 'flex', gap: 4, margin: '4px 0', alignItems: 'center' }}>
      <button title="Add a block here" onClick={() => setOpen(!open)}>
        {open ? '×' : label}
      </button>
      {open && (
        <div role="menu" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
          {KIND_GROUPS.map(([role, title]) => (
            <span key={role} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              <span className="muted">{title}</span>
              {(Object.keys(KIND_LABELS) as StudioConversationBlockKind[])
                .filter((kind) => BLOCK_ROLES[kind] === role)
                .map((kind) => (
                  <button
                    key={kind}
                    onClick={() => {
                      onAdd(kind);
                      setOpen(false);
                    }}
                  >
                    {KIND_LABELS[kind]}
                  </button>
                ))}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

const BlockView = ({ block, ctx, first, last, depth }: { block: StudioConversationBlock; ctx: OutlineContext; first: boolean; last: boolean; depth: number }) => {
  const [more, setMore] = useState(false);
  const update = (fn: (b: StudioConversationBlock) => StudioConversationBlock) => ctx.edit((blocks) => updateBlock(blocks, block.id, fn));
  const problems = ctx.problems.get(block.id) ?? [];
  const tools = (
    <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
      <button title="Move up" disabled={first} onClick={() => ctx.edit((blocks) => moveBlock(blocks, block.id, -1))}>
        ↑
      </button>
      <button title="Move down" disabled={last} onClick={() => ctx.edit((blocks) => moveBlock(blocks, block.id, 1))}>
        ↓
      </button>
      <button title="Label, condition, effects…" onClick={() => setMore(!more)}>
        {more ? 'Less' : '⋯'}
      </button>
      <button className="danger" title="Delete this block" onClick={() => ctx.edit((blocks) => removeBlock(blocks, block.id))}>
        ✕
      </button>
    </span>
  );
  return (
    <div style={{ background: depth % 2 ? 'var(--card)' : 'var(--panel)', borderRadius: 8, padding: 8, margin: '6px 0' }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {block.label && <code title="Label (jumps go here)">#{block.label}</code>}
        <BlockHeader block={block} ctx={ctx} update={update} />
        {tools}
      </div>
      <BlockBody block={block} ctx={ctx} update={update} depth={depth} />
      {more && (
        <div style={{ marginTop: 6, borderTop: '1px solid var(--line)', paddingTop: 6 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="muted">Label</span>
            <CommitInput
              ariaLabel="Label"
              value={block.label ?? ''}
              placeholder="e.g. again"
              style={{ width: 140 }}
              onCommit={(v) => {
                const label = v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
                update((b) => ({ ...b, label: label || undefined }));
              }}
            />
          </label>
          {block.kind === 'line' && <LineMore block={block} ctx={ctx} update={update} />}
        </div>
      )}
      {problems.map((p) => (
        <div key={p} className="warn">
          ⚠ {p}
        </div>
      ))}
      <AddBar onAdd={(kind) => ctx.edit((blocks, ids) => insertAfter(blocks, block.id, newBlock(kind, ids, ctx)))} label="＋" />
    </div>
  );
};

type Update = (fn: (b: StudioConversationBlock) => StudioConversationBlock) => void;

const SELF: StudioConversationSpeaker = { type: 'name', nameText: 0 };
const speakerValue = (speaker: StudioConversationSpeaker, ctx: OutlineContext) =>
  speaker.type === 'character' ? `c:${speaker.character ?? ''}` : speaker.type === 'name' && speaker.nameText === 0 && ctx.selfName !== undefined ? 'self' : speaker.type;

/** A new block; inside a background type's line, new lines are said by that person */
export const newBlock = (kind: StudioConversationBlockKind, ids: ConversationIds, ctx: OutlineContext): StudioConversationBlock => {
  const block = createBlock(kind, ids, ctx.conversation.character);
  return block.kind === 'line' && ctx.selfName !== undefined ? { ...block, speaker: SELF } : block;
};

const BlockHeader = ({ block, ctx, update }: { block: StudioConversationBlock; ctx: OutlineContext; update: Update }) => {
  const { data } = ctx;
  /** changes fields of this block, which keeps its kind */
  const set = (patch: object) => update((b) => ({ ...b, ...patch }) as StudioConversationBlock);
  switch (block.kind) {
    case 'wait':
      return (
        <>
          <strong>Wait</strong> <Seconds label="Seconds" value={block.seconds} onChange={(seconds) => set({ seconds })} />
        </>
      );
    case 'sound':
      return <SoundForm block={block} set={set} data={data} />;
    case 'screen':
      return <ScreenForm block={block} set={set} data={data} />;
    case 'bubble':
      return <BubbleForm block={block} set={set} data={data} />;
    case 'picture':
      return <PictureForm block={block} set={set} data={data} />;
    case 'go_to':
      return <GoToForm block={block} set={set} data={data} />;
    case 'battle':
      return <BattleForm block={block} set={set} data={data} />;
    case 'scene':
      return <SceneForm value={block.scene} own={ctx.conversation.dbSymbol} onChange={(scene) => set({ scene })} data={data} character={ctx.conversation.character} />;
    case 'line': {
      const character = block.speaker.type === 'character' ? ctx.characters[block.speaker.character ?? ''] : undefined;
      const emotions = new Set<string>([...SUGGESTED_EMOTIONS, ...(character?.portraits.map((p) => p.emotion) ?? [])]);
      emotions.delete('neutral');
      return (
        <>
          <select
            aria-label="Speaker"
            value={speakerValue(block.speaker, ctx)}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'name') {
                ctx.edit((blocks, ids) =>
                  updateBlock(blocks, block.id, (b) =>
                    b.kind === 'line'
                      ? { ...b, speaker: { type: 'name', nameText: b.speaker.nameText && ctx.selfName === undefined ? b.speaker.nameText : ids.text('Someone') }, emotion: '' }
                      : b,
                  ),
                );
              } else if (value === 'self') {
                update((b) => (b.kind === 'line' ? { ...b, speaker: SELF, emotion: '' } : b));
              } else {
                const speaker: StudioConversationSpeaker = value.startsWith('c:') ? { type: 'character', character: value.slice(2) } : { type: value as 'player' | 'narrator' };
                update((b) => (b.kind === 'line' ? { ...b, speaker, emotion: speaker.type === 'character' ? b.emotion : '' } : b));
              }
            }}
          >
            {ctx.selfName !== undefined && <option value="self">{ctx.selfName || 'This person'}</option>}
            {Object.keys(ctx.characters)
              .sort()
              .map((symbol) => (
                <option key={symbol} value={`c:${symbol}`}>
                  {ctx.characterName(symbol)}
                </option>
              ))}
            {block.speaker.type === 'character' && !ctx.characters[block.speaker.character ?? ''] && (
              <option value={speakerValue(block.speaker, ctx)}>{block.speaker.character} (missing)</option>
            )}
            <option value="player">Player</option>
            <option value="narrator">Narrator</option>
            <option value="name">Other name…</option>
          </select>
          {block.speaker.type === 'character' && (
            <select aria-label="Emotion" value={block.emotion} onChange={(e) => update((b) => (b.kind === 'line' ? { ...b, emotion: e.target.value } : b))}>
              <option value="">neutral</option>
              {[...emotions].sort().map((emotion) => (
                <option key={emotion} value={emotion}>
                  {emotion}
                  {character && !character.portraits.some((p) => p.emotion === emotion) ? ' (no portrait)' : ''}
                </option>
              ))}
            </select>
          )}
          {speakerValue(block.speaker, ctx) === 'name' && (
            <TextField value={ctx.text(block.speaker.nameText ?? 0)} placeholder="Speaker name" onCommit={(v) => ctx.setText(block.speaker.nameText ?? 0, v)} style={{ width: 140 }} />
          )}
          {block.condition && <span className="muted">only if {describeCondition(block.condition, ctx.data)}</span>}
          {block.effects.length > 0 && <span className="muted">then {block.effects.map((e) => describeEffect(e, ctx.data)).join(', ')}</span>}
        </>
      );
    }
    case 'choice':
      return <strong>Choice</strong>;
    case 'branch':
      return <strong>If {describeCondition(block.condition, ctx.data)}</strong>;
    case 'effects':
      return <strong>Effects</strong>;
    case 'jump':
      return (
        <>
          <strong>Jump to</strong>
          <select aria-label="Jump target" value={block.target} onChange={(e) => update((b) => (b.kind === 'jump' ? { ...b, target: e.target.value } : b))}>
            <option value="">(pick a label)</option>
            {ctx.labels.map((label) => (
              <option key={label} value={label}>
                #{label}
              </option>
            ))}
            {block.target && !ctx.labels.includes(block.target) && <option value={block.target}>#{block.target} (missing)</option>}
          </select>
        </>
      );
    case 'end':
      return (
        <>
          <strong>End</strong>
          <span className="muted">with outcome</span>
          <CommitInput
            ariaLabel="Outcome"
            value={block.outcome}
            placeholder="none (just ends)"
            style={{ width: 140 }}
            onCommit={(v) => update((b) => (b.kind === 'end' ? { ...b, outcome: v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') } : b))}
          />
          <span className="muted">— nothing after it is played</span>
        </>
      );
  }
};

const BlockBody = ({ block, ctx, update, depth }: { block: StudioConversationBlock; ctx: OutlineContext; update: Update; depth: number }) => {
  switch (block.kind) {
    case 'line':
      return <MarkerTextArea value={ctx.text(block.text)} onCommit={(v) => ctx.setText(block.text, v)} />;
    case 'choice':
      return (
        <div style={{ marginTop: 4 }}>
          <div className="muted">The line just above is the question. Options are shown in this order; hidden ones are skipped.</div>
          {block.options.map((option, i) => (
            <div key={option.text} style={{ marginTop: 6, paddingLeft: 10, borderLeft: '2px solid var(--primary)' }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="muted">&gt;</span>
                <TextField value={ctx.text(option.text)} placeholder="Option text" onCommit={(v) => ctx.setText(option.text, v)} style={{ width: 220 }} />
                <label className="muted" title="Picked when the player presses cancel">
                  <input
                    type="radio"
                    checked={block.cancel === i}
                    onChange={() => update((b) => (b.kind === 'choice' ? { ...b, cancel: i } : b))}
                    onClick={() => block.cancel === i && update((b) => (b.kind === 'choice' ? { ...b, cancel: undefined } : b))}
                  />{' '}
                  cancel
                </label>
                <OptionLogic
                  condition={option.condition}
                  effects={option.effects}
                  data={ctx.data}
                  onChange={(condition, effects) =>
                    update((b) => (b.kind === 'choice' ? { ...b, options: b.options.map((o, j) => (j === i ? { ...o, condition, effects } : o)) } : b))
                  }
                />
                <button
                  title="Remove option"
                  disabled={block.options.length <= 1}
                  onClick={() =>
                    update((b) =>
                      b.kind === 'choice'
                        ? { ...b, options: b.options.filter((_, j) => j !== i), cancel: b.cancel === i ? undefined : b.cancel !== undefined && b.cancel > i ? b.cancel - 1 : b.cancel }
                        : b,
                    )
                  }
                >
                  ✕
                </button>
              </div>
              <BlockList
                blocks={option.blocks}
                ctx={ctx}
                depth={depth + 1}
                onAppend={(kind) =>
                  ctx.edit((blocks, ids) =>
                    updateBlock(blocks, block.id, (b) =>
                      b.kind === 'choice'
                        ? { ...b, options: b.options.map((o, j) => (j === i ? { ...o, blocks: [...o.blocks, newBlock(kind, ids, ctx)] } : o)) }
                        : b,
                    ),
                  )
                }
              />
            </div>
          ))}
          <button
            style={{ marginTop: 6 }}
            onClick={() =>
              ctx.edit((blocks, ids) =>
                updateBlock(blocks, block.id, (b) => (b.kind === 'choice' ? { ...b, options: [...b.options, { text: ids.text(''), effects: [], blocks: [] }] } : b)),
              )
            }
          >
            ＋ Option
          </button>{' '}
          <TellFact ctx={ctx} onPick={(uid, name) => ctx.edit((blocks, ids) => updateBlock(blocks, block.id, (b) => (b.kind === 'choice' ? { ...b, options: [...b.options, { text: ids.text(name), ...tellingOption(uid), blocks: [] }] } : b)))} />
        </div>
      );
    case 'branch':
      return (
        <div style={{ marginTop: 4 }}>
          <Collapsible title="Edit condition">
            <ConditionEditor value={block.condition} onChange={(condition) => update((b) => (b.kind === 'branch' ? { ...b, condition } : b))} data={ctx.data} />
          </Collapsible>
          {(['then', 'else'] as const).map((side) => (
            <div key={side} style={{ marginTop: 6, paddingLeft: 10, borderLeft: `2px solid ${side === 'then' ? 'var(--primary)' : 'var(--line)'}` }}>
              <div className="muted">{side === 'then' ? 'Then' : 'Else'}</div>
              <BlockList
                blocks={block[side]}
                ctx={ctx}
                depth={depth + 1}
                onAppend={(kind) =>
                  ctx.edit((blocks, ids) =>
                    updateBlock(blocks, block.id, (b) => (b.kind === 'branch' ? { ...b, [side]: [...b[side], newBlock(kind, ids, ctx)] } : b)),
                  )
                }
              />
            </div>
          ))}
        </div>
      );
    case 'battle':
      return (
        <div style={{ marginTop: 4 }}>
          {battleOutcomes(block).map(({ key, title, hint }) => (
            <div key={key} aria-label={title} style={{ marginTop: 6, paddingLeft: 10, borderLeft: `2px solid ${key === 'win' ? 'var(--primary)' : 'var(--line)'}` }}>
              <div className="muted">{title}</div>
              <BlockList
                blocks={block[key]}
                ctx={ctx}
                depth={depth + 1}
                onAppend={(kind) => ctx.edit((blocks, ids) => updateBlock(blocks, block.id, (b) => (b.kind === 'battle' ? { ...b, [key]: [...b[key], newBlock(kind, ids, ctx)] } : b)))}
              />
              {hint && !healsIn(block[key]) && <div className="muted">ℹ {hint}</div>}
            </div>
          ))}
          {!block.canLose && <div className="muted" style={{ marginTop: 6 }}>After a loss the player wakes up where they healed last, and nothing more of this scene happens.</div>}
        </div>
      );
    case 'effects':
      return <EffectEditor value={block.effects} onChange={(effects) => update((b) => (b.kind === 'effects' ? { ...b, effects } : b))} data={ctx.data} />;
    default:
      return null;
  }
};

const healsIn = (blocks: StudioConversationBlock[]) => blocks.some((block) => (block.kind === 'effects' || block.kind === 'line') && block.effects.some((effect) => effect.kind === 'heal_party'));

const LineMore = ({ block, ctx, update }: { block: StudioLineBlock; ctx: OutlineContext; update: Update }) => (
  <>
    {block.speaker.type === 'character' && (
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}>
        <span className="muted">Portrait side</span>
        <select aria-label="Portrait side" value={block.side} onChange={(e) => update((b) => (b.kind === 'line' ? { ...b, side: e.target.value as '' | 'left' | 'right' } : b))}>
          <option value="">the portrait's own</option>
          <option value="left">left</option>
          <option value="right">right</option>
        </select>
      </label>
    )}
    <div style={{ marginTop: 6 }}>
      <OptionLogic
        condition={block.condition}
        effects={block.effects}
        data={ctx.data}
        conditionHint="The line is skipped when this is false."
        onChange={(condition, effects) => update((b) => (b.kind === 'line' ? { ...b, condition, effects } : b))}
      />
    </div>
  </>
);

/** An option that tells a fact: offered once the player knows it, until this person was told. Its When and Effects are ordinary ones */
const TellFact = ({ ctx, onPick }: { ctx: OutlineContext; onPick: (uid: number, name: string) => void }) => {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" title="Offered once the player knows it, until they told it here" onClick={() => setOpen(true)}>
        ＋ Option: tell a fact
      </button>
    );
  return (
    <span aria-label="Tell a fact" style={{ display: 'inline-flex', gap: 4 }}>
      <StatePicker
        rows={ctx.data.facts}
        types={['fact']}
        value={undefined}
        onChange={(uid, entry) => {
          onPick(uid, entry.label || entry.key);
          setOpen(false);
        }}
      />
      <button type="button" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </span>
  );
};

/** "When…" and "Effects…" of an option or a line */
const OptionLogic = ({
  condition,
  effects,
  data,
  onChange,
  conditionHint = 'The option is hidden when this is false.',
}: {
  condition: StudioCondition | undefined;
  effects: StudioEffect[];
  data: WorldLogicData;
  onChange: (condition: StudioCondition | undefined, effects: StudioEffect[]) => void;
  conditionHint?: string;
}) => {
  const [open, setOpen] = useState<'when' | 'effects' | undefined>();
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <button onClick={() => setOpen(open === 'when' ? undefined : 'when')}>{condition ? `When: ${describeCondition(condition, data)}` : '＋ When'}</button>
        <button onClick={() => setOpen(open === 'effects' ? undefined : 'effects')}>{effects.length ? `Effects (${effects.length})` : '＋ Effects'}</button>
      </span>
      {open === 'when' && (
        <div>
          <div className="muted">{conditionHint}</div>
          <ConditionEditor value={condition ?? ALWAYS} onChange={(c) => onChange(c, effects)} data={data} />
          {condition && <button onClick={() => onChange(undefined, effects)}>Always (remove the condition)</button>}
        </div>
      )}
      {open === 'effects' && <EffectEditor value={effects} onChange={(e) => onChange(condition, e)} data={data} />}
    </span>
  );
};

const Collapsible = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(!open)}>{open ? 'Close' : title}</button>
      {open && <div style={{ marginTop: 4 }}>{children}</div>}
    </div>
  );
};

/** Line text with buttons that insert PSDK text markers and variables at the cursor */
export const MarkerTextArea = ({ value, onCommit, placeholder = "What is said. {player} shows the player's name." }: { value: string; onCommit: (v: string) => void; placeholder?: string }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const current = draft ?? value;
  const wrap = (before: string, after = '') => {
    const area = ref.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const next = current.slice(0, start) + before + current.slice(start, end) + after + current.slice(end);
    setDraft(next);
    requestAnimationFrame(() => area.setSelectionRange(start + before.length, end + before.length));
  };
  const keep = (e: React.MouseEvent) => e.preventDefault(); // the text keeps its focus and selection
  return (
    <div style={{ marginTop: 4 }}>
      <textarea
        ref={ref}
        aria-label="Line text"
        rows={2}
        placeholder={placeholder}
        value={current}
        onFocus={() => setFocused(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setFocused(false);
          if (draft !== null && draft !== value) onCommit(draft);
          setDraft(null);
        }}
      />
      {focused && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
          <button onMouseDown={keep} onClick={() => wrap('\\s[b]', '\\s[r]')} title="Bold">
            <b>B</b>
          </button>
          <button onMouseDown={keep} onClick={() => wrap('\\s[i]', '\\s[r]')} title="Italic">
            <i>I</i>
          </button>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} onMouseDown={keep} onClick={() => wrap(`\\c[${n}]`, '\\c[0]')} title={`Colour ${n}`}>
              c{n}
            </button>
          ))}
          <button onMouseDown={keep} onClick={() => wrap('[WAIT 30]')} title="Pause half a second">
            pause
          </button>
          <button onMouseDown={keep} onClick={() => wrap('\\spd[1]', '\\spd[0]')} title="Slow text">
            slow
          </button>
          {TEXT_VARIABLES.map((variable) => (
            <button key={variable} onMouseDown={keep} onClick={() => wrap(variable)} title="Replaced in the game">
              {variable}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
