import { describe, expect, it } from 'vitest';
import {
  basketPerpSlotProblem,
  isNoFreePerpSlotError,
  isRwaMarketIndex,
  maxPerpSlots,
  perpSlotMessage,
  perpSlotStatus,
  priceBandWarning,
  reduceOnlyViolation,
} from './rwaOrderRules';

const U = 65535;

describe('isRwaMarketIndex', () => {
  it('treats 3 and up as RWA', () => {
    expect([0, 1, 2].map(isRwaMarketIndex)).toEqual([false, false, false]);
    expect([3, 8].map(isRwaMarketIndex)).toEqual([true, true]);
    expect(isRwaMarketIndex(null)).toBe(false);
  });
});

describe('priceBandWarning', () => {
  const base = { marketIndex: 3, oraclePrice: 100 };
  it('warns on a bid above 1.05 × oracle', () => {
    expect(priceBandWarning({ ...base, side: 'Buy', price: 105 })).toBeNull();
    expect(priceBandWarning({ ...base, side: 'Buy', price: 105.01 })).toMatch(/above the oracle/);
  });
  it('warns on an ask below 0.95 × oracle', () => {
    expect(priceBandWarning({ ...base, side: 'Sell', price: 95 })).toBeNull();
    expect(priceBandWarning({ ...base, side: 'Sell', price: 94.99 })).toMatch(/below the oracle/);
  });
  it('ignores the other side and crypto markets', () => {
    expect(priceBandWarning({ ...base, side: 'Buy', price: 50 })).toBeNull();
    expect(priceBandWarning({ ...base, side: 'Sell', price: 500 })).toBeNull();
    expect(
      priceBandWarning({ marketIndex: 0, oraclePrice: 100, side: 'Buy', price: 200 })
    ).toBeNull();
  });
  it('stays quiet without an oracle or price', () => {
    expect(
      priceBandWarning({ marketIndex: 3, oraclePrice: null, side: 'Buy', price: 200 })
    ).toBeNull();
    expect(priceBandWarning({ ...base, side: 'Buy', price: 0 })).toBeNull();
  });
});

describe('perp slots', () => {
  it('caps perp markets by health accounts', () => {
    expect(maxPerpSlots(8)).toBe(6);
    expect(maxPerpSlots(4)).toBe(10);
    expect(maxPerpSlots(8, 2)).toBe(5);
  });

  it('is ok when the market already has a slot or one is free', () => {
    expect(
      perpSlotStatus({ perpSlotMarketIndices: [0, 1, 2, 3], tokenSlotCount: 8, marketIndex: 3 })
    ).toEqual({ kind: 'ok' });
    expect(
      perpSlotStatus({ perpSlotMarketIndices: [0, 1, 2, U], tokenSlotCount: 8, marketIndex: 5 })
    ).toEqual({ kind: 'ok' });
  });

  it('offers expanding when the account can grow', () => {
    const status = perpSlotStatus({
      perpSlotMarketIndices: [0, 1, 2, 3],
      tokenSlotCount: 8,
      marketIndex: 5,
    });
    expect(status).toEqual({ kind: 'expand', perpSlotCount: 4, maxPerpSlots: 6, addable: 2 });
    expect(perpSlotMessage(status, 'AAPL-PERP')).toMatch(/0\.0008 SOL/);
  });

  it('reports the 6-market limit', () => {
    const status = perpSlotStatus({
      perpSlotMarketIndices: [0, 1, 2, 3, 4, 5],
      tokenSlotCount: 8,
      marketIndex: 7,
    });
    expect(status).toEqual({ kind: 'full', maxPerpSlots: 6 });
    expect(perpSlotMessage(status)).toMatch(/6 perp markets/);
  });

  it('checks a basket against free slots', () => {
    const slots = { perpSlotMarketIndices: [0, 1, U, U], tokenSlotCount: 8 };
    expect(basketPerpSlotProblem({ ...slots, marketIndices: [0, 3, 4] })).toBeNull();
    expect(basketPerpSlotProblem({ ...slots, marketIndices: [3, 4, 5] })).toMatch(
      /1 more perp market slot/
    );
    expect(basketPerpSlotProblem({ ...slots, marketIndices: [2, 3, 4, 5, 6] })).toMatch(
      /at most 6/
    );
  });
});

describe('isNoFreePerpSlotError', () => {
  it('recognises the program error in its usual shapes', () => {
    expect(isNoFreePerpSlotError('Error Code: NoFreePerpPositionIndex')).toBe(true);
    expect(isNoFreePerpSlotError('{"InstructionError":[0,{"Custom":6013}]}')).toBe(true);
    expect(isNoFreePerpSlotError('custom program error: 0x177d')).toBe(true);
    expect(isNoFreePerpSlotError('custom program error: 0x177e')).toBe(false);
  });
});

describe('reduceOnlyViolation', () => {
  const base = { marketReduceOnly: true, size: 1 };
  it('allows anything when the market is live', () => {
    expect(
      reduceOnlyViolation({ ...base, marketReduceOnly: false, side: 'Buy', positionBase: 0 })
    ).toBeNull();
  });
  it('blocks orders that add exposure', () => {
    expect(reduceOnlyViolation({ ...base, side: 'Buy', positionBase: 0 })).toMatch(/no position/);
    expect(reduceOnlyViolation({ ...base, side: 'Buy', positionBase: 2 })).toMatch(
      /Sell to reduce your long/
    );
    expect(reduceOnlyViolation({ ...base, side: 'Sell', positionBase: -2 })).toMatch(
      /Buy to reduce your short/
    );
    expect(reduceOnlyViolation({ ...base, size: 3, side: 'Sell', positionBase: 2 })).toMatch(
      /larger than your position/
    );
  });
  it('allows reducing, and a reduce-only order larger than the position', () => {
    expect(reduceOnlyViolation({ ...base, side: 'Sell', positionBase: 2 })).toBeNull();
    expect(reduceOnlyViolation({ ...base, size: 2, side: 'Buy', positionBase: -2 })).toBeNull();
    expect(
      reduceOnlyViolation({
        ...base,
        size: 3,
        side: 'Sell',
        positionBase: 2,
        orderReduceOnly: true,
      })
    ).toBeNull();
  });
});
