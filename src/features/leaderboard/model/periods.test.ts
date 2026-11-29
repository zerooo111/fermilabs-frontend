import { describe, expect, it } from 'vitest';
import { buildPeriods, buildTradingPeriods, pickPeriod, type EpochLike } from './periods';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);
const week = (n: number, status: string): EpochLike => ({
  epoch: n,
  season: 1,
  name: null,
  starts_at_ms: T0 + (n - 1) * 7 * DAY,
  ends_at_ms: T0 + n * 7 * DAY,
  status,
});
const pre: EpochLike = {
  epoch: 0,
  season: 1,
  name: 'Pre-deposit',
  starts_at_ms: T0 - 14 * DAY,
  ends_at_ms: T0,
  status: 'live',
};

describe('buildPeriods', () => {
  it('falls back to the season when no week has results', () => {
    const p = buildPeriods([pre], T0 + DAY);
    expect(p.periods.map(x => x.id)).toEqual(['season']);
    expect(p.defaultId).toBe('season');
    expect(p.running).toBeNull();
    expect(p.periods[0].label).toBe('Season 1');
  });

  it('names the season plainly before any epoch loads', () => {
    expect(buildPeriods([], T0).periods).toEqual([{ id: 'season', label: 'Season' }]);
  });

  it('lists weeks with results newest first and opens on the newest', () => {
    const epochs = [pre, week(1, 'final'), week(2, 'provisional'), week(3, 'provisional')];
    const p = buildPeriods(epochs, T0 + 20 * DAY);
    expect(p.periods.map(x => x.label)).toEqual(['Season 1', 'This week', 'Week 2', 'Week 1']);
    expect(p.defaultId).toBe('w3');
    expect(p.running?.epoch).toBe(3);
  });

  it('keeps a running week off the tabs until its results are out', () => {
    const epochs = [pre, week(1, 'final'), week(2, 'provisional'), week(3, 'computing')];
    const p = buildPeriods(epochs, T0 + 20 * DAY);
    expect(p.periods.map(x => x.label)).toEqual(['Season 1', 'Week 2', 'Week 1']);
    expect(p.defaultId).toBe('w2');
    // The countdown still runs to the end of week 3.
    expect(p.running?.epoch).toBe(3);
  });

  it('ignores weeks that have not started', () => {
    const p = buildPeriods([pre, week(1, 'live'), week(2, 'live')], T0 + DAY);
    expect(p.periods.map(x => x.id)).toEqual(['season', 'w1']);
  });
});

describe('pickPeriod', () => {
  const p = buildPeriods([pre, week(1, 'final'), week(2, 'live')], T0 + 8 * DAY);
  it('reads a valid id', () => {
    expect(pickPeriod(p, 'season').id).toBe('season');
    expect(pickPeriod(p, 'w1').epoch).toBe(1);
  });
  it('falls back to the default', () => {
    expect(pickPeriod(p, null).id).toBe('w2');
    expect(pickPeriod(p, 'w9').id).toBe('w2');
  });
});

describe('buildTradingPeriods', () => {
  it('shows the running week whatever its points status, then 24h', () => {
    const epochs = [pre, week(1, 'final'), week(2, 'provisional'), week(3, 'computing')];
    const p = buildTradingPeriods(epochs, T0 + 20 * DAY);
    expect(p.periods.map(x => x.label)).toEqual([
      'Season 1',
      'This week',
      'Week 2',
      'Week 1',
      '24h',
    ]);
    expect(p.defaultId).toBe('w3');
  });
  it('has the season and 24h before the first week', () => {
    const p = buildTradingPeriods([pre], T0 - DAY);
    expect(p.periods.map(x => x.id)).toEqual(['season', '24h']);
    expect(p.defaultId).toBe('season');
  });
});
