import { describe, expect, it } from 'vitest';
import { missingPerpMarketIndices, serverConfigPerpMarketIndices } from './mango-client';
import type { ServerConfig } from '@/entities/server';

describe('missingPerpMarketIndices', () => {
  it('is empty when the group knows every required market', () => {
    expect(missingPerpMarketIndices([0, 1, 2], [0, 2])).toEqual([]);
  });

  it('lists markets added after the group was loaded', () => {
    expect(missingPerpMarketIndices([0, 1, 2], [0, 1, 2, 3, 4, 5, 6, 7, 8])).toEqual([
      3, 4, 5, 6, 7, 8,
    ]);
  });

  it('reports each missing index once', () => {
    expect(missingPerpMarketIndices([0], [3, 3, 0])).toEqual([3]);
  });
});

describe('serverConfigPerpMarketIndices', () => {
  it('reads market indices from /config', () => {
    const cfg = { markets: [{ market_index: 0 }, { market_index: 8 }] } as unknown as ServerConfig;
    expect(serverConfigPerpMarketIndices(cfg)).toEqual([0, 8]);
  });

  it('handles a missing config', () => {
    expect(serverConfigPerpMarketIndices(null)).toEqual([]);
  });
});
