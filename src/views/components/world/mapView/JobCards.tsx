import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudioMap } from '@modelEntities/map';
import { zoneSubject } from '@modelEntities/eventPlacements';
import type { StudioLine } from '@modelEntities/line';
import { PERSON_JOBS, type JobOf, type StudioJob, type StudioPersonJobKind } from '@modelEntities/job';
import { OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { CommitInput, TextField } from '@components/worldLogic/WorldShell';
import { useGlobalState, type SelectedDataIdentifier } from '@src/GlobalStateProvider';
import { addArea } from '@utils/map/mapEdits';
import { addJob, changeJob, jobFile, removeJob, setJobText, shopFromCard, type JobOwner } from '@utils/map/mapJobs';
import { thingRef } from '@utils/map/mapEdits';
import { Part } from './cardParts';
import type { AreaTool } from './MapCanvas';
import { RestForm } from './RestForm';
import type { MapView } from './useMapView';
import { WareList } from './WareList';

export const JOB_LABELS: Record<StudioPersonJobKind, string> = { trainer: 'Trainer', shop: 'Shop', healer: 'Healer', blocks: 'Blocks the path', rest: 'Rest or wait here' };
export const JOB_ICONS: Record<StudioPersonJobKind, string> = { trainer: '⚔', shop: '🛒', healer: '✚', blocks: '⛔', rest: '🛏' };

export const useOpenPage = () => {
  const [, setState] = useGlobalState();
  const navigate = useNavigate();
  return (field: Exclude<keyof SelectedDataIdentifier, 'pokemon' | 'textInfo'>, id: string, path: string) => {
    setState((current) => ({ ...current, selectedDataIdentifier: { ...current.selectedDataIdentifier, [field]: id } }));
    navigate(path);
  };
};

type FormProps<T extends StudioJob> = { view: MapView; owner: JobOwner; index: number; job: T; set: (change: Partial<T>) => void };

/** Words of a job, in the dialog file of the map or the character */
export const JobWords = ({ view, owner, index, job, field, label, example }: { view: MapView; owner: JobOwner; index: number; job: StudioJob; field: string; label: string; example?: string }) => {
  const id = (job as Record<string, unknown>)[field] as number | null;
  return (
    <label title="{player} shows the player's name. Leave an empty line to start the next message box." style={{ display: 'block', margin: '6px 0' }}>
      <span className="muted">{label}</span>
      <TextField
        key={`${field}${id ?? ''}`}
        multiline
        ariaLabel={label}
        placeholder={example}
        value={id === null ? '' : view.text(jobFile(view.projectData, owner), id)}
        onCommit={(text) => view.change((draft) => setJobText(draft, owner, index, field, text))}
      />
    </label>
  );
};

const giftOf = (line: StudioLine) => line.then.find((effect) => effect.kind === 'give_item');
/** The order in which a talk goes, when there is more than words */
const talkOrder = (jobs: StudioJob[]) => {
  const has = (kind: StudioPersonJobKind) => jobs.some((job) => job.kind === kind);
  return [has('blocks') && 'blocks the path', has('trainer') && 'fights', 'says their words', has('shop') ? 'opens the shop' : has('healer') ? 'heals' : has('rest') && 'offers to stay'].filter(Boolean).join(' → ');
};

type PartProps = {
  view: MapView;
  owner: JobOwner;
  jobs: StudioJob[];
  /** the character's place this card is about */
  place?: string;
  /** their own lines: gifts are among them */
  lines: StudioLine[];
  onGift: () => void;
  onOpenLine: (key: number) => void;
  setTool: (tool: AreaTool) => void;
};

/** "Does": what someone does besides talking. A gift is one of their lines, listed here too */
export const JobsPart = ({ view, owner, jobs, place = '', lines, onGift, onOpenLine, setTool }: PartProps) => {
  const { data } = view;
  const gifts = lines.filter(giftOf);
  const add = (kind: string) => {
    if (kind === 'gift') onGift();
    else if (kind) view.change((draft) => addJob(draft, owner, kind as StudioPersonJobKind, kind === 'blocks' ? { place } : {}));
  };
  return (
    <Part
      title="Does"
      extra={
        <select aria-label="Add a job" value="" onChange={(e) => add(e.target.value)}>
          <option value="">＋ Add…</option>
          <option value="gift">🎁 Gives an item</option>
          {PERSON_JOBS.map((kind) => (
            <option key={kind} value={kind}>
              {JOB_ICONS[kind]} {JOB_LABELS[kind]}
            </option>
          ))}
        </select>
      }
    >
      {!jobs.length && !gifts.length && <span className="muted">Only talks.</span>}
      {gifts.map((line) => {
        const gift = giftOf(line);
        return (
          <div key={line.key} data-gift={line.key} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '4px 0' }}>
            <span style={{ flex: 1 }}>
              🎁 Gives {gift?.kind === 'give_item' ? `${gift.item ? data.itemName(gift.item) : 'an item (pick it)'}${gift.count > 1 ? ` × ${gift.count}` : ''}` : ''}{' '}
              <span className="muted">{line.repeat === 'once' ? 'once' : line.repeat === 'daily' ? 'once a day' : line.repeat === 'visit' ? 'every visit' : 'every time'}</span>
            </span>
            <button type="button" onClick={() => onOpenLine(line.key)}>
              Open
            </button>
          </div>
        );
      })}
      {jobs.map((job, index) => {
        if (job.kind === 'sign' || job.kind === 'door' || job.kind === 'item') return null;
        const elsewhere = job.kind === 'blocks' && !!job.place && job.place !== place;
        const set = (change: Partial<StudioJob>) => view.change((draft) => changeJob(draft, owner, index, change));
        const form = { view, owner, index, set: set as never };
        return (
          <div key={index} data-job={job.kind} style={{ background: 'var(--card)', borderRadius: 8, padding: 8, margin: '6px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <strong style={{ flex: 1 }}>
                {JOB_ICONS[job.kind]} {JOB_LABELS[job.kind]}
              </strong>
              <button type="button" className="danger" aria-label={`Remove: ${JOB_LABELS[job.kind]}`} onClick={() => view.change((draft) => removeJob(draft, owner, index))}>
                ✕
              </button>
            </div>
            {elsewhere ? (
              <div className="muted">At another of their places.</div>
            ) : (
              <>
                {job.kind === 'trainer' && <TrainerForm {...form} job={job} />}
                {job.kind === 'shop' && <ShopForm {...form} job={job} />}
                {job.kind === 'healer' && <HealerForm {...form} job={job} />}
                {job.kind === 'rest' && <RestForm {...form} job={job} />}
                {job.kind === 'blocks' && <BlocksForm {...form} job={job} setTool={setTool} />}
                {job.kind !== 'blocks' && <OptionalCondition label="Only when" none="Does this at any time." value={job.when} onChange={(when) => set({ when })} data={data} />}
              </>
            )}
          </div>
        );
      })}
      {jobs.length > 0 && <div className="muted">When the player talks: {talkOrder(jobs)}.</div>}
    </Part>
  );
};

const TrainerForm = ({ view, owner, index, job, set }: FormProps<JobOf<'trainer'>>) => {
  const open = useOpenPage();
  const again = !job.rematch ? 'never' : 'days' in job.rematch ? 'days' : 'when';
  const named = 'character' in owner; // named characters matter by themselves, background trainers do not (P1.1)
  return (
    <>
      <Row label="Trainer">
        <PickSelect label="Trainer" required options={view.data.trainerOptions} value={job.trainer} onChange={(trainer) => set({ trainer })} />
        {job.trainer && (
          <button type="button" title="Their team, money and battle words" onClick={() => open('trainer', job.trainer, '/database/trainers')}>
            Team
          </button>
        )}
      </Row>
      <Row label="Sees">
        <NumberField label="Sees how far" value={job.sight} min={0} max={15} onChange={(sight) => set({ sight: sight ?? 0 })} />
        <span className="muted">{job.sight ? 'tiles ahead (yellow on the map), not through walls' : 'nobody: fights only when talked to'}</span>
      </Row>
      <JobWords view={view} owner={owner} index={index} job={job} field="before" label="Words before the fight" />
      <Row label="Rematch">
        <select
          aria-label="Rematch"
          value={again}
          onChange={(e) => set({ rematch: e.target.value === 'days' ? { days: 1 } : e.target.value === 'when' ? { when: { all: [] } } : null })}
        >
          <option value="never">never</option>
          <option value="days">after some days</option>
          <option value="when">when…</option>
        </select>
        {job.rematch && 'days' in job.rematch && (
          <>
            <NumberField label="Rematch days" value={job.rematch.days} min={1} max={999} onChange={(days) => set({ rematch: { days: days || 1 } })} /> <span className="muted">in-game days</span>
          </>
        )}
      </Row>
      {job.rematch && 'when' in job.rematch && (
        <OptionalCondition label="Rematch when" none="" value={job.rematch.when} onChange={(when) => set({ rematch: when ? { when } : null })} data={view.data} />
      )}
      {job.rematch && (
        <>
          <div className="muted">Asked for by talking to them, once in a visit of the map.</div>
          <JobWords view={view} owner={owner} index={index} job={job} field="again" label="Words before a rematch" example="empty = the same words" />
        </>
      )}
      <Row label="Remembered">
        <label title="A battle in which a Pokémon beat one of theirs, or fell, is a line in its life story: “Beat Vex”">
          <input type="checkbox" checked={job.remember ?? named} onChange={(e) => set({ remember: e.target.checked === named ? undefined : e.target.checked })} /> the player’s Pokémon will remember this battle
        </label>
      </Row>
      <div className="muted">Once beaten they say their lines. Give one a When › Memory › Won a battle against them for “You beat me fair and square”.</div>
    </>
  );
};

const ShopForm = ({ view, owner, index, job, set }: FormProps<JobOf<'shop'>>) => {
  const open = useOpenPage();
  const shop = view.projectData.shops?.[job.shop];
  return (
    <>
      <Row label="Shop">
        <PickSelect label="Shop" none="only what is below" options={view.data.shops} value={job.shop} onChange={(next) => set({ shop: next })} />
        {shop ? (
          <button type="button" title="What it sells, everywhere" onClick={() => open('shop', job.shop, '/database/shops')}>
            Open
          </button>
        ) : (
          <CommitInput
            ariaLabel="New shop"
            placeholder="or name a new one"
            value=""
            style={{ width: 130 }}
            onCommit={(name) => (name.trim() ? view.change((draft) => shopFromCard(draft, owner, index, name)) : undefined)}
          />
        )}
      </Row>
      {shop && <div className="muted">Sells {shop.items.length ? shop.items.map((ware) => view.data.itemName(ware.item)).slice(0, 6).join(', ') + (shop.items.length > 6 ? '…' : '') : 'nothing yet: open it'}.</div>}
      <div style={{ marginTop: 6 }}>Only here</div>
      <WareList value={job.extras} onChange={(extras) => set({ extras })} data={view.data} empty={shop ? 'Nothing more than the shop sells.' : 'Nothing yet.'} />
    </>
  );
};

const HealerForm = ({ view, owner, index, job, set }: FormProps<JobOf<'healer'>>) => (
  <>
    <JobWords view={view} owner={owner} index={index} job={job} field="ask" label="Question first" example="Shall I heal your Pokémon? Empty = no question" />
    <JobWords view={view} owner={owner} index={index} job={job} field="after" label="Words after healing" />
    <Row label="Jingle">
      <ProjectFileField label="Jingle" folder="audio/me" extensions={['.ogg', '.mp3', '.wav', '.mid']} value={job.sound} onChange={(sound) => set({ sound })} />
    </Row>
    <label style={{ display: 'block' }}>
      <input type="checkbox" checked={job.returnHere} onChange={(e) => set({ returnHere: e.target.checked })} /> the player wakes up here after losing
    </label>
  </>
);

const BlocksForm = ({ view, owner, index, job, set, setTool }: FormProps<JobOf<'blocks'>> & { setTool: (tool: AreaTool) => void }) => {
  const file = view.projectData.eventPlacements?.[view.map.dbSymbol];
  const subject = (key: string) => zoneSubject(view.map.dbSymbol, key);
  const areas = (file?.areas ?? []).map((area) => ({ id: subject(area.key), label: area.name || area.key }));
  const spots = (file?.spots ?? []).map((spot) => ({ id: subject(spot.key), label: spot.name || spot.key }));
  const draw = () =>
    setTool({
      use: (draft, rect) => {
        const id = addArea(draft, view.map.dbSymbol, [rect], 'guarded');
        const ref = thingRef(id);
        if (ref?.kind === 'a') changeJob(draft, owner, index, { area: subject(ref.key) });
      },
    });
  return (
    <>
      <OptionalCondition label="Until" none="For ever. Say when the way is free:" value={job.until} onChange={(until) => set({ until })} data={view.data} />
      <JobWords view={view} owner={owner} index={index} job={job} field="text" label="Words while the way is blocked" />
      <Row label="Guards">
        <PickSelect label="Guarded area" none="only the tile they stand on" options={areas} value={job.area} onChange={(area) => set({ area })} />
        <button type="button" onClick={draw}>
          ▦ Draw
        </button>
      </Row>
      {job.area && <div className="muted">Stepping into it makes them speak, and the player walks one step back.</div>}
      <Row label="Then">
        <select aria-label="Once the way is free" value={job.after} onChange={(e) => set({ after: e.target.value as typeof job.after })}>
          <option value="leaves">leaves</option>
          <option value="aside">steps aside</option>
          <option value="stays">stays and talks</option>
        </select>
        {job.after === 'aside' && <PickSelect label="Steps aside to" none="a free tile beside them" options={spots} value={job.aside} onChange={(aside) => set({ aside })} />}
      </Row>
      {job.after !== 'stays' && <div className="muted">Out of the player's sight, or in front of them when talked to or walked into.</div>}
    </>
  );
};

/** A door or passage: where it leads, when it is open */
export const DoorPart = ({ view, uid, job, map, arrival, onPick, onGo }: { view: MapView; uid: number; job: JobOf<'door'>; map: StudioMap; arrival: React.ReactNode; onPick: () => void; onGo?: () => void }) => {
  const owner = { map: map.dbSymbol, uid };
  const set = (change: Partial<JobOf<'door'>>) => view.change((draft) => changeJob(draft, owner, 0, change));
  const [asking, setAsking] = useState(false);
  return (
    <Part title="Leads to">
      <div style={{ marginBottom: 6 }}>{arrival}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        <button type="button" className={job.to ? undefined : 'primary'} onClick={onPick}>
          {job.to ? 'Lead somewhere else…' : 'Choose where…'}
        </button>
        {onGo && (
          <button type="button" onClick={onGo}>
            Go there →
          </button>
        )}
        {job.to && (
          <button
            type="button"
            disabled={asking}
            onClick={() => {
              setAsking(true);
              void askConfirm('This door will lead nowhere. The door on the other side stays as it is.', 'Lead nowhere').then((ok) => {
                setAsking(false);
                if (ok) set({ to: null });
              });
            }}
          >
            Nowhere
          </button>
        )}
      </div>
      <OptionalCondition label="Open when" none="Always open." value={job.when} onChange={(when) => set({ when })} data={view.data} />
      {job.when && <JobWords view={view} owner={owner} index={0} job={job} field="locked" label="Words when it is locked" />}
      <Row label="Sound">
        <ProjectFileField label="Sound" folder="audio/se" extensions={['.ogg', '.mp3', '.wav']} value={job.sound} onChange={(sound) => set({ sound })} />
      </Row>
    </Part>
  );
};

export const ItemPart = ({ view, uid, job }: { view: MapView; uid: number; job: JobOf<'item'> }) => {
  const set = (change: Partial<JobOf<'item'>>) => view.change((draft) => changeJob(draft, { map: view.map.dbSymbol, uid }, 0, change));
  return (
    <Part title="Item">
      <Row label="Item">
        <PickSelect label="Item" required options={view.data.itemOptions} value={job.item} onChange={(item) => set({ item })} />
      </Row>
      <Row label="How many">
        <NumberField label="How many" value={job.count} min={1} max={999} onChange={(count) => set({ count: count || 1 })} />
      </Row>
      <label style={{ display: 'block' }}>
        <input type="checkbox" checked={job.hidden} onChange={(e) => set({ hidden: e.target.checked })} /> hidden: nothing to see, the item finder points at it
      </label>
      <div className="muted" style={{ marginTop: 4 }}>
        Picked up from the tile next to it, then gone for good. When the bag is full it stays.
      </div>
    </Part>
  );
};
