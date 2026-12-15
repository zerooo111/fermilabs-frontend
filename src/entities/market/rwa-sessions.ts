/**
 * Trading sessions of the RWA perps' underlying markets (2026-12-16 RWA
 * listing, client note §3). The perps trade 24/7; only the oracle changes
 * behaviour. While the underlying is OPEN the oracle is live and funding is
 * bounded; while it is CLOSED the price is held in a band and funding is zero.
 *
 * On chain, CLOSED is `min_funding == max_funding == 0` (see trading-state.ts):
 * that is what the badge shows. This calendar only says when the next change
 * is due. It mirrors `transitions('US' | 'KR', nowMs)` in fermi-v1's
 * `scripts/mainnet/rwa/sessions.cjs`:
 *
 * - US names: Sun 20:00 → Fri 20:00 New York time, each trading day's session
 *   running from 20:00 the evening before to 20:00 that day; holidays have no
 *   session, and 2026-12-24 closes early at 17:00.
 * - SK hynix: 09:00–20:00 Seoul time on KRX trading days (the year's first
 *   trading day opens at 10:00).
 *
 * The holiday data covers the US through 2027-03-31 and Korea through
 * 2027-01-31, like the operator's scheduler. Past that, no transition is
 * returned rather than a guessed one; extend both lists with sessions.cjs.
 */

export type SessionCalendar = 'US' | 'KR';
export type SessionState = 'OPEN' | 'CLOSED';

export interface SessionTransition {
  /** UTC ms. */
  at: number;
  /** The state the market enters at `at`. */
  state: SessionState;
}

interface CalendarSpec {
  timeZone: string;
  /** First and last calendar dates (YYYY-MM-DD) the holiday data covers. */
  from: string;
  to: string;
  holidays: ReadonlySet<string>;
  /** Trading day → session [start, end) in the calendar's wall time. */
  session: (day: string) => { start: WallTime; end: WallTime };
}

interface WallTime {
  day: string;
  hour: number;
  minute: number;
}

const US_HOLIDAYS = new Set([
  '2026-12-25', // Christmas
  '2027-01-01', // New Year's Day
  '2027-01-18', // Martin Luther King Jr. Day
  '2027-02-15', // Washington's Birthday
  '2027-03-26', // Good Friday
]);
const US_EARLY_CLOSE: Record<string, number> = { '2026-12-24': 17 };

const KR_HOLIDAYS = new Set([
  '2026-12-25', // Christmas
  '2026-12-31', // KRX year-end closing day
  '2027-01-01', // New Year's Day
]);
/** KRX opens an hour late on the year's first trading day. */
const KR_LATE_OPEN: Record<string, number> = { '2027-01-04': 10 };

const CALENDARS: Record<SessionCalendar, CalendarSpec> = {
  US: {
    timeZone: 'America/New_York',
    from: '2026-12-01',
    to: '2027-03-31',
    holidays: US_HOLIDAYS,
    session: day => ({
      start: { day: addDays(day, -1), hour: 20, minute: 0 },
      end: { day, hour: US_EARLY_CLOSE[day] ?? 20, minute: 0 },
    }),
  },
  KR: {
    timeZone: 'Asia/Seoul',
    from: '2026-12-01',
    to: '2027-01-31',
    holidays: KR_HOLIDAYS,
    session: day => ({
      start: { day, hour: KR_LATE_OPEN[day] ?? 9, minute: 0 },
      end: { day, hour: 20, minute: 0 },
    }),
  },
};

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function isWeekday(day: string): boolean {
  const [y, m, d] = day.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow !== 0 && dow !== 6;
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

/** `timeZone`'s offset from UTC at `utcMs`, in ms. */
function tzOffsetMs(utcMs: number, timeZone: string): number {
  let fmt = offsetFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    offsetFormatters.set(timeZone, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second)
  );
  return asUtc - utcMs;
}

function wallToUtc({ day, hour, minute }: WallTime, timeZone: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  const first = guess - tzOffsetMs(guess, timeZone);
  return guess - tzOffsetMs(first, timeZone);
}

const sessionCache = new Map<SessionCalendar, Array<[number, number]>>();

/** Every session the holiday data covers, merged where they touch, as UTC [start, end). */
function sessions(calendar: SessionCalendar): Array<[number, number]> {
  const cached = sessionCache.get(calendar);
  if (cached) return cached;
  const spec = CALENDARS[calendar];
  const merged: Array<[number, number]> = [];
  for (let day = spec.from; day <= spec.to; day = addDays(day, 1)) {
    if (!isWeekday(day) || spec.holidays.has(day)) continue;
    const { start, end } = spec.session(day);
    const s = wallToUtc(start, spec.timeZone);
    const e = wallToUtc(end, spec.timeZone);
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  sessionCache.set(calendar, merged);
  return merged;
}

/** The underlying's state at `nowMs` by the calendar, or null outside the holiday data. */
export function sessionStateAt(calendar: SessionCalendar, nowMs: number): SessionState | null {
  const spec = CALENDARS[calendar];
  const from = wallToUtc({ day: spec.from, hour: 0, minute: 0 }, spec.timeZone);
  const to = wallToUtc({ day: addDays(spec.to, 1), hour: 0, minute: 0 }, spec.timeZone);
  if (nowMs < from || nowMs >= to) return null;
  return sessions(calendar).some(([s, e]) => nowMs >= s && nowMs < e) ? 'OPEN' : 'CLOSED';
}

/** The next `limit` opens and closes strictly after `nowMs`, oldest first. */
export function transitions(
  calendar: SessionCalendar,
  nowMs: number,
  limit = 20
): SessionTransition[] {
  const out: SessionTransition[] = [];
  for (const [s, e] of sessions(calendar)) {
    if (s > nowMs) out.push({ at: s, state: 'OPEN' });
    if (e > nowMs) out.push({ at: e, state: 'CLOSED' });
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

/** The next change after `nowMs`, or null when the holiday data has run out. */
export function nextTransition(calendar: SessionCalendar, nowMs: number): SessionTransition | null {
  return transitions(calendar, nowMs, 1)[0] ?? null;
}

/** RWA perps by symbol base (the part before `-PERP`), with the calendar each follows. */
const RWA_CALENDARS: Record<string, SessionCalendar> = {
  NVDA: 'US',
  ANT: 'US',
  SKHYNIX: 'KR',
  SPCX: 'US',
  GOOGL: 'US',
  AAPL: 'US',
};
/** Market indices of the 2026-12-16 listing, for when the name is missing. */
const RWA_CALENDARS_BY_INDEX: Record<string, SessionCalendar> = {
  '3': 'US',
  '4': 'US',
  '5': 'KR',
  '6': 'US',
  '7': 'US',
  '8': 'US',
};

function symbolBase(name: string): string {
  return name
    .split(' ')[0]
    .replace(/[-/]?(PERP|USDC?)$/i, '')
    .toUpperCase();
}

/**
 * The session calendar of an RWA market, or null for crypto markets (and
 * anything else that trades without an underlying session).
 */
export function rwaCalendarOf(market: {
  uuid: string;
  name?: string | null;
}): SessionCalendar | null {
  if (market.name) {
    const base = symbolBase(market.name);
    if (base in RWA_CALENDARS) return RWA_CALENDARS[base];
    if (['SOL', 'ETH', 'BTC'].includes(base)) return null;
  }
  return RWA_CALENDARS_BY_INDEX[market.uuid] ?? null;
}

export function isRwaMarket(market: { uuid: string; name?: string | null }): boolean {
  return rwaCalendarOf(market) !== null;
}
