import { describe, expect, it } from 'vitest';

import {
  annualizedPct,
  coverageLabel,
  formatAnnualizedPct,
  formatFundingPct,
  isPartialWindow,
  payerLabel,
  toChartPoints,
} from './funding';

const point = (ts_ms: number, daily_pct: number) => ({
  ts_ms,
  daily_pct,
  hourly_pct: daily_pct / 24,
});

describe('funding formatting', () => {
  it('signs positive rates and keeps four decimals', () => {
    expect(formatFundingPct(0.1727244)).toBe('+0.1727%');
    expect(formatFundingPct(-0.48)).toBe('-0.4800%');
    expect(formatFundingPct(0)).toBe('0.0000%');
  });

  it('shows a dash when there is no rate', () => {
    expect(formatFundingPct(null)).toBe('–');
    expect(formatFundingPct(undefined)).toBe('–');
    expect(formatFundingPct(Number.NaN)).toBe('–');
    expect(formatAnnualizedPct(null)).toBe('–');
  });

  it('annualizes a daily rate without compounding', () => {
    expect(annualizedPct(0.1)).toBeCloseTo(36.5);
    expect(annualizedPct(-0.02)).toBeCloseTo(-7.3);
    expect(annualizedPct(null)).toBeNull();
    expect(formatAnnualizedPct(36.5)).toBe('+36.50%');
  });

  it('names the paying side', () => {
    expect(payerLabel(0.17)).toBe('Longs pay shorts');
    expect(payerLabel(-0.17)).toBe('Shorts pay longs');
    expect(payerLabel(0)).toBe('No funding is being paid');
    expect(payerLabel(null)).toBe('No funding is being paid');
  });
});

describe('toChartPoints', () => {
  it('converts to seconds and shifts by the viewer offset', () => {
    // UTC+5:30 reports -330.
    const out = toChartPoints([point(1_797_699_600_000, 0.15)], -330);
    expect(out).toEqual([{ time: 1_797_699_600 + 330 * 60, value: 0.15 }]);
  });

  it('drops points that are out of order, repeated or not numbers', () => {
    const out = toChartPoints(
      [
        point(3_000_000, 0.1),
        point(3_000_000, 0.2),
        point(2_000_000, 0.3),
        point(4_000_000, Number.NaN),
        point(5_000_000, 0.4),
      ],
      0
    );
    expect(out).toEqual([
      { time: 3000, value: 0.1 },
      { time: 5000, value: 0.4 },
    ]);
  });
});

describe('window coverage', () => {
  const fiveMin = 300;
  const hour = 3_600_000;

  it('describes how much history there is', () => {
    expect(coverageLabel([], fiveMin)).toBeNull();
    expect(coverageLabel([point(0, 0.1)], fiveMin)).toBe('5 min');
    expect(coverageLabel([point(0, 0.1), point(3 * hour, 0.1)], fiveMin)).toBe('3 h');
    expect(coverageLabel([point(0, 0.1), point(72 * hour, 0.1)], 3600)).toBe('3 d');
  });

  it('flags a window the samples do not fill yet', () => {
    expect(isPartialWindow([point(0, 0.1), point(3 * hour, 0.1)], fiveMin, '24h')).toBe(true);
    expect(isPartialWindow([point(0, 0.1), point(23.9 * hour, 0.1)], fiveMin, '24h')).toBe(false);
    expect(isPartialWindow([point(0, 0.1), point(23.9 * hour, 0.1)], 3600, '7d')).toBe(true);
    expect(isPartialWindow([], fiveMin, '24h')).toBe(false);
  });
});
