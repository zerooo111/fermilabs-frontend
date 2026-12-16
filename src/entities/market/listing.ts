/**
 * What the market list from the gateway does not carry: the company behind
 * each RWA ticker. Keyed by base symbol ("NVDA" for NVDA-PERP), so a market
 * keeps its name whichever index it is listed at.
 */

export interface MarketListing {
  /** Company name, e.g. "NVIDIA". */
  displayName: string;
  /** Extra line where the name alone is ambiguous. */
  subtitle?: string;
  /** Synthetic perp on a traditional asset (§7 disclosures apply). */
  rwa: boolean;
}

const LISTINGS: Record<string, MarketListing> = {
  NVDA: { displayName: 'NVIDIA', rwa: true },
  ANT: { displayName: 'Anthropic', rwa: true },
  SKHYNIX: { displayName: 'SK hynix', subtitle: 'KRX 000660, in USD', rwa: true },
  SPCX: { displayName: 'SpaceX', rwa: true },
  GOOGL: { displayName: 'Alphabet Class A', rwa: true },
  AAPL: { displayName: 'Apple', rwa: true },
};

/** "NVDA-PERP", "nvda", "NVDA/USDC Perps" → "NVDA". */
export function marketBaseSymbol(nameOrSymbol: string): string {
  return (nameOrSymbol.trim().split(/\s+/)[0] ?? '').split(/[-/]/)[0].toUpperCase();
}

export function marketListing(nameOrSymbol: string | null | undefined): MarketListing | null {
  if (!nameOrSymbol) return null;
  return LISTINGS[marketBaseSymbol(nameOrSymbol)] ?? null;
}

export function isRwaMarket(nameOrSymbol: string | null | undefined): boolean {
  return marketListing(nameOrSymbol)?.rwa ?? false;
}
