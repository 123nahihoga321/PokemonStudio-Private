import React, { useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { SUGGESTED_EMOTIONS } from '@modelEntities/character';
import type { StudioLine, StudioLineKind, StudioLineOwner, StudioLineRepeat, StudioLineRole } from '@modelEntities/line';
import { BlockList, MarkerTextArea, newBlock, type OutlineContext } from '@components/dialogue/ConversationOutline';
import { EffectsFold, OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import type { LineApi } from '@hooks/useLineApi';
import { ConversationIds, conversationLabels } from '@utils/dialogue/blockTree';
import { conversationProblems } from '@utils/dialogue/conversationProblems';
import { lineFacts } from '@utils/lines/chooseLine';
import { QUEST_LINE, sceneAsConversation, withScene } from '@utils/lines/lineEdits';

export const LINE_KIND_LABELS: Record<StudioLineKind, string> = { talk: 'Talk', greeting: 'Greeting', bark: 'Bark' };
export const LINE_KIND_HINTS: Record<StudioLineKind, string> = {
  talk: 'Said when the player talks to them.',
  greeting: 'Said first, in its own box, the first time the player talks to them after entering the map.',
  bark: 'A small bubble when the player walks by.',
};
const REPEAT_LABELS: Record<StudioLineRepeat, string> = { always: 'can be said again', visit: 'once per visit', daily: 'once a day', once: 'only once, ever' };
export const ROLE_LABELS: Record<StudioLineRole, string> = { must: 'Must say', news: 'News', small: 'Small talk', fallback: 'Only when nothing else' };
const ROLE_HINTS: Record<StudioLineRole, string> = {
  must: 'Said before anything else whenever it fits. Quest reminders, a closed gym.',
  news: 'Said first, the first time it fits; after that it takes turns with the small talk.',
  small: 'Takes turns: each small talk line that fits is said once before any repeats, never twice in a row.',
  fallback: 'Only when no other line fits.',
};

export type LineMark = { text: string; said: boolean };
type Props = {
  api: LineApi;
  line: StudioLine;
  open: boolean;
  onToggle: () => void;
  onOpened: (key: number) => void;
  /** what Why? says about it */
  mark?: LineMark;
  /** on the quest page the owner is already the heading */
  hideOwner?: boolean;
};

const firstWords = (text: string) => {
  const [first = '', ...rest] = text.split(/\r?\n/).filter((row) => row.trim());
  return { first: first.trim(), more: rest.length > 0 };
};

/** One line: a row that says everything at a glance, and opens into its editor */
export const LineCard = ({ api, line, open, onToggle, onOpened, mark, hideOwner }: Props) => {
  const { first, more } = firstWords(line.text === null ? '' : api.text(line.text));
  const problems = api.problemsOf(line.key);
  const warnings = problems.filter((problem) => problem.level === 'warning').length;
  const facts = lineFacts(line, api.data);
  return (
    <div
      data-line={line.key}
      style={{
        background: 'var(--card)',
        borderRadius: 8,
        margin: '6px 0',
        borderLeft: `3px solid ${mark?.said ? 'var(--primary)' : 'transparent'}`,
        // rows out of view cost nothing, so 300 lines stay quick
        ...(open ? {} : { contentVisibility: 'auto', containIntrinsicSize: 'auto 48px' }),
      }}
    >
      <div role="button" aria-expanded={open} tabIndex={0} style={{ padding: '6px 8px', cursor: 'pointer' }} onClick={onToggle} onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && onToggle()}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {first ? `“${first}${more ? ' …' : ''}”` : <span className="muted">{line.scene ? '(only a scene)' : '(nothing written yet)'}</span>}
          </span>
          {warnings > 0 && <span className="warn" title={problems.map((problem) => problem.text).join('\n')}>⚠ {warnings}</span>}
          {line.role !== 'small' && <span style={{ color: line.role === 'fallback' ? 'var(--muted)' : 'var(--primary)' }}>{ROLE_LABELS[line.role].toLowerCase()}</span>}
          {line.repeat !== 'always' && <span className="muted">{REPEAT_LABELS[line.repeat]}</span>}
          {line.scene && <span title="Plays a scene">▶ {'conversation' in line.scene ? line.scene.conversation || '?' : 'scene'}</span>}
        </div>
        <div className="muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: open ? undefined : 'nowrap' }}>
          {line.when ? `when ${describeCondition(line.when, api.data)}` : line.owner ? 'the whole time' : 'always'}
          {facts > 1 && ` · ${facts} facts`}
          {line.then.length > 0 && ` · then ${line.then.map((effect) => describeEffect(effect, api.data)).join(', ')}`}
          {mark && !mark.said && ` · ${mark.text}`}
        </div>
      </div>
      {open && <LineEditor api={api} line={line} onOpened={onOpened} hideOwner={hideOwner} />}
    </div>
  );
};

const LineEditor = ({ api, line, onOpened, hideOwner }: Pick<Props, 'api' | 'line' | 'onOpened' | 'hideOwner'>) => {
  const { data, speaker } = api;
  const set = (patch: Partial<StudioLine>) => api.update(line.key, patch);
  const portraits = speaker.klass === 'Character' ? speaker.portraits.map((portrait) => portrait.emotion) : [];
  const emotions = [...new Set<string>([...SUGGESTED_EMOTIONS, ...portraits, line.emotion])].filter((emotion) => emotion && emotion !== 'neutral').sort();
  const setText = (value: string) => {
    if (line.text !== null) return api.setText(line.text, value);
    return api.change((current) => ({
      speaker: { ...current, nextTextId: current.nextTextId + 1, lines: current.lines.map((l) => (l.key === line.key ? { ...l, text: current.nextTextId } : l)) },
      texts: [[current.nextTextId, value]],
    }));
  };
  return (
    <div style={{ padding: '0 8px 8px' }}>
      <MarkerTextArea value={line.text === null ? '' : api.text(line.text)} onCommit={setText} placeholder={line.kind === 'bark' ? 'A few words over their head' : 'What they say. Leave an empty line to start the next message box.'} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0', alignItems: 'center' }}>
        <select aria-label="Kind of line" title={LINE_KIND_HINTS[line.kind]} value={line.kind} onChange={(e) => set({ kind: e.target.value as StudioLineKind })}>
          {Object.entries(LINE_KIND_LABELS).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </select>
        {speaker.klass === 'Character' && line.kind !== 'bark' && (
          <select aria-label="Emotion" title="Portrait shown" value={line.emotion} onChange={(e) => set({ emotion: e.target.value })}>
            <option value="">neutral</option>
            {emotions.map((emotion) => (
              <option key={emotion} value={emotion}>
                {emotion}
                {portraits.includes(emotion) ? '' : ' (no portrait)'}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Repeat" title="How often it can be said" value={line.repeat} onChange={(e) => set({ repeat: e.target.value as StudioLineRepeat })}>
          {Object.entries(REPEAT_LABELS).map(([repeat, label]) => (
            <option key={repeat} value={repeat}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Role" title={ROLE_HINTS[line.role]} value={line.role} onChange={(e) => set({ role: e.target.value as StudioLineRole })}>
          {Object.entries(ROLE_LABELS).map(([role, label]) => (
            <option key={role} value={role}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {line.kind === 'bark' && (
        <Row label="How often">
          <span className="muted">weight</span> <NumberField label="Weight" value={line.weight} min={1} max={100} onChange={(weight) => set({ weight: weight ?? 1 })} />
          <span className="muted">then silent for</span> <NumberField label="Cooldown" value={line.cooldown} min={1} max={3600} onChange={(cooldown) => set({ cooldown: cooldown ?? 10 })} />
          <span className="muted">seconds</span>
        </Row>
      )}
      <OptionalCondition label="When" none={line.owner ? 'During the whole stage, or any time after the ending.' : 'Always possible.'} value={line.when} onChange={(when) => set({ when })} data={data} />
      <EffectsFold title="Then" value={line.then} onChange={(then) => set({ then })} data={data} />
      <SceneField api={api} line={line} />
      {!hideOwner && <OwnerField api={api} owner={line.owner} onChange={(owner) => set(owner && !line.owner && line.role === 'small' ? { owner, ...QUEST_LINE, repeat: line.repeat === 'always' ? 'visit' : line.repeat } : { owner })} />}
      {api.problemsOf(line.key).map((problem) => (
        <div key={problem.text} className={problem.level === 'info' ? 'muted' : 'warn'}>
          {problem.level === 'info' ? 'ℹ' : '⚠'} {problem.text}
          {problem.orphan && line.owner && (
            <>
              {' '}
              <button type="button" onClick={() => set({ owner: null })}>
                Make it {api.name}&apos;s own
              </button>
            </>
          )}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <button
          type="button"
          onClick={() => {
            const copy = api.duplicate(line.key);
            if (copy !== undefined) onOpened(copy);
          }}
        >
          Duplicate
        </button>
        <button type="button" className="danger" onClick={() => void askConfirm('Delete this line?').then((ok) => ok && api.remove(line.key))}>
          Delete
        </button>
      </div>
    </div>
  );
};

/** The quest stage or ending a line belongs to, or nothing (the speaker's own line) */
export const OwnerField = ({ api, owner, onChange }: { api: LineApi; owner: StudioLineOwner | null; onChange: (owner: StudioLineOwner | null) => void }) => {
  const { data } = api;
  const info = owner ? data.questInfo[owner.quest] : undefined;
  const place = !owner ? '' : 'stage' in owner ? `stage:${owner.stage}` : `ending:${owner.ending}`;
  const known = [...(info?.stages ?? []).map((stage) => `stage:${stage}`), ...(info?.endings ?? []).map((ending) => `ending:${ending}`)];
  const pickQuest = (quest: string) => onChange(quest ? { quest, stage: data.questInfo[quest]?.stages[0] ?? '' } : null);
  return (
    <Row label="Belongs to">
      <PickSelect label="Quest it belongs to" none={`${api.name} (no quest)`} options={data.quests.map((id) => ({ id, label: data.questName(id) }))} value={owner?.quest ?? ''} onChange={pickQuest} />
      {owner && (
        <select
          aria-label="Stage or ending"
          value={place}
          style={{ borderColor: known.includes(place) ? undefined : 'var(--warning)' }}
          onChange={(e) => {
            const [kind, word] = e.target.value.split(':');
            onChange(kind === 'stage' ? { quest: owner.quest, stage: word } : { quest: owner.quest, ending: word });
          }}
        >
          {!known.includes(place) && <option value={place}>{known.length ? `${place.split(':')[1] || '?'} (missing)` : 'this quest has no stages yet'}</option>}
          <optgroup label="During the stage">
            {info?.stages.map((stage) => (
              <option key={stage} value={`stage:${stage}`}>
                {data.ownerName({ quest: owner.quest, stage }).split(' › ').pop()}
              </option>
            ))}
          </optgroup>
          <optgroup label="After the ending">
            {info?.endings.map((ending) => (
              <option key={ending} value={`ending:${ending}`}>
                {ending}
              </option>
            ))}
          </optgroup>
        </select>
      )}
    </Row>
  );
};

/** What plays after the line: nothing, a scene written here, or a conversation of World › Conversations */
const SceneField = ({ api, line }: { api: LineApi; line: StudioLine }) => {
  const { scene } = line;
  const kind = !scene ? '' : 'conversation' in scene ? 'named' : 'inline';
  const setKind = async (next: string) => {
    if (kind === 'inline' && scene && 'blocks' in scene && scene.blocks.length && !(await askConfirm('The scene written here is removed. ("Make reusable" keeps it.)', 'Remove it'))) return;
    if (next === '') api.update(line.key, { scene: null });
    if (next === 'named') api.update(line.key, { scene: { conversation: '' } });
    if (next === 'inline') editScene(api, line.key, (_, ids, ctx) => [newBlock('line', ids, ctx)]);
  };
  return (
    <>
      <Row label="Then play">
        <select aria-label="Then play" value={kind} onChange={(e) => void setKind(e.target.value)}>
          <option value="">nothing more</option>
          <option value="inline">a scene written here (questions, answers…)</option>
          <option value="named">a conversation</option>
        </select>
        {scene && 'conversation' in scene && (
          <PickSelect
            label="Conversation"
            required
            options={api.data.conversations.map((id) => ({ id, label: id }))}
            value={scene.conversation}
            onChange={(conversation) => api.update(line.key, { scene: { conversation } })}
          />
        )}
      </Row>
      {kind === 'inline' && <InlineScene api={api} line={line} />}
    </>
  );
};

type SceneEdit = (blocks: OutlineContext['conversation']['blocks'], ids: ConversationIds, ctx: OutlineContext) => OutlineContext['conversation']['blocks'];
/** Changes a scene as it is in the project now; new texts go into the speaker's file */
const editScene = (api: LineApi, key: number, edit: SceneEdit) =>
  api.change((current) => {
    const line = current.lines.find((l) => l.key === key);
    if (!line) return undefined;
    const ids = new ConversationIds(sceneAsConversation(current, line));
    const blocks = edit(ids.conversation.blocks, ids, sceneContext(api, line));
    return { speaker: withScene(current, key, { ...ids.conversation, blocks }), texts: ids.texts };
  });

const sceneContext = (api: LineApi, line: StudioLine): OutlineContext => {
  const conversation = sceneAsConversation(api.speaker, line);
  const problems = new Map<string, string[]>();
  conversationProblems(conversation, api.characters, api.text).forEach(({ blockId, text }) => blockId && problems.set(blockId, [...(problems.get(blockId) ?? []), text]));
  return {
    conversation,
    characters: api.characters,
    data: api.data,
    labels: conversationLabels(conversation.blocks),
    problems,
    text: api.text,
    setText: api.setText,
    edit: (fn) => editScene(api, line.key, fn),
    characterName: api.data.speakerName,
    selfName: api.speaker.klass === 'CharacterType' ? api.text(0) : undefined,
  };
};

const InlineScene = ({ api, line }: { api: LineApi; line: StudioLine }) => {
  const [name, setName] = useState<string | undefined>();
  const ctx = sceneContext(api, line);
  const symbol = (name ?? '').trim().toLowerCase();
  const problem = !/^[a-z_][a-z0-9_]+$/.test(symbol) ? 'Two or more lowercase letters, digits or _.' : api.conversations[symbol] ? `${symbol} already exists.` : undefined;
  return (
    <div style={{ borderLeft: '3px solid var(--primary)', paddingLeft: 8, margin: '4px 0 8px' }}>
      <BlockList blocks={ctx.conversation.blocks} ctx={ctx} depth={1} onAppend={(kind) => ctx.edit((blocks, ids) => [...blocks, newBlock(kind, ids, ctx)])} />
      {name === undefined ? (
        <button type="button" title="Moves the scene to World › Conversations, so other lines and events can play it too" onClick={() => setName(`${api.speaker.dbSymbol}_scene_${line.key}`)}>
          Make reusable…
        </button>
      ) : (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="muted">Name in World › Conversations</span>
          <input aria-label="Conversation id" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="primary" disabled={!!problem} onClick={() => api.makeReusable(line, symbol)}>
            Move it there
          </button>
          <button type="button" onClick={() => setName(undefined)}>
            Cancel
          </button>
          {problem && <span className="warn">{problem}</span>}
        </div>
      )}
    </div>
  );
};
