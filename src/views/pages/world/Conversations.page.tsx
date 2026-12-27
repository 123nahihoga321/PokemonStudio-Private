import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import type { StudioCharacter } from '@modelEntities/character';
import { CONVERSATION_VALIDATOR, conversationOutcomes, walkConversationBlocks, type StudioConversation } from '@modelEntities/conversation';
import { BlockList, newBlock, type OutlineContext } from '@components/dialogue/ConversationOutline';
import { useDialogueData } from '@hooks/useDialogueData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { CommitInput, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { ConversationIds, conversationLabels, createBlock } from '@utils/dialogue/blockTree';
import { conversationProblems, type ConversationProblem } from '@utils/dialogue/conversationProblems';
import { ConversationScriptParser, conversationToScript, type ScriptProblem } from '@utils/dialogue/conversationScript';
import { linesPlaying } from '@utils/lines/lineUsage';

const SYMBOL = /^[a-z_][a-z0-9_]+$/;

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
    if (!SYMBOL.test(symbol)) return setStatus('Type an id first: two or more lowercase letters, digits or _ (e.g. lyra_bridge)');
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
              void askConfirm(`Delete ${conversation.dbSymbol} and its texts? Events that play it will show a problem.`).then((ok) => ok && remove('conversations', conversation.dbSymbol));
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
  const ctx: OutlineContext = {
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
  const lines = useMemo(
    () => linesPlaying(conversation.dbSymbol, [...Object.values(state.projectData.characters ?? {}), ...Object.values(state.projectData.characterTypes ?? {})]),
    [state.projectData.characters, state.projectData.characterTypes, conversation.dbSymbol],
  );
  const playedBy = [...events, ...lines.map(({ speaker, count }) => `${data.speakerName(speaker)} (${count} line${count > 1 ? 's' : ''})`)];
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
          Outcomes: {conversationOutcomes(conversation).join(', ') || 'none'} · played by: {playedBy.join(', ') || 'nothing yet'}
        </span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        {tab === 'outline' && (
          <BlockList blocks={conversation.blocks} ctx={ctx} onAppend={(kind) => ctx.edit((blocks, ids) => [...blocks, newBlock(kind, ids, ctx)])} />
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

const ScriptTab = ({ ctx, dialogue, onApplied }: { ctx: OutlineContext; dialogue: ReturnType<typeof useDialogueData>; onApplied: () => void }) => {
  const { conversation } = ctx;
  const writer = () =>
    conversationToScript(conversation.blocks, {
      text: ctx.text,
      characterName: ctx.characterName,
      stateName: (uid) => ctx.data.row(uid)?.fullName,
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
      states: [...ctx.data.rows, ...ctx.data.situations, ...ctx.data.facts].map((row) => ({ uid: row.entry.uid, fullName: row.fullName, type: row.entry.type })),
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
