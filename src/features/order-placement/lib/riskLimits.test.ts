import { describe, expect, it } from 'vitest';
import { marketRiskForTier, marketRiskLimits } from './useOrderForm';
import type { ServerConfigMarket, ServerMarginPolicy } from '@/entities/server';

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

// /config's two tiers for SOL-PERP: standard 20x, whitelisted 40x.
const market = (extra: Partial<ServerConfigMarket> = {}): ServerConfigMarket => ({
  market_index: 0,
  name: 'SOL-PERP',
  execution_queue: { address: 'queue' },
  risk: weights('0.95', '1.05'),
  ...extra,
});

const policy: ServerMarginPolicy = {
  status: 'ok',
  tiers: {
    standard: { market_risk_key: 'risk', max_account_leverage: '20' },
    whitelisted: { market_risk_key: 'risk_whitelisted', max_account_leverage: '20' },
  },
};

describe('marketRiskForTier', () => {
  const whitelisted = market({
    risk_whitelisted: weights('0.97500002384185791016', '1.02499997615814208984'),
  });

  it('reads risk_whitelisted for the whitelisted tier', () => {
    expect(
      marketRiskLimits(marketRiskForTier(whitelisted, policy, 'whitelisted')).maxLeverage
    ).toBe(40);
  });

  it('reads risk for the standard tier', () => {
    expect(marketRiskLimits(marketRiskForTier(whitelisted, policy, 'standard')).maxLeverage).toBe(
      20
    );
  });

  it('falls back to risk without a margin_policy', () => {
    expect(
      marketRiskLimits(marketRiskForTier(whitelisted, undefined, 'whitelisted')).maxLeverage
    ).toBe(20);
  });

  it('falls back to risk when the market has no block for the tier', () => {
    expect(marketRiskLimits(marketRiskForTier(market(), policy, 'whitelisted')).maxLeverage).toBe(
      20
    );
  });

  it('falls back to the default without any weights', () => {
    const bare = market({ risk: undefined });
    expect(marketRiskForTier(bare, policy, 'whitelisted')).toBeUndefined();
    expect(marketRiskLimits(marketRiskForTier(bare, policy, 'whitelisted')).maxLeverage).toBe(5);
    expect(marketRiskLimits(marketRiskForTier(undefined, policy, 'standard')).maxLeverage).toBe(5);
  });
});
