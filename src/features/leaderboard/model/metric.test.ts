import { describe, expect, it } from 'vitest';
import type { TradingBoard } from '../api/tradingClient';
import { METRICS, availableMetrics, pickMetric, tradingToBoard } from './metric';

describe('availableMetrics', () => {
  it('is points only until the gateway answers', () => {
    expect(availableMetrics(undefined)).toEqual(['points']);
  });
  it('offers what the gateway can serve, in order', () => {
    expect(availableMetrics({ volume: true, trades: true, pnl: false })).toEqual([
      'points',
      'volume',
      'trades',
    ]);
    expect(availableMetrics({ volume: true, trades: true, pnl: true })).toEqual([
      'points',
      'volume',
      'pnl',
      'trades',
    ]);
  });
  it('falls back to points for a metric that is not offered', () => {
    expect(pickMetric(['points', 'volume'], 'pnl')).toBe('points');
    expect(pickMetric(['points', 'volume'], 'volume')).toBe('volume');
    expect(pickMetric(['points'], null)).toBe('points');
  });
});

describe('metric wording', () => {
  it('reads each value in its own unit', () => {
    expect(METRICS.points.gap(318)).toBe('318 pts');
    expect(METRICS.volume.gap(12_399.2)).toBe('$12,400 more volume');
    expect(METRICS.trades.gap(1)).toBe('1 more trade');
    expect(METRICS.trades.gap(12)).toBe('12 more trades');
    expect(METRICS.volume.format(1_284_300.4)).toBe('$1,284,300');
    expect(METRICS.pnl.format(-18.5)).toBe('-$18.50');
    expect(METRICS.pnl.format(340.12)).toBe('+$340.12');
    expect(METRICS.trades.amount(1204)).toBe('1,204 trades');
  });
});

describe('tradingToBoard', () => {
  const board = (metric: TradingBoard['metric']): TradingBoard => ({
    metric,
    window: { kind: 'epoch', epoch: 4, starts_at_ms: 1, ends_at_ms: 2 },
    sides: 'taker',
    capabilities: { volume: true, trades: true, pnl: false },
    total: 2,
    rows: [
      { rank: 1, wallet: 'a', volume_usd: 900, trades: 3 },
      { rank: 2, wallet: 'b', volume_usd: 500, trades: 7, account_only: true },
    ],
    me: {
      wallet: 'b',
      rank: 2,
      position: 2,
      volume_usd: 500,
      trades: 7,
      next: { rank: 1, wallet: 'a', gap: 400 },
      top10: null,
      neighbours: [
        { rank: 1, wallet: 'a', volume_usd: 900, trades: 3 },
        { rank: 2, wallet: 'b', volume_usd: 500, trades: 7 },
      ],
    },
    summary: { volume_usd: 1400, trades: 10, wallets: 2 },
    excluded: [{ account: 'v', reason: 'vault' }],
  });

  it('ranks on the metric and keeps both numbers', () => {
    const b = tradingToBoard(board('volume'));
    expect(b.rows.map(r => r.points)).toEqual([900, 500]);
    expect(b.rows[1]).toMatchObject({ volume_usd: 500, trades: 7, account_only: true });
    expect(b.epoch).toBe(4);
    expect(b.me?.next).toEqual({ rank: 1, wallet: 'a', gap: 400, points: 900 });
    expect(b.trading?.excluded).toEqual([{ account: 'v', reason: 'vault' }]);
    // No rank changes or week columns on a trading board.
    expect(b.baseline).toBeUndefined();
    expect(b.summary).toBeUndefined();
  });
  it('uses the trade count on the trades board', () => {
    expect(tradingToBoard(board('trades')).rows.map(r => r.points)).toEqual([3, 7]);
  });
});
