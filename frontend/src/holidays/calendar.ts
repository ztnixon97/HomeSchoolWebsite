/**
 * Holiday easter eggs.
 *
 * Each holiday says when it runs and which small touches it turns on.
 * To add one, add an entry to HOLIDAYS. More specific holidays go first:
 * when two overlap, the first one with an `intro` or `logoTap` wins that
 * slot, while the on/off touches (lights, sleigh, ghost, egg) all combine.
 *
 * Preview any holiday on any day with `?holiday=<id>` (and `?holiday=off`
 * to stop previewing).
 */

export type ParticleShape = 'snow' | 'heart' | 'clover' | 'leaf' | 'confetti' | 'sparkle';
export type ParticleMotion = 'fall' | 'rise' | 'twinkle';

export interface Particles {
  shape: ParticleShape;
  motion: ParticleMotion;
}

export interface Holiday {
  id: string;
  name: string;
  /** First and last day (inclusive, local time) of the holiday that starts in `year`. */
  dates: (year: number) => { start: Date; end: Date };
  /** Plays once per visit on the homepage for a few seconds. */
  intro?: Particles;
  /** A small puff from the logo when someone taps it. */
  logoTap?: Particles;
  /** Glowing strands of lights draped behind the homepage hero. */
  stringLights?: boolean;
  /** A tiny sleigh glides across the homepage once per visit. */
  sleigh?: boolean;
  /** A friendly ghost peeks out from behind the logo (tap the logo to see it again). */
  ghostPeek?: boolean;
  /** A small egg hides somewhere on the site until someone finds it. */
  hiddenEgg?: boolean;
}

/** Fixed dates, e.g. span(12, 1, 1, 1) runs Dec 1 through Jan 1 of the next year. */
function span(startMonth: number, startDay: number, endMonth: number, endDay: number) {
  return (year: number) => ({
    start: new Date(year, startMonth - 1, startDay),
    end: new Date(endMonth < startMonth ? year + 1 : year, endMonth - 1, endDay),
  });
}

/** Days around a date that moves each year. */
function around(anchor: (year: number) => Date, daysBefore: number, daysAfter: number) {
  return (year: number) => {
    const day = anchor(year);
    return {
      start: new Date(year, day.getMonth(), day.getDate() - daysBefore),
      end: new Date(year, day.getMonth(), day.getDate() + daysAfter),
    };
  };
}

/** Western Easter Sunday (Anonymous Gregorian algorithm). */
export function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** US Thanksgiving: the fourth Thursday of November. */
export function thanksgiving(year: number) {
  const firstWeekday = new Date(year, 10, 1).getDay();
  const firstThursday = 1 + ((4 - firstWeekday + 7) % 7);
  return new Date(year, 10, firstThursday + 21);
}

export const HOLIDAYS: Holiday[] = [
  {
    id: 'new-years',
    name: "New Year's",
    dates: span(12, 31, 1, 1),
    intro: { shape: 'confetti', motion: 'fall' },
    logoTap: { shape: 'confetti', motion: 'fall' },
  },
  {
    id: 'christmas-eve',
    name: 'Christmas Eve and Day',
    dates: span(12, 24, 12, 25),
    sleigh: true,
  },
  {
    id: 'christmas',
    name: 'Christmas season',
    dates: span(12, 1, 1, 1),
    intro: { shape: 'snow', motion: 'fall' },
    logoTap: { shape: 'snow', motion: 'fall' },
    stringLights: true,
  },
  {
    id: 'valentines',
    name: "Valentine's Day",
    dates: span(2, 10, 2, 14),
    intro: { shape: 'heart', motion: 'rise' },
    logoTap: { shape: 'heart', motion: 'rise' },
  },
  {
    id: 'st-patricks',
    name: "St. Patrick's Day",
    dates: span(3, 15, 3, 17),
    intro: { shape: 'clover', motion: 'fall' },
    logoTap: { shape: 'clover', motion: 'fall' },
  },
  {
    id: 'easter',
    name: 'Easter week',
    dates: around(easterSunday, 7, 1),
    hiddenEgg: true,
  },
  {
    id: 'july-4',
    name: 'Fourth of July',
    dates: span(7, 2, 7, 4),
    intro: { shape: 'sparkle', motion: 'twinkle' },
    logoTap: { shape: 'sparkle', motion: 'twinkle' },
  },
  {
    id: 'halloween',
    name: 'Halloween week',
    dates: span(10, 25, 10, 31),
    ghostPeek: true,
  },
  {
    id: 'thanksgiving',
    name: 'Thanksgiving week',
    dates: around(thanksgiving, 4, 3),
    intro: { shape: 'leaf', motion: 'fall' },
    logoTap: { shape: 'leaf', motion: 'fall' },
  },
];

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isHolidayActive(holiday: Holiday, date: Date) {
  const day = startOfDay(date).getTime();
  // Check the previous year too, for holidays that run past New Year's.
  return [date.getFullYear() - 1, date.getFullYear()].some(year => {
    const { start, end } = holiday.dates(year);
    return day >= start.getTime() && day <= end.getTime();
  });
}

export function activeHolidays(date: Date) {
  return HOLIDAYS.filter(holiday => isHolidayActive(holiday, date));
}

/** A date inside the given holiday this year, used for previews. */
export function previewDate(id: string, today = new Date()) {
  const holiday = HOLIDAYS.find(h => h.id === id);
  return holiday ? holiday.dates(today.getFullYear()).start : null;
}

export interface HolidayDecor {
  /** Key that changes when the set of active holidays changes, for once-per-visit tracking. */
  key: string;
  intro?: Particles;
  logoTap?: Particles;
  stringLights: boolean;
  sleigh: boolean;
  ghostPeek: boolean;
  hiddenEgg: boolean;
}

export function decorFor(date: Date): HolidayDecor {
  const active = activeHolidays(date);
  return {
    key: `${active.map(h => h.id).join('+')}-${date.getFullYear()}`,
    intro: active.find(h => h.intro)?.intro,
    logoTap: active.find(h => h.logoTap)?.logoTap,
    stringLights: active.some(h => h.stringLights),
    sleigh: active.some(h => h.sleigh),
    ghostPeek: active.some(h => h.ghostPeek),
    hiddenEgg: active.some(h => h.hiddenEgg),
  };
}
