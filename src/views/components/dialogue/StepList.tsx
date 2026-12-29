import React, { useState } from 'react';
import type { StudioConversationBlock, StudioLineBlock } from '@modelEntities/conversation';
import { describeCondition, describeEffect } from '@components/world/event/commands/world/worldCommandSummary';
import { headingField, nameOf, PAGE, speakerKeyOf } from '@hooks/useSceneEditing';
import type { ListRef } from '@utils/dialogue/blockTree';
import { headingWords, sceneRows, type SceneRow } from '@utils/dialogue/sceneRows';
import { chipOf } from '@utils/dialogue/stepLabels';
import { useScene } from './sceneContext';
import { SceneLine } from './SceneLine';
import { ScenePaths } from './ScenePaths';
import { StepChip } from './StepChip';
import { StepMenu } from './StepMenu';
import { StepSettings } from './StepSettings';
import { TogetherLine } from './TogetherLine';

type Props = { list: ListRef; blocks: StudioConversationBlock[]; width: number; depth?: number };

/** What is inside of “at the same time” */
const partsOf = (block: StudioConversationBlock) => (block.kind === 'together' ? block.blocks.map(({ id }) => id) : []);

/** A list of steps as rows: words, chips that share a row, the paths of a question */
export const StepList = ({ list, blocks, width, depth = 0 }: Props) => {
  const { scene, menu, openMenu, side, drop, problems, names } = useScene();
  const { act, chosen, folded, words, draftId, source } = scene;
  const open = chosen?.path === undefined ? chosen?.ids[0] : undefined;
  const rows = sceneRows(blocks, words, folded, open);
  /** below which step the settings are: below the last one of several, so that nothing moves away under the mouse */
  const settled = chosen && (chosen.path === undefined ? chosen.ids[chosen.ids.length - 1] : chosen.ids[0]);
  const last = blocks[blocks.length - 1];
  const sameList = (other: ListRef) => other?.block === list?.block && other?.path === list?.path;
  const end = list ? `${list.block}>${list.path}` : 'scene';
  const problemOf = (ids: string[]) => ids.flatMap((id) => problems.get(id) ?? []).join('\n');
  const isPicked = (id: string) => !!chosen && chosen.path === undefined && chosen.ids.includes(id);
  const dropOn = (id: string) => (drop && 'id' in drop && drop.id === id ? drop.side : '');
  const dropChip = (id: string) => (drop && 'onto' in drop && drop.onto === id ? 'onto' : dropOn(id));

  let spoke = '';
  const draw = (row: SceneRow) => {
    if (row.kind !== 'line') {
      if (row.kind !== 'chips') spoke = '';
      if (row.kind === 'heading') return <Heading id={row.id} label={row.label} hidden={row.hidden} />;
      if (row.kind === 'timeline') return <TogetherLine block={row.block} width={width - 16} />;
      if (row.kind === 'paths') return <ScenePaths block={row.block} paths={row.paths} width={width - 16} depth={depth} />;
      return (
        <div className="chips">
          {row.steps.map((step) => {
            const { icon, text } = chipOf(step, names);
            return <StepChip key={step.ids[0]} ids={step.ids.join()} icon={icon} text={text} problem={problemOf([...step.ids, ...partsOf(step.block)])} picked={isPicked(step.ids[0]) || partsOf(step.block).some(isPicked)} drop={dropChip(step.ids[0])} act={act} />;
          })}
        </div>
      );
    }
    const { block, id } = row;
    const key = speakerKeyOf(block.speaker);
    const same = spoke === key;
    spoke = key;
    return (
      <SceneLine
        id={id}
        words={words(block.text)}
        speaker={nameOf(block.speaker, source)}
        tone={block.speaker.type}
        same={same}
        notes={notesOf(block)}
        problem={problemOf([id])}
        empty={id === draftId}
        picked={isPicked(id)}
        gear={!side}
        drop={dropOn(id)}
        act={act}
      />
    );
  };
  const notesOf = (block: StudioLineBlock) =>
    [
      block.emotion,
      block.condition && `if ${describeCondition(block.condition, source.data)}`,
      block.effects.length ? `then ${block.effects.map((effect) => describeEffect(effect, source.data)).join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  return (
    <div className={`steps${width < 330 ? ' narrow' : ''}`}>
      {menu && sameList(menu.list) && menu.after === null && <OpenMenu />}
      {rows.map((row, i) => {
        // the last block of the row: what is added below goes behind it, and behind its paths
        const behind = row.kind === 'chips' ? row.steps[row.steps.length - 1].ids.slice(-1)[0] : row.id;
        const ids = row.kind === 'chips' ? row.steps.flatMap((step) => step.ids) : [row.id];
        const paths = (rows[i + 1]?.kind === 'paths' || rows[i + 1]?.kind === 'timeline') && rows[i + 1].id === behind;
        const settings =
          !side && row.kind !== 'heading' && chosen?.open && settled && (row.kind === 'timeline' ? row.id === settled || partsOf(row.block).includes(settled) : ids.includes(settled) && (row.kind !== 'paths' || row.block.kind === 'choice') && !(paths && rows[i + 1].kind === 'timeline' && behind === settled));
        return (
          <React.Fragment key={`${row.kind}${row.id}`}>
            <div className="row">
              {i === 0 && row.kind !== 'heading' && row.id !== draftId && (
                <button type="button" tabIndex={-1} className="plus first" title="Add a step before this" onClick={() => openMenu({ list, after: null })}>
                  ＋
                </button>
              )}
              {draw(row)}
              {!paths && row.kind !== 'heading' && behind !== draftId && (
                <button type="button" tabIndex={-1} className="plus" title="Add a step here" onClick={() => openMenu({ list, after: behind })}>
                  ＋
                </button>
              )}
            </div>
            {settings && (
              <div className="settings-below">
                <StepSettings />
              </div>
            )}
            {menu && !paths && row.kind !== 'heading' && sameList(menu.list) && menu.after === behind && <OpenMenu />}
          </React.Fragment>
        );
      })}
      {(!last || last.id !== draftId) && (
        <div className={`end${drop && 'end' in drop && drop.end === end ? ' drop-before' : ''}`} data-end={end} role="button" title="Click and write" onClick={() => act.writeAt({ list, after: last?.id ?? null })}>
          {depth ? 'Write, or /' : 'Write what is said, or / for anything else'}
          {!last && (
            <button
              type="button"
              tabIndex={-1}
              className="plus"
              title="Add a step here"
              onClick={(e) => {
                e.stopPropagation();
                openMenu({ list, after: null });
              }}
            >
              ＋
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const OpenMenu = () => {
  const { scene, menu, openMenu } = useScene();
  const [close] = useState(() => () => openMenu(undefined));
  return (
    <StepMenu
      onPick={(entry) => {
        close();
        if (menu) scene.act.insert(menu, entry);
      }}
      onClose={close}
    />
  );
};

/** The name of the part that follows; folding it hides that part */
const Heading = ({ id, label, hidden }: { id: string; label: string; hidden?: number }) => {
  const { scene } = useScene();
  const { act } = scene;
  const [typed, setTyped] = useState<string | null>(null);
  const store = () => {
    if (typed !== null && typed.trim() !== headingWords(label)) act.rename(id, typed);
    setTyped(null);
  };
  return (
    <div className="heading">
      <button type="button" tabIndex={-1} className="fold" aria-expanded={hidden === undefined} title={hidden === undefined ? 'Fold this part' : 'Show this part'} onClick={() => act.fold(id)}>
        {hidden === undefined ? '▾' : '▸'}
      </button>
      <input
        data-words={headingField(id)}
        aria-label="Heading"
        title="Names the part below it, for “back to”. Empty: no heading"
        value={typed ?? headingWords(label)}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={store}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            store();
            act.focus(id, 'start');
            act.choose(undefined);
          }
          if (e.key === 'Escape') {
            setTyped(null);
            act.focus(PAGE);
            act.choose({ ids: [id], anchor: id });
          }
        }}
      />
      {hidden !== undefined && <span className="muted">… {hidden} step{hidden === 1 ? '' : 's'}</span>}
    </div>
  );
};
