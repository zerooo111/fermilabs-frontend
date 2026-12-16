import { describe, expect, it } from 'vitest';
import { marketRiskLimits } from './useOrderForm';

// Weights exactly as prod /config reports them (f32 values widened to I80F48).
const weights = (initAsset: string, initLiab: string) => ({
  init_base_asset_weight: initAsset,
  init_base_liab_weight: initLiab,
  maint_base_asset_weight: '0.95',
  maint_base_liab_weight: '1.05',
});

describe('marketRiskLimits', () => {
  it('reads 10x from the RWA weights 0.90 / 1.10', () => {
    expect(
      marketRiskLimits(weights('0.89999997615814208984', '1.10000002384185791016')).maxLeverage
    ).toBe(10);
  });

  it('keeps 40x for SOL/ETH/BTC (0.975 / 1.025)', () => {
    expect(
      marketRiskLimits(weights('0.97500002384185791016', '1.02499997615814208984')).maxLeverage
    ).toBe(40);
  });

  it('survives f32 error at high leverage', () => {
    // 0.99 / 1.01 as f32.
    expect(
      marketRiskLimits(weights('0.99000000953674316406', '1.00999999046325683594')).maxLeverage
    ).toBe(100);
  });

  it('falls back without weights', () => {
    expect(marketRiskLimits(undefined).maxLeverage).toBe(5);
  });
});
