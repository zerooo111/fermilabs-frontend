import { describe, expect, it } from 'vitest';
import { LOGO_KEYS, logoKey } from './token-logo-key';

/** LOGOS in token-logo.tsx is typed Record<LogoKey, ...>, so a key means a mark. */
const hasMark = (symbol: string) => (LOGO_KEYS as readonly string[]).includes(logoKey(symbol));

describe('logoKey', () => {
  it('maps the RWA equity tickers and their aliases onto a mark', () => {
    const symbols = [
      'NVDA',
      'NVIDIA',
      'GOOGL',
      'GOOG',
      'AAPL',
      'APPLE',
      'SPCX',
      'SPACEX',
      'ANT',
      'ANTHROPIC',
      'SKHYNIX',
      'SK hynix',
      'SK_HYNIX',
      'HYNIX',
      '000660',
    ];
    for (const symbol of symbols) {
      expect(hasMark(symbol), symbol).toBe(true);
    }
  });

  it('tolerates a PERP suffix and surrounding whitespace', () => {
    expect(logoKey(' nvda-perp ')).toBe('NVDA');
    expect(logoKey('SOL-PERP')).toBe('SOL');
    expect(logoKey('SKHYNIX-PERP')).toBe('SKHYNIX');
  });

  it('leaves unknown symbols to the lettered fallback', () => {
    expect(hasMark('WIF')).toBe(false);
  });
});
