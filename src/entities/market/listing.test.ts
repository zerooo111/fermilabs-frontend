import { describe, expect, it } from 'vitest';
import { isRwaMarket, marketBaseSymbol, marketListing } from './listing';
import { marketNameToSlug } from './model';

const RWA = [
  ['NVDA-PERP', 'NVIDIA'],
  ['ANT-PERP', 'Anthropic'],
  ['SKHYNIX-PERP', 'SK hynix'],
  ['SPCX-PERP', 'SpaceX'],
  ['GOOGL-PERP', 'Alphabet Class A'],
  ['AAPL-PERP', 'Apple'],
] as const;

describe('marketListing', () => {
  it('names every RWA market by its gateway symbol', () => {
    for (const [symbol, name] of RWA) {
      expect(marketListing(symbol)?.displayName).toBe(name);
      expect(isRwaMarket(symbol)).toBe(true);
    }
    expect(marketListing('SKHYNIX-PERP')?.subtitle).toBe('KRX 000660, in USD');
  });

  it('accepts bases, slugs and lower case', () => {
    expect(marketListing('NVDA')?.displayName).toBe('NVIDIA');
    expect(marketListing('nvda-perp')?.displayName).toBe('NVIDIA');
    expect(marketListing('GOOGL/USDC Perps')?.displayName).toBe('Alphabet Class A');
  });

  it('leaves crypto markets alone', () => {
    for (const symbol of ['SOL-PERP', 'ETH-PERP', 'BTC-PERP', 'SOL/USDC Perps', '', null]) {
      expect(marketListing(symbol)).toBeNull();
      expect(isRwaMarket(symbol)).toBe(false);
    }
  });

  it('agrees with the URL slug', () => {
    for (const [symbol] of RWA) {
      expect(marketNameToSlug(symbol)).toBe(symbol);
      expect(marketBaseSymbol(marketNameToSlug(symbol))).toBe(symbol.replace('-PERP', ''));
    }
  });
});
