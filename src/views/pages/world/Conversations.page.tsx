import React, { useMemo, useRef, useState } from 'react';
import { SUGGESTED_EMOTIONS, type StudioCharacter } from '@modelEntities/character';
import {
  CONVERSATION_VALIDATOR,
  conversationOutcomes,
  walkConversationBlocks,
  type StudioConversation,
  type StudioConversationBlock,
  type StudioConversationBlockKind,
  type StudioConversationSpeaker,
  type StudioLineBlock,
} from '@modelEntities/conversation';
import { ALWAYS, type StudioCondition, type StudioEffect } from '@modelEntities/worldLogic';
import { useDialogueData } from '@hooks/useDialogueData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { CommitInput, TextField, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor } from '@components/worldLogic/EffectEditor';
import { useWorldLogicData, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import { ConversationIds, conversationLabels, createBlock, insertAfter, moveBlock, removeBlock, updateBlock } from '@utils/dialogue/blockTree';
import { conversationProblems, type ConversationProblem } from '@utils/dialogue/conversationProblems';
import { ConversationScriptParser, conversationToScript, type ScriptProblem } from '@utils/dialogue/conversationScript';

const SYMBOL = /^[a-z_][a-z0-9_]*$/;
const KIND_LABELS: Record<StudioConversationBlockKind, string> = { line: 'Line', choice: 'Choice', branch: 'If / else', effects: 'Effects', jump: 'Jump', end: 'End' };
const TEXT_VARIABLES = ['{player}', '{money}', '{state:…}', '{item:…}', '{pokemon:…}', '{character:…}'];

type Ctx = {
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
};

const Conversations = () => {
  const dialogue = useDialogueData();
  const { conversations, characters, selectedConversation, save, remove, select, allocate } = dialogue;
  const [query, setQuery] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [status, setStatus] = useState('');
  const list = useMemo(() => Object.values(conversations).sort((a, b) => `${a.path}/${a.dbSymbol}`.localeCompare(`${b.path}/${b.dbSymbol}`)), [conversations]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? list.filter((c) => words.every((w) => `${c.dbSymbol} ${c.path} ${c.tags.join(' ')} ${c.character}`.toLowerCase().includes(w))) : list;
  }, [list, query]);
  const conversation = conversations[selectedConversation] ?? list[0];

  const create = () => {
    const symbol = newSymbol.trim().toLowerCase();
    if (!SYMBOL.test(symbol)) return setStatus('Type an id first: lowercase letters, digits and _ (e.g. lyra_bridge)');
    if (conversations[symbol]) return setStatus(`${symbol} already exists`);
    const { id, csvFileId } = allocate('conversations', symbol);
    const ids = new ConversationIds(CONVERSATION_VALIDATOR.parse({ klass: 'Conversation', id, dbSymbol: symbol, csvFileId, character: conversation?.character ?? '' }));
    const first = createBlock('line', ids, ids.conversation.character);
    save('conversations', { ...ids.conversation, blocks: [first] }, ids.texts, true);
    setNewSymbol('');
    setStatus(`${symbol} created (texts in dialog file ${csvFileId}). Remember to save.`);
    return undefined;
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 280, borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <input placeholder="Search id, folder, tag or character" aria-label="Search conversations" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input
            placeholder="new id, e.g. lyra_bridge"
            aria-label="New conversation id"
            value={newSymbol}
            style={{ flex: 1 }}
            onChange={(e) => setNewSymbol(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && create()}
          />
          <button className="primary" onClick={create}>
            ＋ New
          </button>
        </div>
        <div className="muted">{status || `${list.length} conversations`}</div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <VirtualList
            items={shown}
            rowHeight={26}
            height="100%"
            getKey={(c) => c.dbSymbol}
            scrollToIndex={shown.findIndex((c) => c.dbSymbol === conversation?.dbSymbol)}
            renderRow={(c) => (
              <div
                role="button"
                onClick={() => select('conversations', c.dbSymbol)}
                style={{
                  cursor: 'pointer',
                  padding: '4px 6px',
                  borderRadius: 6,
                  background: c.dbSymbol === conversation?.dbSymbol ? 'var(--primary-soft)' : undefined,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {c.path && <span className="muted">{c.path}/</span>}
                {c.dbSymbol}
              </div>
            )}
          />
        </div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {conversation ? (
          <ConversationEditor
            key={conversation.dbSymbol}
            conversation={conversation}
            characters={characters}
            dialogue={dialogue}
            onDelete={() => {
              if (window.confirm(`Delete ${conversation.dbSymbol} and its texts? Events that play it will show a problem.`)) remove('conversations', conversation.dbSymbol);
            }}
          />
        ) : (
          <div className="muted" style={{ padding: 12 }}>
            No conversation yet. Type an id on the left and press ＋ New.
          </div>
        )}
      </div>
    </div>
  );
};

type EditorProps = {
  conversation: StudioConversation;
  characters: Record<string, StudioCharacter>;
  dialogue: ReturnType<typeof useDialogueData>;
  onDelete: () => void;
};

const ConversationEditor = ({ conversation, characters, dialogue, onDelete }: EditorProps) => {
  const [tab, setTab] = useState<'outline' | 'script' | 'problems'>('outline');
  const data = useWorldLogicData();
  const [state] = useGlobalState();
  const text = (id: number) => dialogue.text(conversation.csvFileId, id);
  const save = (next: StudioConversation, texts: [number, string][] = []) => dialogue.save('conversations', next, texts);
  const problems = useMemo(
    () => conversationProblems(conversation, characters, (id) => dialogue.text(conversation.csvFileId, id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation, characters, state.projectText, state.textVersion],
  );
  const byBlock = useMemo(() => {
    const map = new Map<string, string[]>();
    problems.forEach((p) => p.blockId && map.set(p.blockId, [...(map.get(p.blockId) ?? []), p.text]));
    return map;
  }, [problems]);
  const characterName = (symbol: string) => {
    const character = characters[symbol];
    const name = character ? dialogue.text(character.csvFileId, 0) : '';
    const unique = name && !/[:()]/.test(name) && Object.values(characters).filter((c) => dialogue.text(c.csvFileId, 0) === name).length === 1;
    return unique ? name : symbol;
  };
  const ctx: Ctx = {
    conversation,
    characters,
    data,
    labels: conversationLabels(conversation.blocks),
    problems: byBlock,
    text,
    setText: (id, value) => dialogue.writeTexts(conversation.csvFileId, [[id, value]]),
    edit: (fn) => {
      const ids = new ConversationIds(conversation);
      const blocks = fn(conversation.blocks, ids);
      save({ ...ids.conversation, blocks }, ids.texts);
    },
    characterName,
  };
  const events = useMemo(
    () =>
      Object.values(state.projectData.events ?? {})
        .filter((e) => Object.values(e.commands).some((c) => c?.type === 'play_conversation' && c.conversation === conversation.dbSymbol))
        .map((e) => e.dbSymbol),
    [state.projectData.events, conversation.dbSymbol],
  );
  const lineCount = useMemo(() => {
    let n = 0;
    walkConversationBlocks(conversation.blocks, (b) => b.kind === 'line' && n++);
    return n;
  }, [conversation.blocks]);

  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>{conversation.dbSymbol}</h3>
        <span className="muted">
          {lineCount} lines · dialog file {conversation.csvFileId}
        </span>
        <label className="muted" title="Inside the conversation, &quot;this character&quot; means this character when the event that plays it is nobody">
          main character{' '}
          <select aria-label="Main character" value={conversation.character} onChange={(e) => save({ ...conversation, character: e.target.value })}>
            <option value="">none</option>
            {Object.keys(characters)
              .sort()
              .map((symbol) => (
                <option key={symbol} value={symbol}>
                  {symbol}
                </option>
              ))}
          </select>
        </label>
        <label className="muted">
          folder{' '}
          <CommitInput
            ariaLabel="Folder"
            value={conversation.path}
            placeholder="verdale/bridge"
            style={{ width: 130 }}
            onCommit={(v) => save({ ...conversation, path: v.trim().toLowerCase().replace(/[^a-z0-9_/]/g, '_').replace(/^\/+|\/+$/g, '') })}
          />
        </label>
        <button className="danger" style={{ marginLeft: 'auto' }} onClick={onDelete}>
          Delete
        </button>
      </div>
      <div style={{ display: 'flex', gap: 2, padding: '4px 12px', borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
        <button className="tab" disabled={tab === 'outline'} onClick={() => setTab('outline')}>
          Outline
        </button>
        <button className="tab" disabled={tab === 'script'} onClick={() => setTab('script')}>
          Script
        </button>
        <button className="tab" disabled={tab === 'problems'} onClick={() => setTab('problems')}>
          {problems.length ? `⚠ Problems (${problems.length})` : 'Problems'}
        </button>
        <span className="muted" style={{ marginLeft: 'auto' }}>
          Outcomes: {conversationOutcomes(conversation).join(', ') || 'none'} · played by: {events.join(', ') || 'no event yet'}
        </span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        {tab === 'outline' && (
          <BlockList blocks={conversation.blocks} ctx={ctx} onAppend={(kind) => ctx.edit((blocks, ids) => [...blocks, createBlock(kind, ids, conversation.character)])} />
        )}
        {tab === 'script' && <ScriptTab ctx={ctx} dialogue={dialogue} onApplied={() => setTab('outline')} />}
        {tab === 'problems' && <ProblemsList problems={problems} />}
      </div>
    </>
  );
};

const ProblemsList = ({ problems }: { problems: ConversationProblem[] }) =>
  problems.length ? (
    <>
      {problems.map((p, i) => (
        <div key={i} className="warn" style={{ margin: '4px 0' }}>
          ⚠ {p.text}
        </div>
      ))}
    </>
  ) : (
    <div className="muted">Nothing wrong found.</div>
  );

const BlockList = ({ blocks, ctx, onAppend, depth = 0 }: { blocks: StudioConversationBlock[]; ctx: Ctx; onAppend: (kind: StudioConversationBlockKind) => void; depth?: number }) => (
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
      {open &&
        (Object.keys(KIND_LABELS) as StudioConversationBlockKind[]).map((kind) => (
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
    </div>
  );
};

const BlockView = ({ block, ctx, first, last, depth }: { block: StudioConversationBlock; ctx: Ctx; first: boolean; last: boolean; depth: number }) => {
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
      <AddBar onAdd={(kind) => ctx.edit((blocks, ids) => insertAfter(blocks, block.id, createBlock(kind, ids, ctx.conversation.character)))} label="＋" />
    </div>
  );
};

type Update = (fn: (b: StudioConversationBlock) => StudioConversationBlock) => void;

const speakerValue = (speaker: StudioConversationSpeaker) => (speaker.type === 'character' ? `c:${speaker.character ?? ''}` : speaker.type);

const BlockHeader = ({ block, ctx, update }: { block: StudioConversationBlock; ctx: Ctx; update: Update }) => {
  switch (block.kind) {
    case 'line': {
      const character = block.speaker.type === 'character' ? ctx.characters[block.speaker.character ?? ''] : undefined;
      const emotions = new Set<string>([...SUGGESTED_EMOTIONS, ...(character?.portraits.map((p) => p.emotion) ?? [])]);
      emotions.delete('neutral');
      return (
        <>
          <select
            aria-label="Speaker"
            value={speakerValue(block.speaker)}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'name') {
                ctx.edit((blocks, ids) =>
                  updateBlock(blocks, block.id, (b) =>
                    b.kind === 'line' ? { ...b, speaker: { type: 'name', nameText: b.speaker.nameText ?? ids.text('Someone') }, emotion: '' } : b,
                  ),
                );
              } else {
                const speaker: StudioConversationSpeaker = value.startsWith('c:') ? { type: 'character', character: value.slice(2) } : { type: value as 'player' | 'narrator' };
                update((b) => (b.kind === 'line' ? { ...b, speaker, emotion: speaker.type === 'character' ? b.emotion : '' } : b));
              }
            }}
          >
            {Object.keys(ctx.characters)
              .sort()
              .map((symbol) => (
                <option key={symbol} value={`c:${symbol}`}>
                  {ctx.characterName(symbol)}
                </option>
              ))}
            {block.speaker.type === 'character' && !ctx.characters[block.speaker.character ?? ''] && (
              <option value={speakerValue(block.speaker)}>{block.speaker.character} (missing)</option>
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
          {block.speaker.type === 'name' && (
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
          <span className="muted">— the event's Conversation node continues on the output of that name</span>
        </>
      );
  }
};

const BlockBody = ({ block, ctx, update, depth }: { block: StudioConversationBlock; ctx: Ctx; update: Update; depth: number }) => {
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
                        ? { ...b, options: b.options.map((o, j) => (j === i ? { ...o, blocks: [...o.blocks, createBlock(kind, ids, ctx.conversation.character)] } : o)) }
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
          </button>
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
                    updateBlock(blocks, block.id, (b) => (b.kind === 'branch' ? { ...b, [side]: [...b[side], createBlock(kind, ids, ctx.conversation.character)] } : b)),
                  )
                }
              />
            </div>
          ))}
        </div>
      );
    case 'effects':
      return <EffectEditor value={block.effects} onChange={(effects) => update((b) => (b.kind === 'effects' ? { ...b, effects } : b))} data={ctx.data} />;
    default:
      return null;
  }
};

const LineMore = ({ block, ctx, update }: { block: StudioLineBlock; ctx: Ctx; update: Update }) => (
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
const MarkerTextArea = ({ value, onCommit }: { value: string; onCommit: (v: string) => void }) => {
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
        placeholder="What is said. {player} shows the player's name."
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

const ScriptTab = ({ ctx, dialogue, onApplied }: { ctx: Ctx; dialogue: ReturnType<typeof useDialogueData>; onApplied: () => void }) => {
  const { conversation } = ctx;
  const writer = () =>
    conversationToScript(conversation.blocks, {
      text: ctx.text,
      characterName: ctx.characterName,
      stateName: (uid) => ctx.data.rows.find((row) => row.entry.uid === uid)?.fullName,
    });
  const [script, setScript] = useState(writer);
  const [problems, setProblems] = useState<ScriptProblem[]>([]);
  const apply = () => {
    const ids = new ConversationIds(conversation);
    // a text already in the file is reused (its translations too); new texts get new ids
    const existing = new Map<string, number>();
    for (let id = 0; id < conversation.nextTextId; id++) {
      const value = ctx.text(id);
      if (value && !existing.has(value)) existing.set(value, id);
    }
    const parser = new ConversationScriptParser({
      characters: Object.values(ctx.characters).map((c) => ({ dbSymbol: c.dbSymbol, name: dialogue.text(c.csvFileId, 0) })),
      states: ctx.data.rows.map((row) => ({ uid: row.entry.uid, fullName: row.fullName, type: row.entry.type })),
      textId: (value) => {
        const found = existing.get(value);
        if (found !== undefined) return found;
        const id = ids.text(value);
        existing.set(value, id);
        return id;
      },
      blockId: () => ids.block(),
    });
    const blocks = parser.parse(script);
    setProblems(parser.problems);
    dialogue.save('conversations', { ...ids.conversation, blocks }, ids.texts);
    if (!parser.problems.length) onApplied();
  };
  return (
    <WorldSection
      title="Script"
      hint='Write or paste dialogue: "Lyra (happy): text", "Player: text", "> option [effects: lyra.trust + 1]" with its lines indented below, "if lyra.trust >= 5" / "else", "end outcome". Apply replaces the outline.'
    >
      <textarea aria-label="Conversation script" rows={22} style={{ fontFamily: 'monospace' }} value={script} onChange={(e) => setScript(e.target.value)} />
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button className="primary" onClick={apply}>
          Apply script
        </button>
        <button onClick={() => setScript(writer())}>Revert to the outline</button>
      </div>
      {problems.map((p, i) => (
        <div key={i} className="warn">
          ⚠ line {p.line}: {p.text}
        </div>
      ))}
      <details style={{ marginTop: 8 }}>
        <summary className="muted">All the script forms</summary>
        <pre className="muted" style={{ whiteSpace: 'pre-wrap' }}>
          {`Lyra (happy): The bridge is fixed, {player}!   a character line (emotion optional)
Player: Finally.                                the player
Guard: Halt!                                    any other speaker name
The wind howls.                                 narration (or "Narrator: ...")
Lyra: Want to cross first?                      the line just above options is the question
> Yes [effects: verdale.bridge.crossed = true]  an option; lines indented below it follow it
  Lyra: After you!
  end crossed                                   end, with an outcome word for the event
> Not yet [if: lyra.trust >= 5] [cancel]        shown only if...; picked when cancelling
if lyra.trust >= 5                              branch; then "else if ..." / "else"
  Lyra: Friends now. [effects: lyra.trust + 1]
else
  Lyra: Strangers.
[effects: verdale.coins + 1, toggle verdale.bell]
#again                                          label of the next block;  -> again  jumps there
Line options: [if: ...] [effects: ...] [side: left|right]. Conditions: name, not name, =, !=, >=, <=, >, <, "and".`}
        </pre>
      </details>
    </WorldSection>
  );
};

export const ConversationsPage = () => (
  <WorldShell>
    <WorldBoundary title="Conversations">
      <Conversations />
    </WorldBoundary>
  </WorldShell>
);
