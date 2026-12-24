import { describe, expect, it } from 'vitest';
import { maxOrderSize, type MaxOrderSizeInput } from './maxOrderSize';

const base: MaxOrderSizeInput = {
  marketId: '0',
  side: 'Buy',
  price: 50,
  freeCollateral: 10,
  marketMaxLeverage: 20,
  equity: 10,
  accountMaxLeverage: 20,
  positions: [],
  costRate: 0,
};
const long = { marketId: '0', base: 3, markPrice: 50 };

describe('maxOrderSize', () => {
  it('is free collateral at max leverage on an empty account', () => {
    expect(maxOrderSize(base)).toBeCloseTo(4);
  });

  it('leaves room for what the fill costs', () => {
    const size = maxOrderSize({ ...base, costRate: 0.0035 });
    const notional = size * 50;
    expect(notional / (10 - notional * 0.0035)).toBeCloseTo(20);
  });

  it('counts positions in every market against the account cap', () => {
    // $150 long here and $30 short elsewhere leave $20 of the $200.
    const positions = [long, { marketId: '2', base: -0.001, markPrice: 30_000 }];
    expect(maxOrderSize({ ...base, positions })).toBeCloseTo(0.4);
  });

  it('gives the closing side the position to unwind first', () => {
    const input = { ...base, positions: [long], freeCollateral: 100 };
    expect(maxOrderSize({ ...input, side: 'Sell' })).toBeCloseTo(7);
    expect(maxOrderSize(input)).toBeCloseTo(1);
  });

  it('is 0 at the cap, without collateral or without a price', () => {
    expect(maxOrderSize({ ...base, positions: [{ ...long, base: 5 }] })).toBe(0);
    expect(maxOrderSize({ ...base, freeCollateral: 0 })).toBe(0);
    expect(maxOrderSize({ ...base, price: 0 })).toBe(0);
  });

  it('uses the margin limit alone when no account cap is published', () => {
    expect(maxOrderSize({ ...base, accountMaxLeverage: null, positions: [long] })).toBeCloseTo(4);
  });

  it('stays under the cap in the cases the relayer refused on prod', () => {
    // equity, leverage before the order, the order's price, the size the ticket offered
    const refused = [
      [1.172325, 7.7, 1536, 0.012611],
      [1.176927, 7.7, 1536, 0.009475],
      [1.104752, 17.67, 46294.5, 0.000233],
      [1.10774, 17.67, 46329, 0.000123],
      [0.930717, 19.66, 46339, 0.000155],
      [8.205613, 15.84, 58.62, 1.10771],
    ];
    for (const [equity, before, price, offered] of refused) {
      const size = maxOrderSize({
        ...base,
        marketId: '1',
        price,
        equity,
        freeCollateral: equity,
        positions: [{ marketId: '9', base: equity * before, markPrice: 1 }],
        costRate: 0.0035,
      });
      expect(size).toBeLessThan(offered);
      expect((equity * before + size * price) / equity).toBeLessThan(20);
    }
  });
});
