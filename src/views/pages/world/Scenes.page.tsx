import React, { useEffect, useMemo, useRef, useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import type { StudioCharacter } from '@modelEntities/character';
import { conversationOutcomes, walkConversationBlocks, type StudioConversation } from '@modelEntities/conversation';
import { PlayScene } from '@components/dialogue/PlayScene';
import { StartsOfScene } from '@components/dialogue/SceneStarts';
import { ScenePage } from '@components/dialogue/ScenePage';
import { useGraphKeys } from '@components/graph/graphKeys';
import { useGraphMenu } from '@components/graph/GraphMenu';
import type { SceneActions } from '@hooks/useSceneEditing';
import { useScenePlay } from '@hooks/useScenePlay';
import { useStage } from '@hooks/useStage';
import { useNamedScene } from '@hooks/useSceneSource';
import { useDialogueData } from '@hooks/useDialogueData';
import { CommitInput, VirtualList, WorldBoundary, WorldShell } from '@components/worldLogic/WorldShell';
import { useWorldLogicData, type WorldLogicData } from '@components/worldLogic/worldLogicData';
import type { ConversationProblem } from '@utils/dialogue/conversationProblems';
import { SCENE_NAME, toSceneName, useCreateScene } from '@components/dialogue/ScenePick';
import { usePlaceNames } from '@components/memory/UsedBy';
import { USAGE_SOURCES, useOpenRequest, useOpenUsage, useProjectUsage } from '@hooks/useProjectUsage';
import { useGlobalState } from '@src/GlobalStateProvider';
import { ownStarts } from '@utils/memory/sceneStarts';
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

/** Most scenes, and most places that play one, a question names */
const NAMED = 4;
/** Asks once, says who still plays them, and deletes them with their words (P2) */
const useDeleteScenes = () => {
  const [{ projectData }] = useGlobalState();
  const { removeScenes } = useDialogueData();
  const { byScene, byUid } = useProjectUsage();
  const placeName = usePlaceNames(useWorldLogicData());
  return async (names: string[]) => {
    if (!names.length) return false;
    const starts = ownStarts(projectData.worldStates, names, (uid) => !!byUid.get(uid)?.length);
    // those that go along do not count
    const playedBy = (name: string) => (byScene.get(name) ?? []).filter(({ source, name: by, uid }) => !(source === 'conversation' && names.includes(by)) && !(source === 'memory' && uid !== undefined && starts.includes(uid)));
    const played = names.filter((name) => playedBy(name).length);
    const list = (all: string[]) => `${all.slice(0, NAMED).join(', ')}${all.length > NAMED ? ` and ${all.length - NAMED} more` : ''}`;
    const message = [
      names.length === 1 ? `Delete ${names[0]} and its words?` : `Delete these ${names.length} scenes and their words? ${list(names)}.`,
      ...(played.length ? [`${names.length === 1 ? 'It is' : `${played.length} of them ${played.length === 1 ? 'is' : 'are'}`} still played; nothing happens there then:`, ...played.slice(0, NAMED).map((name) => `• ${names.length === 1 ? '' : `${name}: `}${list([...new Set(playedBy(name).map(placeName))])}`), ...(played.length > NAMED ? [`• and ${played.length - NAMED} more`] : [])] : []),
      ...(starts.length ? [`${starts.length === 1 ? 'What starts it by itself goes' : `${starts.length} starts of their own go`} along.`] : []),
      'This cannot be undone here, but nothing is gone from the disk until the project is saved.',
    ].join('\n');
    if (!(await askConfirm(message))) return false;
    removeScenes(names, starts);
    return true;
  };
};

const Scenes = () => {
  const dialogue = useDialogueData();
  const createScene = useCreateScene();
  const { byScene } = useProjectUsage();
  const { conversations, characters, selectedConversation, select } = dialogue;
  const deleteScenes = useDeleteScenes();
  const { openMenu, menu } = useGraphMenu();
  /** chosen with Ctrl and Shift, to be deleted together */
  const [several, setSeveral] = useState<{ names: ReadonlySet<string>; from: string }>({ names: new Set(), from: '' });
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [status, setStatus] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [request, setRequest] = useState<{ step: string; scene: string } | undefined>();
  useOpenRequest((part) => part.block && part.name && setRequest({ step: part.block, scene: part.name }));
  const list = useMemo(() => Object.values(conversations).sort((a, b) => `${a.path}/${a.dbSymbol}`.localeCompare(`${b.path}/${b.dbSymbol}`)), [conversations]);
  const unused = useMemo(() => list.filter(({ dbSymbol }) => !byScene.has(dbSymbol)).length, [list, byScene]);
  const onlyUnused = unusedOnly && unused > 0;
  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = onlyUnused ? list.filter(({ dbSymbol }) => !byScene.has(dbSymbol)) : list;
    return words.length ? rowsOf(shown.filter((c) => words.every((w) => `${c.dbSymbol} ${c.path} ${c.tags.join(' ')} ${c.character}`.toLowerCase().includes(w))), new Set()) : rowsOf(shown, onlyUnused ? new Set() : closed);
  }, [list, query, closed, onlyUnused, byScene]);
  const conversation = conversations[selectedConversation] ?? list[0];

  const visible = useMemo(() => rows.flatMap((row) => ('scene' in row ? [row.scene.dbSymbol as string] : [])), [rows]);
  /** those of them that are still there, in the order of the list */
  const chosen = useMemo(() => list.flatMap(({ dbSymbol }) => (several.names.has(dbSymbol) ? [dbSymbol as string] : [])), [list, several]);
  const destroy = (names: string[]) => void deleteScenes(names).then((done) => done && setSeveral({ names: new Set(), from: '' }));
  const pick = (event: React.MouseEvent, name: string) => {
    const from = several.from || (conversation?.dbSymbol ?? name);
    if (event.shiftKey) {
      const [a, b] = [visible.indexOf(from), visible.indexOf(name)];
      return setSeveral({ names: new Set(a < 0 ? [name] : visible.slice(Math.min(a, b), Math.max(a, b) + 1)), from });
    }
    if (event.ctrlKey || event.metaKey) {
      // the one that is open is the first of them
      const names = new Set(several.names.size ? several.names : conversation ? [conversation.dbSymbol as string] : []);
      if (!names.delete(name)) names.add(name);
      return setSeveral({ names, from: name });
    }
    setSeveral({ names: new Set(), from: name });
    return select('conversations', name);
  };
  const menuOf = (event: React.MouseEvent, name: string) => {
    const all = chosen.length > 1 && several.names.has(name) ? chosen : [name];
    openMenu(event, [
      { label: 'Open', disabled: all.length > 1, run: () => pick({} as React.MouseEvent, name) },
      { label: all.length > 1 ? `Delete ${all.length} scenes…` : 'Delete…', keys: 'Del', danger: true, run: () => destroy(all) },
    ]);
  };
  const folderMenu = (event: React.MouseEvent, folder: string) => {
    const names = list.filter(({ path }) => path === folder).map(({ dbSymbol }) => dbSymbol as string);
    openMenu(event, [{ label: `Delete the ${names.length === 1 ? 'scene' : `${names.length} scenes`} of this folder…`, danger: true, run: () => destroy(names) }]);
  };

  const create = () => {
    const name = toSceneName(newName);
    if (!SCENE_NAME.test(name)) return setStatus('Type a name first: two letters or more, e.g. lyra_bridge');
    if (conversations[name]) return setStatus(`${name} already exists`);
    createScene(name, conversation?.character ?? '', true);
    setNewName('');
    return setStatus(`${name} is made. Remember to save.`);
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0 }}>
      <div style={{ width: 240, flex: 'none', boxSizing: 'border-box', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
        <input placeholder="Search name, folder, tag or character" aria-label="Search scenes" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div style={{ display: 'flex', gap: 4 }}>
          <input
            placeholder="new scene, e.g. lyra_bridge"
            aria-label="Name of a new scene"
            value={newName}
            style={{ flex: 1 }}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault(); // the cursor goes to the new scene, and this Enter must not
              create();
            }}
          />
          <button className="primary" onClick={create}>
            ＋ New
          </button>
        </div>
        <div className="muted">
          {chosen.length > 1 ? `${chosen.length} chosen` : status || `${list.length} scene${list.length === 1 ? '' : 's'}`}
          {unused > 0 && (
            <>
              {' '}
              <button type="button" aria-pressed={onlyUnused} className={onlyUnused ? 'primary' : undefined} title={onlyUnused ? 'Show all scenes again' : 'Show only those no line, scene, situation or event plays'} onClick={() => setUnusedOnly(!unusedOnly)}>
                {unused} unused
              </button>
            </>
          )}
        </div>
        <div
          role="group"
          aria-label="Scenes"
          tabIndex={-1}
          style={{ flex: 1, minHeight: 0, outline: 'none' }}
          onKeyDown={(e) => {
            if (e.key !== 'Delete' || e.ctrlKey || e.altKey) return;
            e.preventDefault();
            e.stopPropagation();
            destroy(chosen.length ? chosen : conversation ? [conversation.dbSymbol] : []);
          }}
        >
          {menu}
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
                  onContextMenu={(e) => folderMenu(e, row.folder)}
                  onClick={() => setClosed((current) => new Set(current.has(row.folder) ? [...current].filter((folder) => folder !== row.folder) : [...current, row.folder]))}
                >
                  {closed.has(row.folder) && !query ? '▸' : '▾'} {row.folder} <span style={{ fontWeight: 400 }}>({row.count})</span>
                </div>
              ) : (
                <div
                  role="button"
                  aria-pressed={several.names.has(row.scene.dbSymbol)}
                  title="Ctrl or Shift and a click choose several; right-click: delete"
                  onMouseDown={(e) => {
                    if (e.shiftKey) e.preventDefault(); // no words of the page are marked
                    e.currentTarget.closest<HTMLElement>('[role="group"]')?.focus({ preventScroll: true }); // for the Delete key
                  }}
                  onContextMenu={(e) => menuOf(e, row.scene.dbSymbol)}
                  onClick={(e) => pick(e, row.scene.dbSymbol)}
                  style={{ ...ROW, paddingLeft: row.scene.path ? 20 : 6, background: row.scene.dbSymbol === conversation?.dbSymbol || several.names.has(row.scene.dbSymbol) ? 'var(--primary-soft)' : undefined, ...(several.names.has(row.scene.dbSymbol) && { outline: '1px solid var(--primary)', outlineOffset: -1 }) }}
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
            request={request?.scene === conversation.dbSymbol ? request : undefined}
            uses={byScene.get(conversation.dbSymbol) ?? NO_USES}
            onDelete={() => destroy([conversation.dbSymbol])}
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
  request: { step: string } | undefined;
  onDelete: () => void;
};
type Tab = 'write' | 'used' | 'problems';

const SceneEditor = ({ conversation, characters, dialogue, uses, request, onDelete }: EditorProps) => {
  const [tab, setTab] = useState<Tab>('write');
  const [step, setStep] = useState(request);
  useEffect(() => {
    if (!request) return;
    setTab('write');
    setStep(request);
  }, [request]);
  const data = useWorldLogicData();
  const source = useNamedScene(conversation, data);
  const { problems, history } = source;
  const { byScene } = useProjectUsage();
  const play = useScenePlay({ name: conversation.dbSymbol }, source.conversation.blocks, data, byScene);
  useGraphKeys(history);
  const actions = useRef<SceneActions | undefined>(undefined);
  const stage = useStage();
  const { openMenu, menu } = useGraphMenu();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const lineCount = useMemo(() => {
    let n = 0;
    walkConversationBlocks(source.conversation.blocks, (b) => b.kind === 'line' && n++);
    return n;
  }, [source.conversation.blocks]);
  const outcomes = conversationOutcomes(source.conversation);
  const keep = (e: React.MouseEvent) => e.preventDefault(); // the words keep the cursor

  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 16 }} title={`${lineCount} lines. Dialog file ${conversation.csvFileId}`}>
          {conversation.dbSymbol}
        </h3>
        <label className="muted">
          folder{' '}
          <CommitInput
            ariaLabel="Folder"
            value={conversation.path}
            placeholder="verdale/bridge"
            style={{ width: 120 }}
            onCommit={(v) => dialogue.save('conversations', { ...conversation, path: v.trim().toLowerCase().replace(/[^a-z0-9_/]/g, '_').replace(/^\/+|\/+$/g, '') })}
          />
        </label>
        <label className="muted" title="Inside the scene, &quot;this person&quot; is this character when nobody is talking (a situation plays it)">
          main character{' '}
          <select aria-label="Main character" value={conversation.character} onChange={(e) => dialogue.save('conversations', { ...conversation, character: e.target.value })}>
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
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
          <button className="tab" disabled={tab === 'write'} onClick={() => setTab('write')}>
            Write
          </button>
          <button className="tab" disabled={tab === 'used'} onClick={() => setTab('used')}>
            What starts it ({uses.length})
          </button>
          {/* as wide with a number as without: the row must not wrap differently while one writes, a click would miss */}
          <button className="tab" style={{ minWidth: 122 }} disabled={tab === 'problems'} onClick={() => setTab('problems')}>
            {problems.length ? `⚠ Problems (${problems.length})` : 'Problems'}
          </button>
        </span>
        <span style={{ display: 'flex', gap: 2 }}>
          <button title="Undo (Ctrl+Z)" disabled={!history.canUndo} onMouseDown={keep} onClick={() => actions.current?.undo()}>
            ↶
          </button>
          <button title="Redo (Ctrl+Y)" disabled={!history.canRedo} onMouseDown={keep} onClick={() => actions.current?.redo()}>
            ↷
          </button>
          <button
            title="More"
            onClick={(e) =>
              openMenu(e, [
                { label: 'Copy as text', disabled: tab !== 'write', run: () => void navigator.clipboard.writeText(actions.current?.copied(true) ?? '').then(() => setCopied(true)) },
                { label: 'Delete the scene', danger: true, run: onDelete },
              ])
            }
          >
            ⋯
          </button>
          {menu}
        </span>
        <div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <PlayScene play={play} />
          <button type="button" title="The map with everybody on it, at the step that is chosen here: walks, places and the camera are arranged there with the mouse" onClick={() => (actions.current?.flush(), stage.open({ scene: conversation.dbSymbol }, actions.current?.chosenStep(), { name: conversation.dbSymbol }))}>
            ▦ Stage
          </button>
          {(copied || outcomes.length > 0) && (
            <span className="muted" role="status" style={{ marginLeft: 'auto' }}>
              {copied ? 'The whole scene is copied: paste it anywhere.' : `Outcomes: ${outcomes.join(', ')}`}
            </span>
          )}
        </div>
      </div>
      {tab === 'write' ? (
        <ScenePage source={source} request={step} actions={actions} play={play} />
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          {tab === 'used' ? (
            <>
              <StartsOfScene scene={conversation.dbSymbol} data={data} />
              <PlayedBy uses={uses.filter(({ source: from }) => from !== 'memory')} data={data} />
            </>
          ) : (
            <ProblemsList
              problems={problems}
              onOpen={(id) => {
                setStep({ step: id });
                setTab('write');
              }}
            />
          )}
        </div>
      )}
    </>
  );
};

/** Who plays the scene, one click away */
const PlayedBy = ({ uses, data }: { uses: MemoryUse[]; data: WorldLogicData }) => {
  const open = useOpenUsage();
  const placeName = usePlaceNames(data);
  if (!uses.length) return <div className="muted">No line or other scene plays it. A line can (“Then play”), and another scene (“Play a scene”).</div>;
  return (
    <>
      <h3 style={{ margin: '0 0 4px' }}>Played by</h3>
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

const ProblemsList = ({ problems, onOpen }: { problems: ConversationProblem[]; onOpen: (step: string) => void }) =>
  problems.length ? (
    <>
      {problems.map(({ text, blockId }, i) => (
        <div key={i} className="warn" style={{ margin: '4px 0' }}>
          ⚠ {text}{' '}
          {blockId && (
            <button type="button" onClick={() => onOpen(blockId)}>
              Show it
            </button>
          )}
        </div>
      ))}
    </>
  ) : (
    <div className="muted">Nothing wrong found.</div>
  );

/** World › Scenes ("Conversations" until H4.4) */
export const ScenesPage = () => (
  <WorldShell>
    <WorldBoundary title="Scenes">
      <Scenes />
    </WorldBoundary>
  </WorldShell>
);
