import type { FundingPoint, FundingWindow } from '../api/fundingClient';

/**
 * A funding rate as a signed percent. Four decimals, as the chart header
 * shows the live rate, so the two read alike.
 */
export function formatFundingPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '–';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(4)}%`;
}

/** What a year at this daily rate comes to, uncompounded. */
export function annualizedPct(dailyPct: number | null | undefined): number | null {
  if (dailyPct == null || !Number.isFinite(dailyPct)) return null;
  return dailyPct * 365;
}

/** Annualized rates are large; two decimals is enough. */
export function formatAnnualizedPct(pct: number | null): string {
  if (pct == null) return '–';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

/** Who pays whom at this rate. A positive rate is paid by longs. */
export function payerLabel(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct) || pct === 0) return 'No funding is being paid';
  return pct > 0 ? 'Longs pay shorts' : 'Shorts pay longs';
}

/**
 * Points for the chart, which labels its time axis in UTC. Shifting each
 * point by the viewer's UTC offset makes those labels read as local time.
 * `tzOffsetMinutes` is `Date#getTimezoneOffset()`: minutes behind UTC.
 */
export function toChartPoints(
  history: FundingPoint[],
  tzOffsetMinutes: number
): { time: number; value: number }[] {
  const shift = tzOffsetMinutes * 60;
  const points: { time: number; value: number }[] = [];
  let last = -Infinity;
  for (const p of history) {
    if (!Number.isFinite(p.ts_ms) || !Number.isFinite(p.daily_pct)) continue;
    const time = Math.floor(p.ts_ms / 1000) - shift;
    // The chart needs strictly increasing times.
    if (time <= last) continue;
    points.push({ time, value: p.daily_pct });
    last = time;
  }
  return points;
}

/** How long the recorded history actually spans, for a window that isn't full yet. */
export function coverageLabel(history: FundingPoint[], bucketSecs: number): string | null {
  if (history.length === 0) return null;
  const spanMs = history[history.length - 1].ts_ms - history[0].ts_ms + bucketSecs * 1000;
  const hours = spanMs / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(spanMs / 60_000))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} d`;
}

/** True when the samples cover less than 90% of the window asked for. */
export function isPartialWindow(
  history: FundingPoint[],
  bucketSecs: number,
  window: FundingWindow
): boolean {
  const wanted = { '24h': 24, '7d': 168, '30d': 720 }[window] * 3_600_000;
  if (history.length === 0) return false;
  const spanMs = history[history.length - 1].ts_ms - history[0].ts_ms + bucketSecs * 1000;
  return spanMs < wanted * 0.9;
}
