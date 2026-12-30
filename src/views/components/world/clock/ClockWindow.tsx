import React, { useEffect, useRef, useState } from 'react';
import { clockProblem, DAY_LENGTHS, durationText, perHourOfPlay, type StudioClock } from '@modelEntities/clock';
import { PERIODS } from '@modelEntities/worldLogic';
import { DAYS } from '@components/worldLogic/ConditionEditor';
import { NumberField } from '@components/worldLogic/fields';
import type { WorldLogicData } from '@components/worldLogic/worldLogicData';
import { useClock } from '@hooks/useClock';

const LINE: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', margin: '8px 0' };
const Label = ({ children }: { children: React.ReactNode }) => <span style={{ width: 130, flex: 'none' }}>{children}</span>;
const NAMES: Record<(typeof PERIODS)[number], string> = { morning: 'Morning', day: 'Day', evening: 'Evening', night: 'Night' };

/** Meters that change each day, and what that is in an hour of play */
const DailyMeters = ({ clock, data }: { clock: StudioClock; data: WorldLogicData }) => {
  const rows = data.rows.flatMap(({ entry, name }) => (entry.meter?.daily ? [{ uid: entry.uid, name, daily: entry.meter.daily }] : []));
  if (!rows.length) return null;
  return (
    <div aria-label="Changes each day" style={{ margin: '6px 0 0 136px' }} className="muted">
      Changes each day, so it depends on this:
      {rows.map(({ uid, name, daily }) => {
        const unit = daily.unit === 'percent' ? ' %' : '';
        const sign = daily.way === 'up' ? '+' : daily.way === 'down' ? '−' : '';
        return (
          <div key={uid}>
            {name}: {sign}
            {daily.by}
            {unit}
            {daily.way === 'toward' ? ` towards ${daily.to}` : ''} a day, about {perHourOfPlay(daily.by, clock)}
            {unit} an hour of play
          </div>
        );
      })}
    </div>
  );
};

/** The one window about the time in the game (Habitat H3.2a) */
export const ClockWindow = ({ data, onClose }: { data: WorldLogicData; onClose: () => void }) => {
  const { clock, change } = useClock();
  const problem = clockProblem(clock);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  const check = (field: 'coloured' | 'stillInScenes' | 'inMenu', label: string, about: string) => (
    <label style={{ display: 'block', margin: '6px 0' }}>
      <input type="checkbox" checked={clock[field]} onChange={(e) => change({ [field]: e.target.checked })} /> {label} <span className="muted">{about}</span>
    </label>
  );
  return (
    <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-label="The clock" tabIndex={-1} style={{ width: 600, maxHeight: '90%', overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, padding: 18, boxShadow: '0 12px 40px rgba(0,0,0,.6)', outline: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h3 style={{ margin: 0, flex: 1 }}>🕗 The clock</h3>
          <button type="button" onClick={onClose}>
            Done
          </button>
        </div>
        <div style={LINE}>
          <Label>A day takes</Label>
          <select aria-label="A day takes" disabled={clock.computerClock} value={clock.dayMinutes} onChange={(e) => change({ dayMinutes: Number(e.target.value) })}>
            {[...new Set([...DAY_LENGTHS, clock.dayMinutes])].sort((a, b) => a - b).map((minutes) => (
              <option key={minutes} value={minutes}>
                {durationText(minutes)}
              </option>
            ))}
          </select>
          <span className="muted">of play; an hour of the game is {durationText(clock.dayMinutes / 24)}</span>
        </div>
        <DailyMeters clock={clock} data={data} />
        <div style={LINE}>
          <Label>A new game begins</Label>
          <input aria-label="A new game begins" type="time" disabled={clock.computerClock} value={clock.start} onChange={(e) => e.target.value && change({ start: e.target.value })} />
          <select aria-label="On which day" disabled={clock.computerClock} value={clock.weekday} onChange={(e) => change({ weekday: Number(e.target.value) })}>
            {DAYS.map((day, i) => (
              <option key={day} value={i}>
                {day}
              </option>
            ))}
          </select>
        </div>
        <div style={LINE}>
          <Label>Begins at</Label>
          {PERIODS.map((period) => (
            <label key={period}>
              {NAMES[period]} <NumberField label={`${NAMES[period]} begins`} value={clock[period]} width={56} min={0} max={24} onChange={(hour) => change({ [period]: hour ?? 0 })} />
            </label>
          ))}
        </div>
        {problem && <div className="warn">⚠ {problem}</div>}
        {check('coloured', 'the map is coloured by the time of day', '(outside)')}
        {check('stillInScenes', 'time stands still during scenes and talks', '')}
        {check('inMenu', 'the game’s menu shows the hour', '')}
        <label style={{ display: 'block', margin: '6px 0' }}>
          <input type="checkbox" checked={clock.computerClock} onChange={(e) => change({ computerClock: e.target.checked })} /> follow the computer’s clock{' '}
          <span className="muted">{clock.computerClock ? '' : '(off: nobody waits for a real night)'}</span>
        </label>
        {clock.computerClock && <div className="warn">⚠ A night in the game is then a real night. The story cannot set or stop the time, and nobody can rest until morning.</div>}
        <div className="muted" style={{ marginTop: 10 }}>
          The story moves or stops the time with a change (Then): “It is … now”, “Time stands still”. The player does it at a bed or a bench: click a tile, “Place to rest”, or give somebody the job “Rest or wait here”.
        </div>
      </div>
    </div>
  );
};

/** The button of the map view. A project that was just given a clock is told so, until the author has looked */
export const ClockButton = ({ data }: { data: WorldLogicData }) => {
  const { clock, change } = useClock();
  const [open, setOpen] = useState(false);
  const news = clock.seen === false;
  return (
    <>
      <button
        type="button"
        className={news ? 'primary' : undefined}
        title="How long a day takes, when a new game begins, when it is night"
        onClick={() => {
          setOpen(true);
          if (news) change({ seen: undefined });
        }}
      >
        🕗 {news ? `New: a day takes ${durationText(clock.dayMinutes)}` : 'Clock'}
      </button>
      {open && <ClockWindow data={data} onClose={() => setOpen(false)} />}
    </>
  );
};
