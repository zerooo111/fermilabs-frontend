/**
 * token-logo-key.ts
 * Symbol → logo key for TokenLogo. Kept out of token-logo.tsx so it can be
 * imported and tested without the SVG marks.
 */

/** Every base we draw a mark for; token-logo.tsx holds one entry per key. */
export const LOGO_KEYS = [
  'SOL',
  'BTC',
  'ETH',
  'NVDA',
  'GOOGL',
  'AAPL',
  'SPCX',
  'ANT',
  'SKHYNIX',
] as const;

export type LogoKey = (typeof LOGO_KEYS)[number];

// We don't know yet which base string the gateway will serve for the RWA
// equities, so every plausible spelling points at one key. `SK hynix` and
// `SK_HYNIX` already collapse to SKHYNIX in the normalisation below.
const ALIASES: Record<string, LogoKey> = {
  NVIDIA: 'NVDA',
  GOOG: 'GOOGL',
  APPLE: 'AAPL',
  SPACEX: 'SPCX',
  ANTHROPIC: 'ANT',
  HYNIX: 'SKHYNIX',
  '000660': 'SKHYNIX',
};

/**
 * Some call sites pass a raw market name, so drop a `-PERP`/`PERP` suffix and
 * any spaces, hyphens or underscores before looking the symbol up.
 */
export function logoKey(symbol: string): string {
  const key = symbol
    .trim()
    .toUpperCase()
    .replace(/[\s_-]*PERP$/, '')
    .replace(/[\s_-]/g, '');
  return ALIASES[key] ?? key;
}
