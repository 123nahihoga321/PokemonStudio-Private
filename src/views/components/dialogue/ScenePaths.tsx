import React, { useRef } from 'react';
import type { StudioConversationBlock } from '@modelEntities/conversation';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import { answerField, PAGE } from '@hooks/useSceneEditing';
import { PATH_GAP, pathWidth, sideBySide, stepsOf, type ScenePath } from '@utils/dialogue/sceneRows';
import { useScene } from './sceneContext';
import { leaveByArrow } from './SceneLine';
import { StepList } from './StepList';
import { useWords } from './useWords';

type Props = { block: StudioConversationBlock; paths: ScenePath[]; width: number; depth: number };

/** What follows an answer, a condition or a battle: side by side while there is room, else one at a time */
export const ScenePaths = ({ block, paths, width, depth }: Props) => {
  const { scene, problems } = useScene();
  const { act, tabs, chosen, folded } = scene;
  const columns = sideBySide(width, paths.length);
  const open = paths.find(({ path }) => path === tabs[block.id]) ?? paths[0];
  const wrong = block.kind === 'choice' ? problems.get(block.id) : undefined;
  return (
    <div className="paths" data-paths={block.id} aria-label={block.kind === 'choice' ? 'Answers' : undefined}>
      {!columns && (
        <div className="tabs" role="tablist">
          {paths.map(({ path, title, name }) => (
            <button key={path} type="button" role="tab" aria-selected={path === open?.path} className={path === open?.path ? 'current' : undefined} title={name} onClick={() => act.tab(block.id, path)}>
              {title || '…'}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: PATH_GAP, alignItems: 'stretch' }}>
        {(columns ? paths : open ? [open] : []).map((path) => {
          const key = answerField(block.id, path.path);
          const picked = chosen?.ids[0] === block.id && chosen.path === path.path;
          const inner = (columns ? pathWidth(width, paths.length) : width) - 14;
          return (
            <div key={path.option ? `o${path.option.text}` : path.path} className={`path${picked ? ' picked' : ''}`} aria-label={path.name} role="group" style={{ flex: 1, minWidth: 0 }}>
              <div className="path-head">
                <button type="button" tabIndex={-1} className="fold" aria-expanded={!folded.has(key)} title={folded.has(key) ? 'Show what follows' : 'Fold it'} onClick={() => act.fold(key)}>
                  {folded.has(key) ? '▸' : '▾'}
                </button>
                {path.option ? (
                  <Answer block={block.id} path={path} cancel={block.kind === 'choice' && block.cancel === path.path} />
                ) : (
                  <span className="title" title={path.name}>
                    {path.title}
                  </span>
                )}
              </div>
              {folded.has(key) ? (
                <div className="muted folded" role="button" onClick={() => act.fold(key)}>
                  {path.blocks.length ? `… ${stepsOf(path.blocks).length} step${stepsOf(path.blocks).length === 1 ? '' : 's'}` : '(nothing)'}
                </div>
              ) : (
                <StepList list={{ block: block.id, path: path.path }} blocks={path.blocks} width={inner} depth={depth + 1} />
              )}
              {path.hint && <div className="muted hint">ℹ {path.hint}</div>}
            </div>
          );
        })}
      </div>
      <div className="path-foot">
        {block.kind === 'choice' && (
          <>
            <button type="button" tabIndex={-1} title="One more answer. While writing: > on an empty line" onClick={() => act.addAnswer(block.id)}>
              ＋ Answer
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-question={block.id}
              className={`quiet${chosen?.ids.includes(block.id) && chosen.path === undefined ? ' picked' : ''}`}
              title="The whole question: move it, delete it, an answer that tells a fact"
              onClick={(e) => {
                if (e.shiftKey) return act.extend(block.id);
                act.choose({ ids: [block.id], anchor: block.id, open: true });
                return act.focus(PAGE);
              }}
            >
              the question
            </button>
          </>
        )}
        {wrong?.map((problem) => (
          <span key={problem} className="warn">
            ⚠ {problem}
          </span>
        ))}
      </div>
      {block.kind === 'choose_pokemon' && <div className="muted hint">After “has chosen”, {'{chosen}'} is the name of that Pokémon until the talk is over.</div>}
      {block.kind === 'battle' && !block.canLose && <div className="muted hint">After a loss the player wakes up where they healed last, and nothing more of this scene happens.</div>}
    </div>
  );
};

/** The words of an answer; what it needs and does as small chips */
const Answer = ({ block, path, cancel }: { block: string; path: ScenePath; cancel: boolean }) => {
  const { scene, side } = useScene();
  const { act, source } = scene;
  const { option } = path;
  const field = answerField(block, path.path);
  const { words, type, take } = useWords(field, path.title, (value) => act.writeAnswer(block, path.path, value), act);
  const input = useRef<HTMLInputElement>(null);
  const notes = [
    option?.condition && `if ${describeCondition(option.condition, source.data)}`,
    option?.effects.length ? `then ${option.effects.map((effect) => describeEffect(effect, source.data)).join(', ')}` : undefined,
    cancel ? 'cancel key' : undefined,
  ].filter((note): note is string => !!note);
  const choose = (open?: boolean) => act.choose({ ids: [block], anchor: block, path: path.path, open });
  const store = () => act.writeAnswer(block, path.path, take());
  return (
    <>
      <span className="muted">❯</span>
      <input
        ref={input}
        data-words={field}
        aria-label="Answer"
        placeholder="What the player can say"
        value={words}
        onChange={(e) => type(e.target.value)}
        onFocus={() => choose()}
        onBlur={store}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            store();
            act.writeAt({ list: { block, path: path.path }, after: null });
          } else if (e.key === 'Backspace' && !words) {
            e.preventDefault();
            if (!path.blocks.length) act.removeAnswer(block, path.path);
          } else if (e.key === 'Escape') act.focus(PAGE), choose(true);
          else leaveByArrow(e);
        }}
      />
      {notes.map((note) => (
        <span key={note} className="note" title={note} onClick={() => choose(true)}>
          {note}
        </span>
      ))}
      {!side && (
        <button type="button" tabIndex={-1} className="gear" title="When it is offered, what it changes" onClick={() => choose(true)}>
          ⚙
        </button>
      )}
    </>
  );
};
