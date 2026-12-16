import { describe, expect, it } from 'vitest';
import { uiBaseToLots, uiPriceToLots } from '@/shared/lib/mango-execution-queue';
import { priceTick, sizeTick, sliderStep, stepFieldValue } from './ticks';

// SOL-like: 9 base decimals, 6 quote decimals, 0.01 lots, 0.01 price ticks.
const sol = { baseDecimals: 9, quoteDecimals: 6, baseLotSize: 10_000_000, quoteLotSize: 100 };
// BTC-like: 8 base decimals, 0.0001 lots, 0.5 price ticks.
const btc = { baseDecimals: 8, quoteDecimals: 6, baseLotSize: 10_000, quoteLotSize: 50 };

const up = { key: 'ArrowUp' };
const down = { key: 'ArrowDown' };

describe('sizeTick', () => {
  it('is one base lot in base units', () => {
    expect(sizeTick(sol)).toBe('0.01');
    expect(sizeTick(btc)).toBe('0.0001');
    expect(sizeTick({ baseDecimals: 6, baseLotSize: 1_000_000 })).toBe('1');
    expect(sizeTick({ baseDecimals: 0, baseLotSize: 5 })).toBe('5');
  });

  it('reads lot sizes given as strings or bigints', () => {
    expect(sizeTick({ baseDecimals: 9, baseLotSize: '10000000' })).toBe('0.01');
    expect(sizeTick({ baseDecimals: 9, baseLotSize: 10_000_000n })).toBe('0.01');
  });

  it('is null without a usable lot size', () => {
    expect(sizeTick({ baseDecimals: 9, baseLotSize: undefined })).toBeNull();
    expect(sizeTick({ baseDecimals: 9, baseLotSize: 0 })).toBeNull();
    expect(sizeTick({ baseDecimals: 9, baseLotSize: 1.5 })).toBeNull();
    expect(sizeTick({ baseDecimals: 9, baseLotSize: '1e7' })).toBeNull();
    expect(sizeTick({ baseDecimals: Number.NaN, baseLotSize: 10 })).toBeNull();
  });

  it('is exactly one lot to the order path', () => {
    for (const market of [sol, btc]) {
      const lots = uiBaseToLots({
        uiQuantity: sizeTick(market)!,
        baseDecimals: market.baseDecimals,
        baseLotSize: market.baseLotSize,
      });
      expect(lots).toBe(1n);
    }
  });
});

describe('priceTick', () => {
  it('is one price lot in quote units', () => {
    expect(priceTick(sol)).toBe('0.01');
    expect(priceTick(btc)).toBe('0.5');
    expect(priceTick({ ...sol, quoteLotSize: 10_000 })).toBe('1');
  });

  it('is exactly one lot to the order path', () => {
    for (const market of [sol, btc]) {
      const lots = uiPriceToLots({ uiPrice: priceTick(market)!, ...market });
      expect(lots).toBe(1n);
    }
  });

  it('is null when a tick is finer than the quote decimals', () => {
    // 1 × 10^6 ÷ 10^7 native quote units is a tenth of the smallest unit.
    expect(
      priceTick({ baseDecimals: 6, quoteDecimals: 6, baseLotSize: 10_000_000, quoteLotSize: 1 })
    ).toBeNull();
    // 10^9 ÷ 3 never terminates.
    expect(priceTick({ ...sol, baseLotSize: 3, quoteLotSize: 1 })).toBeNull();
  });

  it('is null without both lot sizes', () => {
    expect(priceTick({ ...sol, quoteLotSize: undefined })).toBeNull();
    expect(priceTick({ ...sol, baseLotSize: null })).toBeNull();
    expect(priceTick({ ...sol, quoteLotSize: -100 })).toBeNull();
  });
});

describe('stepFieldValue', () => {
  it('moves one tick per press and keeps every digit', () => {
    expect(stepFieldValue('152.34', up, '0.01', 6)).toBe('152.35');
    expect(stepFieldValue('152.34', down, '0.01', 6)).toBe('152.33');
    expect(stepFieldValue('64250.5', up, '0.5', 6)).toBe('64251.0');
    expect(stepFieldValue('0.1', up, '0.2', 6)).toBe('0.3');
    expect(stepFieldValue('152.345678', up, '0.01', 6)).toBe('152.355678');
  });

  it('moves ten ticks with Shift', () => {
    expect(stepFieldValue('152.34', { ...up, shiftKey: true }, '0.01', 6)).toBe('152.44');
    expect(stepFieldValue('1.5', { ...down, shiftKey: true }, '0.01', 9)).toBe('1.40');
  });

  it('leaves an empty field empty and never goes below zero', () => {
    // An empty limit price plus ArrowUp must not become a price of one tick.
    expect(stepFieldValue('', up, '0.01', 9)).toBeNull();
    expect(stepFieldValue('', down, '0.01', 9)).toBeNull();
    expect(stepFieldValue('', { ...up, shiftKey: true }, '0.5', 6)).toBeNull();
    expect(stepFieldValue('0.004', down, '0.01', 9)).toBe('0.000');
  });

  it('leaves every other key to the field', () => {
    for (const key of ['Enter', 'ArrowLeft', 'ArrowRight', 'Tab', 'PageUp', '1']) {
      expect(stepFieldValue('1', { key }, '0.01', 6)).toBeNull();
    }
    expect(stepFieldValue('1', { ...up, metaKey: true }, '0.01', 6)).toBeNull();
    expect(stepFieldValue('1', { ...up, ctrlKey: true }, '0.01', 6)).toBeNull();
    expect(stepFieldValue('1', { ...up, altKey: true }, '0.01', 6)).toBeNull();
  });

  it('does nothing without a tick, or when the tick does not fit the field', () => {
    expect(stepFieldValue('1', up, null, 6)).toBeNull();
    expect(stepFieldValue('1', up, undefined, 6)).toBeNull();
    expect(stepFieldValue('1', up, '', 6)).toBeNull();
    expect(stepFieldValue('1', up, '0.001', 2)).toBeNull();
    expect(stepFieldValue('1,000', up, '1', 2)).toBeNull();
  });

  it('writes text the form accepts', () => {
    // useOrderForm.handleInputChange rejects anything else for TP and SL.
    const accepted = /^\d*\.?\d*$/;
    for (const value of ['0', '152.34', '0.004', '64250.5']) {
      for (const press of [up, down, { ...up, shiftKey: true }, { ...down, shiftKey: true }]) {
        expect(stepFieldValue(value, press, '0.01', 6)).toMatch(accepted);
      }
    }
  });
});

describe('sliderStep', () => {
  it('rounds to the nearest whole step inside the range', () => {
    expect(sliderStep(33.997, 0, 100)).toBe(34);
    expect(sliderStep(34.003, 0, 100)).toBe(34);
    expect(sliderStep(24.5, 0, 100)).toBe(25);
    expect(sliderStep(0, 0, 100)).toBe(0);
    expect(sliderStep(100, 0, 100)).toBe(100);
  });

  it('clamps and survives bad input', () => {
    expect(sliderStep(140, 0, 100)).toBe(100);
    expect(sliderStep(-3, 0, 100)).toBe(0);
    expect(sliderStep(Number.NaN, 0, 100)).toBe(0);
  });
});

// RWA perps 3–8 (NVDA, ANT, SKHYNIX, SPCX, GOOGL, AAPL): base decimals 6,
// base lot 100, quote lot 1. The listing note promises a $0.01 tick and a
// 0.0001-share minimum; both must fall out of the lot sizes alone.
describe('RWA market lots', () => {
  const rwa = { baseDecimals: 6, quoteDecimals: 6, baseLotSize: 100, quoteLotSize: 1 };

  it('has a $0.01 price tick and a 0.0001 minimum size', () => {
    expect(priceTick(rwa)).toBe('0.01');
    expect(sizeTick(rwa)).toBe('0.0001');
  });

  it('sends one lot for one tick and for the minimum size', () => {
    expect(uiPriceToLots({ uiPrice: '0.01', ...rwa })).toBe(1n);
    expect(uiBaseToLots({ uiQuantity: '0.0001', ...rwa })).toBe(1n);
  });

  it('keeps cent prices exact across share-price ranges', () => {
    // NVDA ~$180; the pre-IPO names (ANT, SPCX) have no fixed range.
    for (const [price, lots] of [
      ['0.37', 37n],
      ['181.42', 18_142n],
      ['1234.56', 123_456n],
      ['98765.43', 9_876_543n],
    ] as const) {
      expect(uiPriceToLots({ uiPrice: price, ...rwa })).toBe(lots);
    }
    // Sub-cent input rounds down to the tick.
    expect(uiPriceToLots({ uiPrice: '181.429', ...rwa })).toBe(18_142n);
  });

  it('steps prices by a cent and sizes by 0.0001', () => {
    expect(stepFieldValue('181.42', up, priceTick(rwa), 2)).toBe('181.43');
    expect(stepFieldValue('0.0001', up, sizeTick(rwa), 4)).toBe('0.0002');
  });
});
