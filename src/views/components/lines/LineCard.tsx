import React, { useState } from 'react';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { SUGGESTED_EMOTIONS } from '@modelEntities/character';
import { lineWordings, withWordings, type StudioLine, type StudioLineKind, type StudioLineOwner, type StudioLinePriority, type StudioLineRepeat, type StudioLineWording } from '@modelEntities/line';
import { MarkerTextArea } from '@components/dialogue/MarkerTextArea';
import { PlayScene } from '@components/dialogue/PlayScene';
import { ScenePage } from '@components/dialogue/ScenePage';
import { EffectsFold, OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ScenePick } from '@components/dialogue/ScenePick';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import type { LineApi } from '@hooks/useLineApi';
import { useScenePlay } from '@hooks/useScenePlay';
import { useStage } from '@hooks/useStage';
import { useInlineScene } from '@hooks/useSceneSource';
import type { StudioConversationBlock } from '@modelEntities/conversation';
import { ConversationIds, createBlock } from '@utils/dialogue/blockTree';
import { lineFacts } from '@utils/lines/chooseLine';
import { QUEST_LINE, sceneAsConversation, withScene } from '@utils/lines/lineEdits';

export const LINE_KIND_LABELS: Record<StudioLineKind, string> = { talk: 'Talk', greeting: 'Greeting', bark: 'Bark' };
export const LINE_KIND_HINTS: Record<StudioLineKind, string> = {
  talk: 'Said when the player talks to them.',
  greeting: 'Said first, in its own box, the first time the player talks to them after entering the map.',
  bark: 'A small bubble when the player walks by.',
};
const REPEAT_LABELS: Record<StudioLineRepeat, string> = { always: 'can be said again', visit: 'once per visit', daily: 'once a day', once: 'only once, ever' };
export const PRIORITY_LABELS: Record<StudioLinePriority, string> = { first: 'Always first', turns: 'Takes turns', last: 'Only if nothing else fits' };
const PRIORITY_HINTS: Record<StudioLinePriority, string> = {
  first: 'Said before anything else whenever it fits. Quest reminders, a closed gym.',
  turns: 'One never heard comes first, by itself: something new is said as soon as it is true. After that all take turns, never the same twice in a row.',
  last: 'Only when no other line fits.',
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
            {first ? `“${first}${more ? ' …' : ''}”${line.wordings.length ? ` (${line.wordings.length + 1} wordings)` : ''}` : <span className="muted">{line.scene ? '(only a scene)' : '(nothing written yet)'}</span>}
          </span>
          {warnings > 0 && <span className="warn" title={problems.map((problem) => problem.text).join('\n')}>⚠ {warnings}</span>}
          {line.priority !== 'turns' && <span style={{ color: line.priority === 'last' ? 'var(--muted)' : 'var(--primary)' }}>{PRIORITY_LABELS[line.priority].toLowerCase()}</span>}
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
  const wordings = lineWordings(line);
  /** One more wording; the first when the line only had a scene */
  const addWording = (value = '') =>
    api.change((current) => ({
      speaker: {
        ...current,
        nextTextId: current.nextTextId + 1,
        lines: current.lines.map((l) => (l.key === line.key ? { ...l, ...withWordings([...lineWordings(l), { text: current.nextTextId, emotion: l.emotion }]) } : l)),
      },
      texts: [[current.nextTextId, value]],
    }));
  const setWording = (at: number, patch: Partial<StudioLineWording>) => set(withWordings(wordings.map((wording, i) => (i === at ? { ...wording, ...patch } : wording))));
  const emotionOf = (at: number) =>
    speaker.klass === 'Character' && line.kind !== 'bark' ? (
      <EmotionSelect portraits={speaker.portraits.map((portrait) => portrait.emotion)} value={wordings[at]?.emotion ?? line.emotion} onChange={(emotion) => (wordings.length ? setWording(at, { emotion }) : set({ emotion }))} />
    ) : null;
  return (
    <div style={{ padding: '0 8px 8px' }}>
      {(wordings.length ? wordings : [undefined]).map((wording, i) => (
        <div key={wording?.text ?? 'none'} data-wording={i} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <MarkerTextArea
              value={wording ? api.text(wording.text) : ''}
              onCommit={(value) => (wording ? api.setText(wording.text, value) : addWording(value))}
              placeholder={line.kind === 'bark' ? 'A few words over their head' : i ? 'The same, in other words' : 'What they say. Leave an empty line to start the next message box.'}
            />
          </div>
          {wordings.length > 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, alignItems: 'flex-end' }}>
              <button type="button" className="danger" title="Remove this wording" onClick={() => set(withWordings(wordings.filter((_, at) => at !== i)))}>
                ✕
              </button>
              {emotionOf(i)}
            </div>
          )}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <button type="button" title="The same line in other words. It still takes only one turn" onClick={() => addWording()}>
          ＋ Another wording
        </button>
        {wordings.length > 1 && <span className="muted">Said in this order, one each time, then from the first again.</span>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0', alignItems: 'center' }}>
        <select aria-label="Kind of line" title={LINE_KIND_HINTS[line.kind]} value={line.kind} onChange={(e) => set({ kind: e.target.value as StudioLineKind })}>
          {Object.entries(LINE_KIND_LABELS).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </select>
        {wordings.length < 2 && emotionOf(0)}
        <select aria-label="Repeat" title="How often it can be said" value={line.repeat} onChange={(e) => set({ repeat: e.target.value as StudioLineRepeat })}>
          {Object.entries(REPEAT_LABELS).map(([repeat, label]) => (
            <option key={repeat} value={repeat}>
              {label}
            </option>
          ))}
        </select>
        <select aria-label="Priority" title={PRIORITY_HINTS[line.priority]} value={line.priority} onChange={(e) => set({ priority: e.target.value as StudioLinePriority })}>
          {Object.entries(PRIORITY_LABELS).map(([priority, label]) => (
            <option key={priority} value={priority}>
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
      {!hideOwner && <OwnerField api={api} owner={line.owner} onChange={(owner) => set(owner && !line.owner && line.priority === 'turns' ? { owner, ...QUEST_LINE, repeat: line.repeat === 'always' ? 'visit' : line.repeat } : { owner })} />}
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

const EmotionSelect = ({ portraits, value, onChange }: { portraits: string[]; value: string; onChange: (emotion: string) => void }) => (
  <select aria-label="Emotion" title="Portrait shown" value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">neutral</option>
    {[...new Set<string>([...SUGGESTED_EMOTIONS, ...portraits, value])]
      .filter((emotion) => emotion && emotion !== 'neutral')
      .sort()
      .map((emotion) => (
        <option key={emotion} value={emotion}>
          {emotion}
          {portraits.includes(emotion) ? '' : ' (no portrait)'}
        </option>
      ))}
  </select>
);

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

/** What plays after the line: nothing, a scene written here, or one of World › Scenes */
const SceneField = ({ api, line }: { api: LineApi; line: StudioLine }) => {
  const { scene } = line;
  const kind = !scene ? '' : 'conversation' in scene ? 'named' : 'inline';
  const setKind = async (next: string) => {
    if (kind === 'inline' && scene && 'blocks' in scene && scene.blocks.length && !(await askConfirm('The scene written here is removed. ("Make reusable" keeps it.)', 'Remove it'))) return;
    if (next === '') api.update(line.key, { scene: null });
    if (next === 'named') api.update(line.key, { scene: { conversation: '' } });
    if (next === 'inline')
      api.change((current) => {
        const now = current.lines.find((l) => l.key === line.key);
        if (!now) return undefined;
        const ids = new ConversationIds(sceneAsConversation(current, now));
        const first = createBlock('line', ids, ids.conversation.character);
        // a background person says it themselves
        if (first.kind === 'line' && current.klass === 'CharacterType') first.speaker = { type: 'name', nameText: 0 };
        return { speaker: withScene(current, line.key, { ...ids.conversation, blocks: [first] }), texts: ids.texts };
      });
  };
  return (
    <>
      <Row label="Then play">
        <select aria-label="Then play" value={kind} onChange={(e) => void setKind(e.target.value)}>
          <option value="">nothing more</option>
          <option value="inline">a scene written here (questions, a battle…)</option>
          <option value="named">a scene of World › Scenes</option>
        </select>
        {scene && 'conversation' in scene && (
          <ScenePick value={scene.conversation} options={api.data.conversations} suggested={`${api.speaker.dbSymbol}_scene_${line.key}`} character={api.speaker.klass === 'Character' ? api.speaker.dbSymbol : ''} onChange={(conversation) => api.update(line.key, { scene: { conversation } })} />
        )}
      </Row>
      {scene && 'conversation' in scene && api.conversations[scene.conversation] && line.kind !== 'bark' && <NamedScene api={api} line={line} blocks={api.conversations[scene.conversation].blocks} />}
      {kind === 'inline' && <InlineScene api={api} line={line} />}
    </>
  );
};

/** ▶ for the scene of a line: beside whoever says it, the line first */
const useLinePlay = ({ data, key }: LineApi, line: StudioLine, blocks: StudioConversationBlock[]) => useScenePlay({ speaker: key, line: line.key }, blocks, data);
const PLAY_ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '4px 0' };

/** The scene on the map, arranged with the mouse (H5.3) */
const StageButton = ({ onOpen }: { onOpen: (open: ReturnType<typeof useStage>['open']) => void }) => {
  const { open } = useStage();
  return (
    <button type="button" title="The map with everybody on it, step by step: walks, places and the camera are arranged there with the mouse" onClick={() => onOpen(open)}>
      ▦ Stage
    </button>
  );
};

const NamedScene = ({ api, line, blocks }: { api: LineApi; line: StudioLine; blocks: StudioConversationBlock[] }) => (
  <div style={PLAY_ROW}>
    <PlayScene play={useLinePlay(api, line, blocks)} />
    <StageButton onOpen={(open) => line.scene && 'conversation' in line.scene && open({ scene: line.scene.conversation, who: api.key }, undefined, { name: api.speaker.dbSymbol, line: line.key })} />
  </div>
);

const InlineScene = ({ api, line }: { api: LineApi; line: StudioLine }) => {
  const [name, setName] = useState<string | undefined>();
  const source = useInlineScene(api, line);
  const play = useLinePlay(api, line, source.conversation.blocks);
  const symbol = (name ?? '').trim().toLowerCase();
  const problem = !/^[a-z_][a-z0-9_]+$/.test(symbol) ? 'Two or more lowercase letters, digits or _.' : api.conversations[symbol] ? `${symbol} already exists.` : undefined;
  return (
    <div style={{ borderLeft: '3px solid var(--primary)', paddingLeft: 8, margin: '4px 0 8px' }}>
      {line.kind !== 'bark' && (
        <div style={PLAY_ROW}>
          <PlayScene play={play} />
          <StageButton onOpen={(open) => open({ speaker: api.key, line: line.key }, undefined, { name: api.speaker.dbSymbol, line: line.key })} />
        </div>
      )}
      <ScenePage source={source} inline play={line.kind === 'bark' ? undefined : play} />
      {name === undefined ? (
        <button type="button" title="Moves the scene to World › Scenes, so other lines, scenes and situations can play it too" onClick={() => setName(`${api.speaker.dbSymbol}_scene_${line.key}`)}>
          Make reusable…
        </button>
      ) : (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="muted">Name in World › Scenes</span>
          <input aria-label="Name of the scene" value={name} onChange={(e) => setName(e.target.value)} />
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
