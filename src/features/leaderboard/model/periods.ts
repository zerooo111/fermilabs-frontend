/**
 * The period tabs: the whole season, then each week whose results are out,
 * newest first. Weeks are the points epochs numbered 1 and up (epoch 0 is the
 * pre-deposit period and only counts toward the season). A week's results
 * show once its epoch is `live`, `provisional` or `final`.
 */
export interface EpochLike {
  epoch: number;
  season: number;
  name: string | null;
  starts_at_ms: number;
  ends_at_ms: number;
  status: string;
}

export type PeriodId = 'season' | '24h' | `w${number}`;

export interface Period {
  id: PeriodId;
  label: string;
  /** Undefined for the season. */
  epoch?: number;
}

export interface Periods {
  season: number | null;
  /** Season first, then weeks newest first. */
  periods: Period[];
  /** The newest week with results, else the season. */
  defaultId: PeriodId;
  /** The week the clock is in, whether or not its results are out. */
  running: EpochLike | null;
}

const VISIBLE = new Set(['live', 'provisional', 'final']);

export function buildPeriods(epochs: EpochLike[], now: number): Periods {
  const weeks = epochs.filter(e => e.epoch >= 1 && e.starts_at_ms <= now);
  const running = weeks.find(e => now < e.ends_at_ms) ?? null;
  const shown = weeks.filter(e => VISIBLE.has(e.status)).sort((a, b) => b.epoch - a.epoch);
  const season = epochs.length ? Math.max(...epochs.map(e => e.season)) : null;
  const periods: Period[] = [
    { id: 'season', label: season === null ? 'Season' : `Season ${season}` },
    ...shown.map(
      (e): Period => ({
        id: `w${e.epoch}`,
        label: e.epoch === running?.epoch ? 'This week' : `Week ${e.epoch}`,
        epoch: e.epoch,
      })
    ),
  ];
  return { season, periods, defaultId: shown.length ? `w${shown[0].epoch}` : 'season', running };
}

/**
 * The tabs of a trading board (volume, trades, PnL). Trades are counted as
 * they happen, so the running week is there from its first minute, whatever
 * its points status, and a rolling 24 hours closes the row.
 */
export function buildTradingPeriods(epochs: EpochLike[], now: number): Periods {
  const weeks = epochs
    .filter(e => e.epoch >= 1 && e.starts_at_ms <= now)
    .sort((a, b) => b.epoch - a.epoch);
  const running = weeks.find(e => now < e.ends_at_ms) ?? null;
  const season = epochs.length ? Math.max(...epochs.map(e => e.season)) : null;
  const periods: Period[] = [
    { id: 'season', label: season === null ? 'Season' : `Season ${season}` },
    ...weeks.map(
      (e): Period => ({
        id: `w${e.epoch}`,
        label: e.epoch === running?.epoch ? 'This week' : `Week ${e.epoch}`,
        epoch: e.epoch,
      })
    ),
    { id: '24h', label: '24h' },
  ];
  return { season, periods, defaultId: weeks.length ? `w${weeks[0].epoch}` : 'season', running };
}

/** The period a `?period=` value names, else the default one. */
export function pickPeriod(p: Periods, id: string | null): Period {
  return (
    p.periods.find(x => x.id === id) ?? p.periods.find(x => x.id === p.defaultId) ?? p.periods[0]
  );
}
