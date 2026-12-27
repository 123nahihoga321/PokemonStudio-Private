import React, { useMemo, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import type { StudioCharacter } from '@modelEntities/character';
import { conversationOutcomes, walkConversationBlocks, type StudioConversation } from '@modelEntities/conversation';
import { BlockList, newBlock, type OutlineContext } from '@components/dialogue/ConversationOutline';
import { useDialogueData } from '@hooks/useDialogueData';
import { useGlobalState } from '@src/GlobalStateProvider';
import { CommitInput, VirtualList, WorldBoundary, WorldSection, WorldShell } from '@components/worldLogic/WorldShell';
import { useWorldLogicData, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import { ConversationIds, conversationLabels } from '@utils/dialogue/blockTree';
import { conversationProblems, type ConversationProblem } from '@utils/dialogue/conversationProblems';
import { ConversationScriptParser, conversationToScript, type ScriptProblem } from '@utils/dialogue/conversationScript';
import { SCENE_NAME, toSceneName, useCreateScene } from '@components/dialogue/ScenePick';
import { usePlaceNames } from '@components/memory/UsedBy';
import { USAGE_SOURCES, useOpenUsage, useProjectUsage } from '@hooks/useProjectUsage';
import type { MemoryUse } from '@utils/quests/questUsage';

type Row = { folder: string; count: number } | { scene: StudioConversation };
/** Folders by name, their scenes below them; scenes without a folder first */
const rowsOf = (list: StudioConversation[], closed: Set<string>): Row[] => {
  const folders = new Map<string, StudioConversation[]>();
  list.forEach((scene) => folders.set(scene.path, [...(folders.get(scene.path) ?? []), scene]));
  return [...folders.keys()].sort().flatMap((folder): Row[] => {
    const scenes = folders.get(folder) ?? [];
    return [...(folder ? [{ folder, count: scenes.length }] : []), ...(closed.has(folder) ? [] : scenes.map((scene) => ({ scene })))];
  });
};

const Scenes = () => {
  const dialogue = useDialogueData();
  const createScene = useCreateScene();
  const { byScene } = useProjectUsage();
  const { conversations, characters, selectedConversation, remove, select } = dialogue;
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [status, setStatus] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const list = useMemo(() => Object.values(conversations).sort((a, b) => `${a.path}/${a.dbSymbol}`.localeCompare(`${b.path}/${b.dbSymbol}`)), [conversations]);
  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? rowsOf(list.filter((c) => words.every((w) => `${c.dbSymbol} ${c.path} ${c.tags.join(' ')} ${c.character}`.toLowerCase().includes(w))), new Set()) : rowsOf(list, closed);
  }, [list, query, closed]);
  const conversation = conversations[selectedConversation] ?? list[0];

  const create = () => {
    const name = toSceneName(newName);
    if (!SCENE_NAME.test(name)) return setStatus('Type a name first: two letters or more, e.g. lyra_bridge');
    if (conversations[name]) return setStatus(`${name} already exists`);
    createScene(name, conversation?.character ?? '', true);
    setNewName('');
    return setStatus(`${name} is made. Remember to save.`);
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 260, borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <input placeholder="Search name, folder, tag or character" aria-label="Search scenes" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input
            placeholder="new scene, e.g. lyra_bridge"
            aria-label="Name of a new scene"
            value={newName}
            style={{ flex: 1 }}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && create()}
          />
          <button className="primary" onClick={create}>
            ＋ New
          </button>
        </div>
        <div className="muted">{status || `${list.length} scene${list.length === 1 ? '' : 's'}`}</div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <VirtualList
            items={rows}
            rowHeight={26}
            height="100%"
            getKey={(row) => ('scene' in row ? row.scene.dbSymbol : `${row.folder}/`)}
            scrollToIndex={rows.findIndex((row) => 'scene' in row && row.scene.dbSymbol === conversation?.dbSymbol)}
            renderRow={(row) =>
              'folder' in row ? (
                <div
                  role="button"
                  aria-expanded={!closed.has(row.folder)}
                  className="muted"
                  style={{ ...ROW, fontWeight: 600 }}
                  onClick={() => setClosed((current) => new Set(current.has(row.folder) ? [...current].filter((folder) => folder !== row.folder) : [...current, row.folder]))}
                >
                  {closed.has(row.folder) && !query ? '▸' : '▾'} {row.folder} <span style={{ fontWeight: 400 }}>({row.count})</span>
                </div>
              ) : (
                <div
                  role="button"
                  onClick={() => select('conversations', row.scene.dbSymbol)}
                  style={{ ...ROW, paddingLeft: row.scene.path ? 20 : 6, background: row.scene.dbSymbol === conversation?.dbSymbol ? 'var(--primary-soft)' : undefined }}
                >
                  {row.scene.dbSymbol}
                  {!byScene.has(row.scene.dbSymbol) && (
                    <span className="muted" title="No line, scene, situation or event plays it yet">
                      {' '}
                      · unused
                    </span>
                  )}
                </div>
              )
            }
          />
        </div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {conversation ? (
          <SceneEditor
            key={conversation.dbSymbol}
            conversation={conversation}
            characters={characters}
            dialogue={dialogue}
            uses={byScene.get(conversation.dbSymbol) ?? NO_USES}
            onDelete={() => {
              const count = byScene.get(conversation.dbSymbol)?.length ?? 0;
              void askConfirm(`Delete ${conversation.dbSymbol} and its words?${count ? ` It is played in ${count} place${count === 1 ? '' : 's'}: nothing happens there then.` : ''}`).then((ok) => ok && remove('conversations', conversation.dbSymbol));
            }}
          />
        ) : (
          <div className="muted" style={{ padding: 12, maxWidth: 520 }}>
            No scene yet. A scene is a talk with choices, or a moment of the story: words, a dark screen, a battle, another place. Write one inside a line (“Then play”), or here when several
            lines, a situation or another scene play it.
          </div>
        )}
      </div>
    </div>
  );
};
const ROW: React.CSSProperties = { cursor: 'pointer', padding: '4px 6px', borderRadius: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const NO_USES: MemoryUse[] = [];

type EditorProps = {
  conversation: StudioConversation;
  characters: Record<string, StudioCharacter>;
  dialogue: ReturnType<typeof useDialogueData>;
  uses: MemoryUse[];
  onDelete: () => void;
};

const SceneEditor = ({ conversation, characters, dialogue, uses, onDelete }: EditorProps) => {
  const [tab, setTab] = useState<'outline' | 'script' | 'used' | 'problems'>('outline');
  const data = useWorldLogicData();
  const [state] = useGlobalState();
  const text = (id: number) => dialogue.text(conversation.csvFileId, id);
  const save = (next: StudioConversation, texts: [number, string][] = []) => dialogue.save('conversations', next, texts);
  const problems = useMemo(
    () => conversationProblems(conversation, characters, (id) => dialogue.text(conversation.csvFileId, id), state.projectData),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation, characters, state.projectData, state.projectText, state.textVersion],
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
        <label className="muted" title="Inside the scene, &quot;this person&quot; is this character when nobody is talking (a situation plays it)">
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
        <button className="tab" disabled={tab === 'used'} onClick={() => setTab('used')}>
          Used by ({uses.length})
        </button>
        <button className="tab" disabled={tab === 'problems'} onClick={() => setTab('problems')}>
          {problems.length ? `⚠ Problems (${problems.length})` : 'Problems'}
        </button>
        {conversationOutcomes(conversation).length > 0 && (
          <span className="muted" style={{ marginLeft: 'auto' }}>
            Outcomes: {conversationOutcomes(conversation).join(', ')}
          </span>
        )}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        {tab === 'outline' && (
          <BlockList blocks={conversation.blocks} ctx={ctx} onAppend={(kind) => ctx.edit((blocks, ids) => [...blocks, newBlock(kind, ids, ctx)])} />
        )}
        {tab === 'script' && <ScriptTab ctx={ctx} dialogue={dialogue} onApplied={() => setTab('outline')} />}
        {tab === 'used' && <PlayedBy uses={uses} data={data} />}
        {tab === 'problems' && <ProblemsList problems={problems} />}
      </div>
    </>
  );
};

/** Who plays the scene, one click away */
const PlayedBy = ({ uses, data }: { uses: MemoryUse[]; data: WorldLogicData }) => {
  const open = useOpenUsage();
  const placeName = usePlaceNames(data);
  if (!uses.length) return <div className="muted">Nothing plays it yet. A line can (“Then play”), another scene (“Play a scene”), or a situation in Memory.</div>;
  return (
    <>
      {uses.map((use) => (
        <div key={[use.source, use.name, use.line, use.node, use.thing, use.uid].join('|')} style={{ margin: '4px 0' }}>
          <button type="button" style={{ textAlign: 'left' }} onClick={() => open(use)}>
            {placeName(use)}
          </button>{' '}
          <span className="muted">{USAGE_SOURCES[use.source].title}</span>
        </div>
      ))}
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
      hint='Write or paste dialogue: "Lyra (happy): text", "Player: text", "> option [effects: lyra.trust + 1]" with its lines indented below, "if lyra.trust >= 5" / "else", "[wait 1]", "[battle vex]", "end outcome". Apply replaces the outline.'
    >
      <textarea aria-label="Scene script" rows={22} style={{ fontFamily: 'monospace' }} value={script} onChange={(e) => setScript(e.target.value)} />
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
[wait 1]   [sound knock]   [music sad, volume 80]   [stop music, 2 s]   [map music]   [cry pikachu]
[screen dark, 0.5 s]   [screen normal]   [screen shake 5, go on]   [picture letter]   [picture away]
[bubble lyra love]   [bubble player interrogation]   [go to 12 7 8 up]   [play another_scene]
[battle vex, may lose]   [battle wild gastly 12, no escape]
won                                             what follows it, indented below "won", "lost" or "away"
  Vex: Not bad.
Line options: [if: ...] [effects: ...] [side: left|right]. Conditions: name, not name, =, !=, >=, <=, >, <, "and".`}
        </pre>
      </details>
    </WorldSection>
  );
};

/** World › Scenes ("Conversations" until H4.4) */
export const ScenesPage = () => (
  <WorldShell>
    <WorldBoundary title="Scenes">
      <Scenes />
    </WorldBoundary>
  </WorldShell>
);
