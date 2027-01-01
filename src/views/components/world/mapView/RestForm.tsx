import React from 'react';
import { REST_PRESETS, type JobOf } from '@modelEntities/job';
import { PERIODS } from '@modelEntities/worldLogic';
import { Fold, Row } from '@components/database/quest/design/designFields';
import { ScenePick, toSceneName, useCreateEvening } from '@components/dialogue/ScenePick';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import { ProjectFileField } from '@components/worldLogic/ProjectFileField';
import { useClock } from '@hooks/useClock';
import type { JobOwner } from '@utils/map/mapJobs';
import { JobWords } from './JobCards';
import type { MapView } from './useMapView';

type Props = { view: MapView; owner: JobOwner; index: number; job: JobOf<'rest'>; set: (change: Partial<JobOf<'rest'>>) => void; /** a thing can be a campfire, whose picture moves (P2); a person cannot */ onCampfire?: () => void };

/** "Rest or wait here" (Habitat H3.2a): a bed, a bench, a campfire, or somebody at whose place one can stay. "Only when" is beside it, as with every job */
export const RestForm = ({ view, owner, index, job, set, onCampfire }: Props) => {
  const createEvening = useCreateEvening();
  const { clock } = useClock();
  const { data } = view;
  const { price } = job;
  const pays = !price ? 'nothing' : 'amount' in price ? 'money' : 'item';
  const name = 'character' in owner ? owner.character : `${owner.map}_${owner.uid}`;
  const preset = (Object.keys(REST_PRESETS) as (keyof typeof REST_PRESETS)[]).find((key) => {
    const { until, sameDay, heals } = REST_PRESETS[key];
    return sameDay === job.sameDay && heals === job.heals && until.join() === PERIODS.filter((period) => job.until.includes(period)).join();
  });
  return (
    <>
      <div style={{ display: 'flex', gap: 6, margin: '6px 0' }}>
        <button type="button" aria-pressed={preset === 'bed'} className={preset === 'bed' ? 'primary' : undefined} title="Until the next morning, heals everybody" onClick={() => set(REST_PRESETS.bed)}>
          As a bed
        </button>
        <button type="button" aria-pressed={preset === 'wait'} className={preset === 'wait' ? 'primary' : undefined} title="Until later the same day, heals nobody" onClick={() => set(REST_PRESETS.wait)}>
          As a place to wait
        </button>
        {onCampfire && (
          <button
            type="button"
            aria-pressed={preset === 'campfire'}
            className={preset === 'campfire' ? 'primary' : undefined}
            title="Until the next morning, for one of an item; heals half, nobody who has fallen; its picture moves"
            onClick={() => {
              set({ ...REST_PRESETS.campfire, price: price && 'item' in price ? price : { item: '', count: 1 } });
              onCampfire();
            }}
          >
            As a campfire
          </button>
        )}
      </div>
      <Row label="Until">
        {PERIODS.map((period) => (
          <label key={period} title={`${period} begins at ${clock[period] % 24}:00: see Clock, above the map`}>
            <input type="checkbox" checked={job.until.includes(period)} onChange={(e) => set({ until: PERIODS.filter((one) => (one === period ? e.target.checked : job.until.includes(one))) })} /> {period}
          </label>
        ))}
      </Row>
      <label style={{ display: 'block' }}>
        <input type="checkbox" checked={job.sameDay} onChange={(e) => set({ sameDay: e.target.checked })} /> only later the same day <span className="muted">(what is over is not offered)</span>
      </label>
      <Row label="Costs">
        <select
          aria-label="Costs"
          value={pays}
          onChange={(e) => set({ price: e.target.value === 'money' ? { amount: 50 } : e.target.value === 'item' ? { item: '', count: 1 } : null })}
        >
          <option value="nothing">nothing</option>
          <option value="money">money</option>
          <option value="item">an item</option>
        </select>
        {price && 'amount' in price && <NumberField label="How much money" value={price.amount} min={1} onChange={(amount) => set({ price: { amount: amount || 1 } })} />}
        {price && 'item' in price && (
          <>
            <PickSelect label="Item to pay with" required options={data.itemOptions} value={price.item} onChange={(item) => set({ price: { ...price, item } })} /> ×
            <NumberField label="How many to pay" value={price.count} min={1} onChange={(count) => set({ price: { ...price, count: count || 1 } })} />
          </>
        )}
      </Row>
      <Row label="Heals">
        <select aria-label="Heals" value={job.heals} onChange={(e) => set({ heals: e.target.value as typeof job.heals })}>
          <option value="full">everybody, fully</option>
          <option value="half">half of the HP, no one who has fainted</option>
          <option value="none">nobody</option>
        </select>
      </Row>
      <Fold title="Words" summary={job.ask === null && job.refused === null && job.poor === null ? 'the game’s own' : 'your own'}>
        <JobWords view={view} owner={owner} index={index} job={job} field="ask" label="Question; {price} is what it costs" example="Stay here until when?" />
        <JobWords view={view} owner={owner} index={index} job={job} field="refused" label="When it is not possible (Only when, or time stands still)" example="You can't rest now." />
        {price && <JobWords view={view} owner={owner} index={index} job={job} field="poor" label="When the player cannot pay" example={'amount' in price ? "You don't have enough money." : "You don't have what it takes."} />}
      </Fold>
      {onCampfire && preset === 'campfire' && !job.before && (
        <div style={{ margin: '2px 0 6px' }}>
          <button type="button" title="Makes an ordinary scene to begin with: the party gathers around the fire, and there is time for two things. All of it can be changed" onClick={() => set({ before: createEvening(data) })}>
            ＋ An evening at the fire
          </button>{' '}
          <span className="muted">a scene to begin with</span>
        </div>
      )}
      <Fold title="Scenes" summary={[job.before && `before: ${job.before}`, job.after && `afterwards: ${job.after}`].filter(Boolean).join(', ') || 'none'} startOpen={!!(job.before || job.after)}>
        <Row label="Before">
          <ScenePick value={job.before} options={data.conversations} none="none" suggested={toSceneName(`${name}_before_rest`)} character={'character' in owner ? owner.character : ''} onChange={(before) => set({ before })} />
        </Row>
        <Row label="Afterwards">
          <ScenePick value={job.after} options={data.conversations} none="none" suggested={toSceneName(`${name}_after_rest`)} character={'character' in owner ? owner.character : ''} onChange={(after) => set({ after })} />
        </Row>
        <div className="muted">Before: paid, but the time has not moved. Afterwards: it is later, everybody is where they are then. One that begins with a dark screen stays dark.</div>
      </Fold>
      <Row label="Jingle">
        <ProjectFileField label="Jingle" folder="audio/me" extensions={['.ogg', '.mp3', '.wav', '.mid']} value={job.sound} onChange={(sound) => set({ sound })} />
      </Row>
      <label style={{ display: 'block' }}>
        <input type="checkbox" checked={job.returnHere} onChange={(e) => set({ returnHere: e.target.checked })} /> the player wakes up here after losing
      </label>
    </>
  );
};
