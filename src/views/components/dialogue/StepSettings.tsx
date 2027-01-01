import React, { useState } from 'react';
import { SUGGESTED_EMOTIONS } from '@modelEntities/character';
import type { StudioChoiceOption, StudioConversationBlock } from '@modelEntities/conversation';
import { EffectsFold, OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { ConditionEditor } from '@components/worldLogic/ConditionEditor';
import { EffectEditor } from '@components/worldLogic/EffectEditor';
import { tellingOption } from '@components/worldLogic/FactFields';
import { StatePicker } from '@components/worldLogic/StatePicker';
import { CommitInput } from '@components/worldLogic/WorldShell';
import { nameOf } from '@hooks/useSceneEditing';
import { conversationLabels, findBlock, joinable, locate } from '@utils/dialogue/blockTree';
import { firstOf } from '@utils/dialogue/scenePlay';
import { headingWords, stepsOf } from '@utils/dialogue/sceneRows';
import { chipOf, STEP_LABELS } from '@utils/dialogue/stepLabels';
import { TextMarkers } from './MarkerTextArea';
import { BattleForm, BubbleForm, ChoosePokemonForm, GoToForm, PictureForm, SceneForm, ScreenForm, Seconds, SoundForm } from './SceneBlocks';
import { useScene } from './sceneContext';
import { CameraForm, ElsewhereForm, GatherForm, HopForm, PersonForm, PoseForm, TurnForm, WalkForm } from './StageBlocks';
import { PartStart, TogetherForm } from './TogetherLine';

/** The settings of the chosen step: at the side, or below its row where there is no side */
export const StepSettings = () => {
  const { scene, names, problems, side, play } = useScene();
  const { act, chosen, source } = scene;
  const blocks = source.conversation.blocks;
  const block = chosen && findBlock(blocks, chosen.ids[0]);
  if (!chosen || !block) return side ? <div className="muted">Click a step to change it here.</div> : null;
  const at = locate(blocks, block.id);
  const step = at && stepsOf(at.items).find(({ ids }) => ids.includes(block.id));
  const several = !!at && stepsOf(at.items).filter(({ ids }) => ids.some((id) => chosen.ids.includes(id))).length;
  if (!step) return null;
  const first = firstOf(blocks, chosen);
  const around = at.list && findBlock(blocks, at.list.block);
  const together = around?.kind === 'together' ? around : undefined;
  const joining = Number(several) > 1 && !together ? joinable(blocks, chosen.ids) : undefined;
  /** those that stay steps of their own, as the page shows them: “through black” is one */
  const staying = joining ? stepsOf(at.items).filter(({ ids }) => joining.stay.some(({ id }) => ids.includes(id))) : [];
  const answer = chosen.path !== undefined && block.kind === 'choice' ? block.options[chosen.path] : undefined;
  const { icon, name } = STEP_LABELS[step.block.kind];
  const wrong = answer ? [] : step.ids.flatMap((id) => problems.get(id) ?? []);
  const title = Number(several) > 1 ? `${several} steps` : answer ? `❯ ${source.text(answer.text) || 'Answer'}` : step.block.kind === 'line' ? `❝ ${nameOf(step.block.speaker, source)}` : `${icon} ${name}`;
  return (
    <div className="settings" aria-label="Settings of the step" role="region">
      <div className="settings-head">
        <strong title={chipOf(step, names).text}>{title}</strong>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
          {!answer && !together && (
            <>
              <button type="button" title="Up (Alt+↑)" onClick={() => act.move(-1)}>
                ↑
              </button>
              <button type="button" title="Down (Alt+↓)" onClick={() => act.move(1)}>
                ↓
              </button>
            </>
          )}
          <button type="button" className="danger" title={answer ? 'Remove this answer and what follows it' : 'Delete'} disabled={!!answer && block.kind === 'choice' && block.options.length < 2} onClick={act.removeChosen}>
            ✕
          </button>
          {!side && (
            <button type="button" title="Close the settings" onClick={() => act.choose({ ...chosen, open: false })}>
              Done
            </button>
          )}
        </span>
      </div>
      {wrong.map((problem) => (
        <div key={problem} className="warn">
          ⚠ {problem}
        </div>
      ))}
      {Number(several) > 1 ? (
        <>
          {joining && (
            <div className="form">
              <button type="button" className="primary" disabled={joining.parts.length < 2} title="As one step, with a timeline. Dropping a step on another does the same" onClick={() => act.together(chosen.ids)}>
                ⧉ At the same time
              </button>
            </div>
          )}
          {staying.length > 0 && (
            <div className="muted" aria-label="What stays">
              {staying.map((one) => `“${chipOf(one, names).text}”`).join(', ')} {joining && joining.parts.length < 2 ? 'cannot be at the same time as something else' : `stay${staying.length > 1 ? '' : 's'} beside it`}: questions, battles, “Go to”, waits, conditions and other scenes are always steps of their own.
            </div>
          )}
          <div className="muted">Copy, cut, move or delete them together. Pasting works in another scene too.</div>
        </>
      ) : answer && chosen.path !== undefined ? (
        <AnswerSettings key={`${block.id}${answer.text}`} block={block.id} path={chosen.path} option={answer} />
      ) : (
        <>
          {together && <PartStart key={`start${block.id}`} part={block} block={together} />}
          <Form key={block.id} block={step.block} through={step.through} ids={step.ids} />
        </>
      )}
      {play && first && (
        <div className="play-from">
          <button type="button" onClick={() => play.start(first)}>
            ▶ Play from here
          </button>{' '}
          <span className="muted">What comes before is not played: people, the camera, the last place, the colour of the screen, the picture and the music are as it left them.</span>
        </div>
      )}
    </div>
  );
};

const Form = ({ block, through, ids }: { block: StudioConversationBlock; through?: number; ids: string[] }) => {
  const { scene } = useScene();
  const { act, source } = scene;
  const { data, conversation } = source;
  /** changes fields of this block, which keeps its kind */
  const set = (patch: object) => act.update(block.id, (current) => ({ ...current, ...patch }) as StudioConversationBlock);
  switch (block.kind) {
    case 'line':
      return <LineSettings block={block} set={set} />;
    case 'wait':
      return (
        <div className="form">
          <Seconds label="Seconds" value={block.seconds} onChange={(seconds) => set({ seconds })} />
        </div>
      );
    case 'sound':
      return <div className="form"><SoundForm block={block} set={set} data={data} /></div>;
    case 'screen':
      return <div className="form"><ScreenForm block={block} set={set} data={data} /></div>;
    case 'bubble':
      return <div className="form"><BubbleForm block={block} set={set} data={data} /></div>;
    case 'picture':
      return <div className="form"><PictureForm block={block} set={set} data={data} /></div>;
    case 'battle':
      return <div className="form"><BattleForm block={block} set={set} data={data} /></div>;
    case 'choose_pokemon':
      return <ChoosePokemonForm block={block} set={set} data={data} />;
    case 'scene':
      return <div className="form"><SceneForm value={block.scene} own={conversation.dbSymbol} onChange={(scene_) => set({ scene: scene_ })} data={data} character={conversation.character} /></div>;
    case 'go_to':
      return (
        <>
          <div className="form"><GoToForm block={block} set={set} data={data} /></div>
          {through === undefined ? (
            <div className="muted">With the game’s own transition.</div>
          ) : (
            <>
              <div className="form">
                The screen goes dark and comes back, each in{' '}
                <Seconds label="Seconds of black" value={through} onChange={(seconds) => ids.filter((id) => id !== block.id).forEach((id) => act.update(id, (screen) => ({ ...screen, seconds }) as StudioConversationBlock))} />
              </div>
              <div className="muted">
                Something can be said or heard while it is dark:{' '}
                <button type="button" onClick={() => act.writeAt({ list: locate(conversation.blocks, ids[0])?.list ?? null, after: ids[0] })}>
                  ＋ While it is dark
                </button>
              </div>
            </>
          )}
        </>
      );
    case 'walk':
      return <WalkForm block={block} set={set} />;
    case 'turn':
      return <TurnForm block={block} set={set} />;
    case 'person':
      return <PersonForm block={block} set={set} />;
    case 'hop':
      return <HopForm block={block} set={set} />;
    case 'pose':
      return <PoseForm block={block} set={set} />;
    case 'camera':
      return <CameraForm block={block} set={set} />;
    case 'together':
      return <TogetherForm block={block} />;
    case 'gather':
      return <GatherForm block={block} set={set} />;
    case 'elsewhere':
      return <ElsewhereForm block={block} set={set} />;
    case 'effects':
      return <EffectEditor value={block.effects} onChange={(effects) => set({ effects })} data={data} />;
    case 'branch':
      return <ConditionEditor value={block.condition} onChange={(condition) => set({ condition })} data={data} />;
    case 'jump': {
      const labels = conversationLabels(conversation.blocks);
      return (
        <div className="form">
          <strong>Back to</strong>
          <select aria-label="Heading" value={block.target} onChange={(e) => set({ target: e.target.value })}>
            <option value="">{labels.length ? 'pick a heading…' : 'this scene has no heading yet'}</option>
            {labels.map((label) => (
              <option key={label} value={label}>
                {headingWords(label)}
              </option>
            ))}
            {block.target && !labels.includes(block.target) && <option value={block.target}>{headingWords(block.target)} (missing)</option>}
          </select>
          <span className="muted">Write “# At the quay” on an empty line to make a heading.</span>
        </div>
      );
    }
    case 'end':
      return (
        <div className="form">
          <span className="muted">Nothing after it is played. Outcome</span>
          <CommitInput ariaLabel="Outcome" value={block.outcome} placeholder="none (just ends)" style={{ width: 140 }} onCommit={(v) => set({ outcome: v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') })} />
        </div>
      );
    case 'choice':
      return (
        <>
          <div className="muted">The line just above is the question. Answers are shown in this order; those whose “When” is false are left out.</div>
          <TellFact block={block.id} />
        </>
      );
  }
};

const LineSettings = ({ block, set }: { block: Extract<StudioConversationBlock, { kind: 'line' }>; set: (patch: object) => void }) => {
  const { scene } = useScene();
  const { act, source } = scene;
  const { speaker } = block;
  const character = speaker.type === 'character' ? source.characters[speaker.character ?? ''] : undefined;
  const portraits = character?.portraits.map(({ emotion }) => emotion) ?? [];
  const emotions = [...new Set<string>([...SUGGESTED_EMOTIONS, ...portraits, block.emotion])].filter((emotion) => emotion && emotion !== 'neutral').sort();
  /** into the words, where the cursor is; at their end when it is somewhere else */
  const mark = (before: string, after = '') => {
    const page = document.activeElement?.closest('[data-scene]') ?? document;
    const active = document.activeElement;
    const area = active instanceof HTMLTextAreaElement && active.dataset.words === block.id ? active : (page.querySelector<HTMLTextAreaElement>(`textarea[data-words="${block.id}"]`) ?? undefined);
    if (!area) return;
    if (area !== active) area.focus();
    const { selectionStart: start, selectionEnd: end, value } = area;
    area.setRangeText(before + value.slice(start, end) + after, start, end);
    area.setSelectionRange(start + before.length, end + before.length);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <>
      {speaker.type === 'name' && speaker.nameText !== 0 && (
        <Row label="Name">
          <CommitInput ariaLabel="Speaker name" title="For every line of theirs in this scene" value={source.text(speaker.nameText ?? 0)} style={{ width: 150 }} onCommit={(name) => act.edit((blocks, ids) => (name.trim() && ids.write(speaker.nameText ?? 0, name.trim()), blocks))} />
        </Row>
      )}
      {speaker.type === 'character' && (
        <>
          <Row label="Emotion">
            <select aria-label="Emotion" value={block.emotion} onChange={(e) => set({ emotion: e.target.value })}>
              <option value="">neutral</option>
              {emotions.map((emotion) => (
                <option key={emotion} value={emotion}>
                  {emotion}
                  {character && !portraits.includes(emotion) ? ' (no portrait)' : ''}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Portrait side">
            <select aria-label="Portrait side" value={block.side} onChange={(e) => set({ side: e.target.value })}>
              <option value="">the portrait’s own</option>
              <option value="left">left</option>
              <option value="right">right</option>
            </select>
          </Row>
        </>
      )}
      <OptionalCondition label="When" none="Always said." value={block.condition ?? null} onChange={(condition) => set({ condition: condition ?? undefined })} data={source.data} />
      <EffectsFold title="Then" value={block.effects} onChange={(effects) => set({ effects })} data={source.data} />
      <div className="muted" style={{ marginTop: 6 }}>
        In the words
      </div>
      <TextMarkers onInsert={mark} />
    </>
  );
};

const AnswerSettings = ({ block, path, option }: { block: string; path: number; option: StudioChoiceOption }) => {
  const { scene } = useScene();
  const { act, source } = scene;
  const question = findBlock(source.conversation.blocks, block);
  const set = (patch: Partial<StudioChoiceOption>) =>
    act.update(block, (current) => (current.kind === 'choice' ? { ...current, options: current.options.map((o, i) => (i === path ? { ...o, ...patch } : o)) } : current));
  return (
    <>
      <OptionalCondition label="When" none="Always offered." value={option.condition ?? null} onChange={(condition) => set({ condition: condition ?? undefined })} data={source.data} />
      <EffectsFold title="Then" value={option.effects} onChange={(effects) => set({ effects })} data={source.data} />
      <label className="muted" title="Without one, the player has to pick an answer">
        <input
          type="checkbox"
          checked={question?.kind === 'choice' && question.cancel === path}
          onChange={(e) => act.update(block, (current) => (current.kind === 'choice' ? { ...current, cancel: e.target.checked ? path : undefined } : current))}
        />{' '}
        the cancel key picks it
      </label>
      <TellFact block={block} />
    </>
  );
};

/** An answer that tells a fact: offered once the player knows it, until this person was told. Its When and Then are ordinary ones */
const TellFact = ({ block }: { block: string }) => {
  const { scene } = useScene();
  const { act, source } = scene;
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 6 }}>
      {open ? (
        <span aria-label="Tell a fact" style={{ display: 'inline-flex', gap: 4 }}>
          <StatePicker
            rows={source.data.facts}
            types={['fact']}
            value={undefined}
            onChange={(uid, entry) => {
              act.addAnswer(block, (ids) => ({ text: ids.text(entry.label || entry.key), ...tellingOption(uid), blocks: [] }));
              setOpen(false);
            }}
          />
          <button type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <button type="button" title="Offered once the player knows it, until they told it here" onClick={() => setOpen(true)}>
          ＋ Answer: tell a fact
        </button>
      )}
    </div>
  );
};
