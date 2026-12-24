import { describe, expect, it } from 'vitest';
import { mapV2MetaToMarket, mapV2MetaToMetrics } from './v2-adapter';

// SOL-PERP as /v2/snapshot/market/0 reports it: mark in UI scale, oracle native.
const sol = (mark: string | undefined, oracle = '573.0') => ({
  market: 0,
  meta: {
    name: 'SOL-PERP',
    base_decimals: '5',
    quote_decimals: '6',
    oracle_price: oracle,
    ...(mark === undefined ? {} : { mark_price: mark }),
  } as Record<string, string>,
});
const marks = (event: ReturnType<typeof sol>) => [
  mapV2MetaToMetrics(event).mark_price_ui,
  (mapV2MetaToMarket(event).perp_state?.mark_price ?? NaN) / 1e6,
];

describe('mark price from market meta', () => {
  it('uses the harness mark while it is near the oracle', () => {
    expect(marks(sol('57.41'))).toEqual([57.41, 57.41]);
    expect(marks(sol('56.2'))).toEqual([56.2, 56.2]);
  });

  it('uses the oracle when a stray order drags the midpoint away', () => {
    // Midpoint of an $11 bid and a $59.888 ask, seen on prod.
    for (const mark of marks(sol('35.444'))) expect(mark).toBeCloseTo(57.3, 6);
    for (const mark of marks(sol('80'))) expect(mark).toBeCloseTo(57.3, 6);
  });

  it('uses the oracle when there is no usable mark', () => {
    for (const mark of marks(sol(undefined))) expect(mark).toBeCloseTo(57.3, 6);
    for (const mark of marks(sol('0'))) expect(mark).toBeCloseTo(57.3, 6);
  });

  it('keeps the mark when there is no fresh oracle to compare with', () => {
    expect(marks(sol('57.41', '0'))).toEqual([57.41, 57.41]);
    const event = sol('61.2');
    event.meta.stale = '1';
    expect(marks(event)).toEqual([61.2, 61.2]);
  });
});
