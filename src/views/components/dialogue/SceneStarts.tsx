import React, { useMemo, useState } from 'react';
import { getUntrackedObject } from 'react-tracked';
import type { StudioCondition } from '@modelEntities/worldLogic';
import type { StudioWorldStateEntry } from '@modelEntities/worldState';
import { OptionalCondition } from '@components/database/quest/design/designFields';
import { describeCondition } from '@components/world/event/commands/world/worldCommandSummary';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { conditionProblems } from '@components/worldLogic/ConditionEditor';
import { PickSelect } from '@components/worldLogic/PickSelect';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useMemoryEdits } from '@hooks/useMemoryEdits';
import { useOpenUsage, useProjectUsage } from '@hooks/useProjectUsage';
import { useGlobalState } from '@src/GlobalStateProvider';
import { memoryReferenceProblems } from '@utils/lines/lineProblems';
import { situationProblem } from '@utils/memory/situations';
import { sceneStarts, startWhen, type SceneStart, type StartWhere } from '@utils/memory/sceneStarts';
import { ScenePick } from './ScenePick';

// "A scene starts here" on the card of a spot or area, and "What starts it" on the page of a scene (H5.3). Both write situations of Memory.

/** Folder of Memory for situations made here */
const FOLDER = 'scene_starts';
const useStarts = (data: WorldLogicData) => {
  const [state] = useGlobalState();
  // the project itself: what is read here is written back, and must not be a proxy (see useScenePlay)
  const projectData = getUntrackedObject(state.projectData) ?? state.projectData;
  const edits = useMemoryEdits();
  const starts = useMemo(() => sceneStarts(projectData.worldStates), [projectData.worldStates]);
  const nameOf = (where: StartWhere) => (where.kind === 'map' ? data.mapName(where.map) : data.places.find(({ id }) => id === where.place)?.label ?? 'a place');
  const create = (scene: string, where: StartWhere) => edits.create({ kind: 'situation', name: `${nameOf(where)}: ${scene}`.replace(/\//g, ' '), folder: FOLDER, when: startWhen(where, null), scene });
  return { starts, edits, create };
};

const Often = ({ every, onChange }: { every: boolean; onChange: (every: boolean) => void }) => (
  <select aria-label="How often" value={every ? 'every' : 'once'} onChange={(e) => onChange(e.target.value === 'every')}>
    <option value="once">only the first time</option>
    <option value="every">every time</option>
  </select>
);

const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' };
type StartProps = { start: SceneStart; data: WorldLogicData; children: React.ReactNode };
/** One start: what differs between the two pages (`children`), how often, what else has to be true */
const Start = ({ start, data, children }: StartProps) => {
  const edits = useMemoryEdits();
  const open = useOpenUsage();
  const { byUid } = useProjectUsage();
  const change = (patch: Partial<StudioWorldStateEntry>) => edits.change(start.uid, (entry) => ({ ...entry, ...patch }));
  const { where, only } = start;
  const uses = byUid.get(start.uid)?.length ?? 0;
  const remove = async () => {
    if (!uses || (await askConfirm(`“${start.name}” is also asked in ${uses} place${uses === 1 ? '' : 's'}. Delete it there too? Those Whens are never true then.`))) edits.remove(start.uid);
  };
  const broken = situationProblem(start.when, data);
  const problems = [...new Set([...(broken ? [broken] : []), ...conditionProblems(start.when, 'when'), ...memoryReferenceProblems([start.when], data)])];
  return (
    <div data-start={start.uid} style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
      <div style={ROW}>
        {children}
        <Often every={start.every} onChange={(every) => change({ repeat: every ? 'every' : 'once' })} />
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 2 }}>
          <button type="button" title={`It is the situation “${start.name}” of World › Memory: there it can also have a Then`} onClick={() => open({ source: 'memory', name: start.name, uid: start.uid })}>
            In Memory
          </button>
          <button type="button" aria-label="Does not start the scene any more" title="Does not start the scene any more" onClick={() => void remove()}>
            ✕
          </button>
        </span>
      </div>
      {where && <OptionalCondition label="Only when" none="At any point of the story." value={only} onChange={(next: StudioCondition | null) => change({ when: startWhen(where, next) })} data={data} />}
      {problems.map((problem) => (
        <div key={problem} className="warn">
          ⚠ {problem}
        </div>
      ))}
    </div>
  );
};

const HOW = 'It starts as soon as the player has made the step and nobody is talking. To try it in the game, walk in from outside.';

/** On the card of a spot or area: the scenes that start when the player walks into it */
export const ScenesOfPlace = ({ place, suggested, data }: { place: string; suggested: string; data: WorldLogicData }) => {
  const { starts, edits, create } = useStarts(data);
  const [adding, setAdding] = useState(false);
  const here = starts.filter(({ where }) => where?.kind === 'inside' && where.place === place);
  return (
    <>
      {here.map((start) => (
        <Start key={start.uid} start={start} data={data}>
          <ScenePick value={start.scene} options={data.conversations} suggested={suggested} onChange={(scene) => edits.change(start.uid, (entry) => ({ ...entry, scene }))} />
        </Start>
      ))}
      {adding ? (
        <div style={{ ...ROW, padding: '6px 0', borderTop: '1px solid var(--line)' }}>
          <ScenePick
            value=""
            options={data.conversations}
            suggested={suggested}
            onChange={(scene) => {
              if (scene) create(scene, { kind: 'inside', place });
              setAdding(false);
            }}
          />
          <button type="button" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)}>
          ＋ A scene starts here
        </button>
      )}
      <div className="muted" style={{ marginTop: 4 }}>{here.length ? HOW : 'When the player walks in, without talking to anyone.'}</div>
    </>
  );
};

type WherePickProps = { where: StartWhere | undefined; kind: StartWhere['kind']; onKind: (kind: StartWhere['kind']) => void; onChange: (where: StartWhere) => void; data: WorldLogicData };
const WherePick = ({ where, kind, onKind, onChange, data }: WherePickProps) => (
  <>
    <span>When the player</span>
    <select aria-label="What the player does" value={kind} onChange={(e) => onKind(e.target.value as StartWhere['kind'])}>
      <option value="inside">walks into</option>
      <option value="map">comes to the map</option>
    </select>
    {kind === 'inside' ? (
      <PickSelect label="Spot or area" required options={data.places} value={where?.kind === 'inside' ? where.place : ''} onChange={(place) => place && onChange({ kind, place })} />
    ) : (
      <PickSelect label="Map" required options={data.maps.map(({ id, label }) => ({ id: String(id), label }))} value={where?.kind === 'map' ? String(where.map) : ''} onChange={(map) => map && onChange({ kind, map: Number(map) })} />
    )}
  </>
);

/** On the page of a scene: what starts it by itself */
export const StartsOfScene = ({ scene, data }: { scene: string; data: WorldLogicData }) => {
  const { starts, edits, create } = useStarts(data);
  /** a start whose place is still to be picked */
  const [adding, setAdding] = useState<StartWhere['kind'] | undefined>();
  const own = starts.filter((start) => start.scene === scene);
  return (
    <section aria-label="It starts by itself" style={{ background: 'var(--panel)', borderRadius: 10, padding: 10, marginBottom: 12, maxWidth: 760 }}>
      <h3 style={{ margin: '0 0 4px' }}>It starts by itself</h3>
      {own.map((start) => (
        <Start key={start.uid} start={start} data={data}>
          {start.where ? (
            <StartWherePick key={start.where.kind} start={start} data={data} onChange={(where) => edits.change(start.uid, (entry) => ({ ...entry, when: startWhen(where, start.only) }))} />
          ) : (
            <span>When this becomes true: {describeCondition(start.when, data)}</span>
          )}
        </Start>
      ))}
      {adding ? (
        <div style={{ ...ROW, padding: '6px 0', borderTop: '1px solid var(--line)' }}>
          <WherePick
            where={undefined}
            kind={adding}
            onKind={setAdding}
            data={data}
            onChange={(where) => {
              create(scene, where);
              setAdding(undefined);
            }}
          />
          <button type="button" onClick={() => setAdding(undefined)}>
            Cancel
          </button>
          {adding === 'inside' && !data.places.length && <span className="warn">No map has a spot or area yet: World › Maps, click a tile, then “Area”.</span>}
        </div>
      ) : (
        <button type="button" onClick={() => setAdding('inside')}>
          ＋ When the player walks somewhere…
        </button>
      )}
      <div className="muted" style={{ marginTop: 4 }}>{own.length ? HOW : 'Without talking to anyone. For any other moment make a situation in World › Memory and let it play this scene.'}</div>
    </section>
  );
};
/** Another kind of place is only taken once the place is picked */
const StartWherePick = ({ start, data, onChange }: { start: SceneStart; data: WorldLogicData; onChange: (where: StartWhere) => void }) => {
  const [kind, setKind] = useState<StartWhere['kind']>(start.where?.kind ?? 'inside');
  return <WherePick where={start.where} kind={kind} onKind={setKind} onChange={onChange} data={data} />;
};
