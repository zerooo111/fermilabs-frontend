/**
 * What the board can rank by. Points is the original board; volume, trades
 * and PnL are the trading boards. Each metric says how its number reads in a
 * column and in a sentence, so the podium, chase card and table stay the same
 * components for all of them.
 */
import { points } from '@/features/points/model/format';
import type { TradingBoard, TradingMetric, TradingRow } from '../api/tradingClient';
import type { Board, BoardRow } from '../api/leaderboardClient';

export type MetricId = 'points' | TradingMetric;

const USD0 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const USD2_SIGNED = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
const COUNT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Whole dollars: `$12,400`. */
export const usdWhole = (n: number) => USD0.format(n);
/** Dollars with a sign: `+$340.12`, `-$18.50`. */
export const usdSigned = (n: number) => USD2_SIGNED.format(n);
export const count = (n: number) => COUNT.format(n);

export interface Metric {
  id: MetricId;
  /** On the metric switch and the value column. */
  label: string;
  /** The ranked value alone: `4,310`, `$12,400`, `318`, `+$340.12`. */
  format: (n: number) => string;
  /** The value with its unit, for a sentence or a card: `4,310 pts`, `$12,400 volume`. */
  amount: (n: number) => string;
  /** What is still missing to pass someone: `318 pts`, `$12,400 more volume`. */
  gap: (n: number) => string;
  /** The headline's first word: "Points leaderboard". */
  title: string;
  /** Gains are green and losses red. */
  signed: boolean;
  /** The other number shown beside the ranked one. */
  secondary: 'volume' | 'trades' | null;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const METRICS: Record<MetricId, Metric> = {
  points: {
    id: 'points',
    label: 'Points',
    format: points,
    amount: n => `${points(n)} pts`,
    gap: n => `${points(n)} pts`,
    title: 'Points',
    signed: false,
    secondary: null,
  },
  volume: {
    id: 'volume',
    label: 'Volume',
    format: usdWhole,
    amount: n => `${usdWhole(n)} volume`,
    gap: n => `${usdWhole(Math.ceil(n))} more volume`,
    title: 'Volume',
    signed: false,
    secondary: 'trades',
  },
  trades: {
    id: 'trades',
    label: 'Trades',
    format: count,
    amount: n => `${count(n)} ${plural(n, 'trade', 'trades')}`,
    gap: n => `${count(n)} more ${plural(n, 'trade', 'trades')}`,
    title: 'Trades',
    signed: false,
    secondary: 'volume',
  },
  pnl: {
    id: 'pnl',
    label: 'PnL',
    format: usdSigned,
    amount: n => `${usdSigned(n)} PnL`,
    gap: n => `${USD0.format(Math.ceil(n))} more PnL`,
    title: 'PnL',
    signed: true,
    secondary: 'volume',
  },
};

/** The switch, in order. */
export const METRIC_ORDER: MetricId[] = ['points', 'volume', 'pnl', 'trades'];

/**
 * The metrics to offer: points always, each trading metric only when the
 * gateway says it can serve it. No answer (an older gateway) leaves points.
 */
export function availableMetrics(
  capabilities: Partial<Record<TradingMetric, boolean>> | undefined
): MetricId[] {
  return METRIC_ORDER.filter(m => m === 'points' || capabilities?.[m] === true);
}

export function pickMetric(available: MetricId[], id: string | null): MetricId {
  return available.find(m => m === id) ?? 'points';
}

const valueOf = (row: Omit<TradingRow, 'rank'>, metric: TradingMetric): number =>
  metric === 'volume' ? row.volume_usd : metric === 'trades' ? row.trades : (row.pnl_usd ?? 0);

/**
 * A trading board in the shape the page draws. The ranked value goes in
 * `points`, the field every component ranks and measures by; the volume and
 * trade count ride along for the second column.
 */
export function tradingToBoard(t: TradingBoard): Board {
  const row = (r: TradingRow): BoardRow => ({
    rank: r.rank,
    wallet: r.wallet,
    points: valueOf(r, t.metric),
    details: null,
    volume_usd: r.volume_usd,
    trades: r.trades,
    account_only: r.account_only,
  });
  return {
    epoch: t.window.epoch,
    category: null,
    campaign: null,
    total: t.total,
    rows: t.rows.map(row),
    me: t.me && {
      wallet: t.me.wallet,
      rank: t.me.rank,
      position: t.me.position,
      points: valueOf(t.me, t.metric),
      next: t.me.next && { ...t.me.next, points: valueOf(t.me, t.metric) + t.me.next.gap },
      top10: t.me.top10 && { ...t.me.top10, points: valueOf(t.me, t.metric) + t.me.top10.gap },
      neighbours: t.me.neighbours.map(row),
    },
    trading: { sides: t.sides, summary: t.summary, excluded: t.excluded, window: t.window },
  };
}
