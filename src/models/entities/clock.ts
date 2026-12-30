import { z } from 'zod';
import type { StudioPeriod } from './worldLogic';

// The game's clock (Habitat H3.2a): "clock" of Data/Studio/worldStateIds.json, set in the clock window of the map view.
// Runtime: World::Clock in the PSDK fork (4_Systems_824_World_Clock.rb); what is not said there has the same usual values.

const HOUR = z.number().int().min(0).max(24);
export const CLOCK_VALIDATOR = z.object({
  /** how long a day of the game takes, in minutes of play */
  dayMinutes: z.number().int().min(24).max(1440).default(120),
  /** the game follows the computer's clock: people would have to wait for a real night */
  computerClock: z.boolean().default(false),
  /** when a new game begins; weekday: 0 Sunday to 6 Saturday */
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default('08:00'),
  weekday: z.number().int().min(0).max(6).default(1),
  /** hours at which the parts of the day begin, one after the other; night 24: at midnight */
  morning: HOUR.default(7),
  day: HOUR.default(11),
  evening: HOUR.default(19),
  night: HOUR.default(22),
  coloured: z.boolean().default(true),
  stillInScenes: z.boolean().default(true),
  /** the hour is shown in the game's menu */
  inMenu: z.boolean().default(true),
  /** false: the project was given this clock when it was opened, and the author has not looked at it yet */
  seen: z.boolean().optional(),
});
export type StudioClock = z.infer<typeof CLOCK_VALIDATOR>;
export const NEW_CLOCK: StudioClock = CLOCK_VALIDATOR.parse({});

/** Lengths of a day that are offered, in minutes of play */
export const DAY_LENGTHS = [24, 60, 120, 180, 240, 360, 720, 1440] as const;
const PARTS = ['morning', 'day', 'evening', 'night'] as const satisfies readonly StudioPeriod[];

/** The game does not take hours that do not follow each other */
export const clockProblem = (clock: StudioClock): string | undefined =>
  PARTS.some((part, i) => i > 0 && clock[part] <= clock[PARTS[i - 1]]) ? 'Morning, day, evening and night have to begin one after the other: until then the game takes 7, 11, 19 and 22.' : undefined;
/** At which hours the parts of the day begin */
export type DayHours = Pick<StudioClock, StudioPeriod>;
export const hoursOf = (clock: StudioClock | undefined): DayHours => (clock && !clockProblem(clock) ? clock : NEW_CLOCK);

/** Part of the day at a time ("18:30"), the same as in the game */
export const periodAt = (time: string, { morning, day, evening, night }: DayHours = NEW_CLOCK): StudioPeriod => {
  const hour = Number(time.split(':')[0]);
  return hour >= night || hour < morning ? 'night' : hour < day ? 'morning' : hour < evening ? 'day' : 'evening';
};
const clockTime = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;
/** An hour in the middle of a part of the day */
export const middleOf = (period: string, { morning, day, evening, night }: DayHours = NEW_CLOCK) =>
  clockTime({ morning: Math.floor((morning + day) / 2), day: Math.floor((day + evening) / 2), evening: Math.floor((evening + night) / 2), night }[period as StudioPeriod] ?? 12);

/** "2 h", "24 min" */
export const durationText = (minutes: number) => (minutes < 60 ? `${Number(minutes.toFixed(1))} min` : `${Number((minutes / 60).toFixed(1))} h`);

/** What something that changes each day comes to in one hour of play */
export const perHourOfPlay = (perDay: number, { dayMinutes }: Pick<StudioClock, 'dayMinutes'>) => Number(((perDay * 60) / dayMinutes).toFixed(1));
