/**
 * The page's sentences that change with what the board ranks by and the
 * period it covers. Period labels are the tab labels: "Season 1",
 * "This week", "Week 3", "24h".
 */
import { dateUtcShort } from '../model/format';
import type { MetricId } from '../model/metric';

/** The period inside a sentence: "this week", "in week 3", "in Season 1", "in the last 24 hours". */
export function periodPhrase(label: string): string {
  if (label === 'This week') return 'this week';
  if (label === '24h') return 'in the last 24 hours';
  const week = /^Week (\d+)$/.exec(label);
  return week ? `in week ${week[1]}` : `in ${label}`;
}

/** The board inside a sentence: "this week's board", "the Season 1 board", "the 24h board". */
export function boardPhrase(label: string): string {
  return label === 'This week' ? "this week's board" : `the ${label} board`;
}

const RANKED_BY: Record<Exclude<MetricId, 'points'>, string> = {
  volume: 'volume',
  trades: 'number of trades',
  pnl: 'realised PnL',
};

/** The line under the headline. `running` is the week the clock is in. */
export function heroBlurb(
  metric: MetricId,
  running: { epoch: number; ends_at_ms: number } | null
): string {
  if (metric !== 'points')
    return `Wallets on Fermi ranked by ${RANKED_BY[metric]} over the selected period.`;
  const base = 'Wallets ranked by ALIEN points over the selected period.';
  return running
    ? `${base} Week ${running.epoch} closes on ${dateUtcShort(running.ends_at_ms)}.`
    : base;
}

/** What an empty board says. A period without `epoch` is the season (or the last 24 hours). */
export function emptyBoardTitle(
  metric: MetricId,
  period: { label: string; epoch?: number }
): string {
  if (metric !== 'points') return 'No trades on this board yet.';
  if (period.epoch === undefined) return 'No one is on this board yet.';
  return `No one has points ${periodPhrase(period.label)} yet.`;
}
