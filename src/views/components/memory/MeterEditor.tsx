import React from 'react';
import { bandIndex, NEW_METER, sortedBands, type StudioMeter, type StudioMeterBand, type StudioMeterDaily, type StudioMeterShow, type StudioWorldStateEntry } from '@modelEntities/worldState';
import { EffectsFold, OptionalCondition, Row } from '@components/database/quest/design/designFields';
import { askConfirm } from '@components/worldLogic/askConfirm';
import { NumberField } from '@components/worldLogic/fields';
import { PickSelect } from '@components/worldLogic/PickSelect';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { CommitInput, TextField, WorldSection } from '@components/worldLogic/WorldShell';
import type { MemoryEdits } from '@hooks/useMemoryEdits';
import type { MemoryUse } from '@utils/quests/questUsage';

type Props = { entry: StudioWorldStateEntry; edits: MemoryEdits; data: WorldLogicData; uses: MemoryUse[]; text: (id: number | null) => string };

const COLORS = ['#7a4b4b', '#7a684b', '#5d7a4b', '#4b7a72', '#4b5d7a', '#6a4b7a'];
const whole = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text.trim()) : undefined);
const withMeter = (entry: StudioWorldStateEntry, change: (meter: StudioMeter) => StudioMeter): StudioWorldStateEntry => ({ ...entry, meter: change(entry.meter ?? NEW_METER) });
const withBand = (key: string, patch: Partial<StudioMeterBand>) => (entry: StudioWorldStateEntry) =>
  withMeter(entry, (meter) => ({ ...meter, bands: meter.bands.map((band) => (band.key === key ? { ...band, ...patch } : band)) }));

/** What a number needs to be a meter: named ranges, a change per day, something the player may see */
export const MeterEditor = (props: Props) => {
  const { entry, edits, data } = props;
  const meter = entry.meter ?? NEW_METER;
  const setDaily = (daily: StudioMeterDaily | null) => edits.change(entry.uid, (current) => withMeter(current, (m) => ({ ...m, daily })));
  return (
    <>
      <Bands {...props} />
      {/* a number that moves in every boxed Pokémon each midnight needs a rule of its own, which comes with the camp (P2) */}
      {(entry.scope !== 'pokemon' || meter.daily) && (
        <WorldSection title="Each day" hint={entry.scope === 'global' ? undefined : `Only for ${entry.scope}s whose value was changed at least once.`}>
          <Daily daily={meter.daily} onChange={setDaily} data={data} />
        </WorldSection>
      )}
      <Shown {...props} />
    </>
  );
};

const Bands = ({ entry, edits, data, uses, text }: Props) => {
  const bands = sortedBands(entry);
  const names = new Map(data.bands(entry).map(({ key, name }) => [key, name]));
  const { min, max } = entry;
  const low = min ?? Math.min(Number(entry.default), bands[0]?.from ?? 0);
  const high = max ?? Math.max(Number(entry.default), (bands[bands.length - 1]?.from ?? 0) * 1.3, low + 1);
  const start = Number(entry.default);
  const add = () =>
    edits.change(entry.uid, (current) =>
      withMeter(current, (meter) => {
        const sorted = sortedBands({ meter });
        const last = sorted[sorted.length - 1];
        const from = !last ? current.min ?? 0 : current.max !== undefined && last.from < current.max ? last.from + Math.max(1, Math.round((current.max - last.from) / 2)) : last.from + 10;
        return { ...meter, bands: [...meter.bands, { key: `b${meter.nextBand}`, from, name: null, then: [] }], nextBand: meter.nextBand + 1 };
      }),
    );
  /** questions and quest goals that name this band */
  const naming = (key: string) => uses.filter(({ what }) => what && ((what.kind === 'state' && what.op.startsWith('band_') && what.value === key) || (what.kind === 'happened' && what.detail === key))).length;
  const remove = async (key: string) => {
    const count = naming(key);
    if (count && !(await askConfirm(`${count} question${count === 1 ? ' asks' : 's ask'} about “${names.get(key)}”. Without it ${count === 1 ? 'it is' : 'they are'} false. Delete it?`))) return;
    edits.change(entry.uid, (current) => withMeter(current, (meter) => ({ ...meter, bands: meter.bands.filter((band) => band.key !== key) })));
  };
  return (
    <WorldSection title="Bands" hint="Named ranges. A When asks for the name (“is at least Cold”), so the numbers can be tuned later without touching any line.">
      {bands.length > 0 && (
        <div aria-label="Scale" style={{ display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', margin: '4px 0 10px', fontSize: 11 }}>
          {bands.map((band, i) => {
            const from = i ? Math.max(low, band.from) : low;
            const to = Math.min(high, bands[i + 1]?.from ?? high);
            return (
              <div
                key={band.key}
                title={`${names.get(band.key)}: ${i ? band.from : min ?? '…'} to ${bands[i + 1] ? bands[i + 1].from - 1 : max ?? '…'}`}
                style={{ flex: `${Math.max(to - from, (high - low) / 40)} 1 0`, minWidth: 6, background: COLORS[i % COLORS.length], color: '#fff', overflow: 'hidden', whiteSpace: 'nowrap', textAlign: 'center', lineHeight: '22px', outline: bandIndex(bands, start) === i ? '2px solid rgba(255,255,255,.7)' : undefined, outlineOffset: -2 }}
              >
                {names.get(band.key)}
              </div>
            );
          })}
        </div>
      )}
      {!bands.length && <div className="muted">None yet. Example for a debt: from 0 Clear, from 1 Owing, from 500 Pressed.</div>}
      {bands.map((band, i) => (
        <div key={band.key} data-band={band.key} style={{ borderTop: i ? '1px solid var(--line)' : undefined, padding: '4px 0' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="muted">from</span>
            <CommitInput
              ariaLabel="From"
              style={{ width: 70 }}
              value={String(band.from)}
              onCommit={(value) => {
                const from = whole(value);
                if (from !== undefined) edits.change(entry.uid, withBand(band.key, { from }));
              }}
            />
            <TextField ariaLabel="Name of the band" placeholder="name, e.g. Cold" value={text(band.name)} style={{ width: 170 }} onCommit={(value) => edits.setText(entry.uid, band.name, value, (current, id) => withBand(band.key, { name: id })(current))} />
            {bandIndex(bands, start) === i && <span className="muted">starts here</span>}
            <button type="button" className="danger" title="Delete this band" style={{ marginLeft: 'auto' }} onClick={() => void remove(band.key)}>
              ✕
            </button>
          </div>
          <EffectsFold silent title="When it gets here, then" value={band.then} data={data} onChange={(then) => edits.change(entry.uid, withBand(band.key, { then }))} />
        </div>
      ))}
      <button type="button" style={{ marginTop: 6 }} onClick={add}>
        ＋ Band
      </button>
    </WorldSection>
  );
};

const Daily = ({ daily, onChange, data }: { daily: StudioMeterDaily | null; onChange: (daily: StudioMeterDaily | null) => void; data: WorldLogicData }) => {
  const set = (patch: Partial<StudioMeterDaily>) => daily && onChange({ ...daily, ...patch });
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select
          aria-label="Each day"
          value={daily?.way ?? ''}
          onChange={(e) => {
            const way = e.target.value as StudioMeterDaily['way'] | '';
            onChange(way ? { by: 1, unit: 'number', to: 0, when: null, ...daily, way } : null);
          }}
        >
          <option value="">it does not change by itself</option>
          <option value="up">it goes up</option>
          <option value="down">it goes down</option>
          <option value="toward">it moves towards…</option>
        </select>
        {daily && (
          <>
            {daily.way === 'toward' && <NumberField label="Towards" value={daily.to} onChange={(to) => set({ to: to ?? 0 })} />}
            by <NumberField label="By" value={daily.by} min={1} onChange={(by) => set({ by: by ?? 1 })} />
            <select aria-label="Unit" value={daily.unit} onChange={(e) => set({ unit: e.target.value as StudioMeterDaily['unit'] })}>
              <option value="number">a day</option>
              <option value="percent">{daily.way === 'toward' ? '% of the way a day' : '% a day'}</option>
            </select>
          </>
        )}
      </div>
      {daily && (
        <>
          {daily.unit === 'percent' && <div className="muted">Rounded up, so it always changes by at least 1.</div>}
          <OptionalCondition label="Only while" none="Every day." value={daily.when} data={data} onChange={(when) => set({ when })} />
        </>
      )}
    </>
  );
};

const Shown = ({ entry, edits, data, text }: Props) => {
  const { show } = entry.meter ?? NEW_METER;
  const set = (patch: Partial<StudioMeterShow>) => edits.change(entry.uid, (current) => withMeter(current, (meter) => ({ ...meter, show: { ...meter.show, ...patch } })));
  const people = data.speakers.filter(({ key }) => !key.startsWith('@'));
  const bands = data.bands(entry);
  const title = (text(show.title).trim() || entry.label || entry.key).replace('{who}', people[0]?.name ?? 'Doran');
  const start = Number(entry.default);
  const example = show.as === 'word' ? `${title}: ${bands[bandIndex(bands, start)]?.name ?? '?'}` : show.as === 'number' ? `${title}: ${start} (+5)` : `${title} +5`;
  return (
    <WorldSection title="Player sees it">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select aria-label="Player sees it" value={show.see} onChange={(e) => set({ see: e.target.value as StudioMeterShow['see'], ...(e.target.value === 'when' && !show.when && { when: { all: [] } }) })}>
          <option value="never">never</option>
          <option value="always">always</option>
          <option value="when">while…</option>
        </select>
        {show.see !== 'never' && (
          <>
            as{' '}
            <select aria-label="Shown as" value={show.as} onChange={(e) => set({ as: e.target.value as StudioMeterShow['as'] })}>
              <option value="word">a word (its band)</option>
              <option value="number">a number</option>
              <option value="bar">a bar</option>
            </select>
          </>
        )}
      </div>
      {show.see === 'when' && <OptionalCondition label="While" none="" value={show.when ?? { all: [] }} data={data} onChange={(when) => (when ? set({ when }) : set({ see: 'always', when: null }))} />}
      {show.see !== 'never' && (
        <>
          {entry.scope === 'character' && (
            <Row label="Of">
              {show.who.map((who) => (
                <button key={who} type="button" title="Not this one" onClick={() => set({ who: show.who.filter((other) => other !== who) })}>
                  {data.speakerName(who)} ✕
                </button>
              ))}
              <PickSelect label="Of whom" none={show.who.length ? '＋ and…' : 'everyone (or only…)'} options={people.filter(({ key }) => !show.who.includes(key)).map(({ key, name }) => ({ id: key, label: name }))} value="" onChange={(who) => who && set({ who: [...show.who, who] })} />
            </Row>
          )}
          <Row label="Called">
            <TextField ariaLabel="Name for the player" placeholder={entry.label || entry.key} value={text(show.title)} style={{ width: 220 }} onCommit={(value) => edits.setText(entry.uid, show.title, value, (current, id) => withMeter(current, (meter) => ({ ...meter, show: { ...meter.show, title: id } })))} />
            {entry.scope !== 'global' && <span className="muted">{'{who}'} becomes the {entry.scope}’s name</span>}
          </Row>
          <label>
            <input type="checkbox" checked={show.message} onChange={(e) => set({ message: e.target.checked })} /> short message in the corner when {show.as === 'word' ? 'the word' : 'it'} changes
          </label>
          {show.message && (
            <div style={{ marginTop: 6 }}>
              <span aria-label="Example" style={{ background: '#fff', color: '#222', borderRadius: 4, padding: '2px 8px' }}>
                {example}
              </span>
            </div>
          )}
          <div className="muted" style={{ marginTop: 6 }}>
            {entry.scope === 'pokemon' ? 'It stands on top of the Life page of each Pokémon whose value was changed at least once' : 'It is also in the journal, on the page behind Y'}{entry.scope === 'pokemon' || entry.scope === 'global' || show.who.length ? '' : `, for every ${entry.scope} whose value was changed at least once`}.
          </div>
        </>
      )}
    </WorldSection>
  );
};
