/**
 * Order-entry rules for the RWA perps (markets 3–8) and the account-slot
 * limits that come with trading more markets. Pure functions, so the ticket
 * can check an order before the wallet or relayer sees it.
 *
 * Source: fermi-v1 docs/operations/2026-12-16-rwa-note-frontend.md §4.
 */
import type { OrderSide } from './PerpLimitOrderIntent';

/** Markets 0–2 are SOL/ETH/BTC; every market from 3 on is an RWA perp. */
export const FIRST_RWA_MARKET_INDEX = 3;

/** How far from the oracle an RWA order's unfilled remainder may rest. */
export const RWA_PRICE_BAND = 0.05;

export function isRwaMarketIndex(marketIndex: number | null | undefined): boolean {
  return (
    typeof marketIndex === 'number' &&
    Number.isInteger(marketIndex) &&
    marketIndex >= FIRST_RWA_MARKET_INDEX
  );
}

const usd = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * The program does not post the unfilled remainder of a bid above
 * 1.05 × oracle or of an ask below 0.95 × oracle; whatever matches still
 * executes. A warning, not a block: the trader may only want the fill.
 */
export function priceBandWarning(input: {
  marketIndex: number | null | undefined;
  side: OrderSide;
  price: number;
  oraclePrice: number | null | undefined;
}): string | null {
  const { marketIndex, side, price, oraclePrice } = input;
  if (!isRwaMarketIndex(marketIndex)) return null;
  if (!(price > 0) || !oraclePrice || !(oraclePrice > 0)) return null;
  if (side === 'Buy') {
    const limit = oraclePrice * (1 + RWA_PRICE_BAND);
    if (price <= limit) return null;
    return `Price is more than 5% above the oracle (${usd(limit)}). Only the part that fills now executes; the rest is not posted to the book.`;
  }
  const limit = oraclePrice * (1 - RWA_PRICE_BAND);
  if (price >= limit) return null;
  return `Price is more than 5% below the oracle (${usd(limit)}). Only the part that fills now executes; the rest is not posted to the book.`;
}

/** `PerpPosition::market_index` of an unused slot. */
export const PERP_MARKET_INDEX_UNSET = 65535;

/** The program caps an account's health accounts at 28 (`max_health_accounts`). */
export const MAX_HEALTH_ACCOUNTS = 28;

/** Rent for one more perp position slot, at the 2026-12-15 rent rate. */
export const PERP_SLOT_RENT_SOL = 0.0008;

/**
 * Most perp slots an account can grow to: each token and perp slot takes two
 * health accounts, each serum3 slot one, out of 28. With 8 token slots, 6.
 */
export function maxPerpSlots(tokenSlotCount: number, serum3SlotCount = 0): number {
  return Math.max(0, Math.floor((MAX_HEALTH_ACCOUNTS - 2 * tokenSlotCount - serum3SlotCount) / 2));
}

export type PerpSlotStatus =
  /** The account already trades this market, or has a free slot for it. */
  | { kind: 'ok' }
  /** No free slot, but the account can grow by `addable` slots. */
  | { kind: 'expand'; perpSlotCount: number; maxPerpSlots: number; addable: number }
  /** No free slot and already at the most perp markets one account can hold. */
  | { kind: 'full'; maxPerpSlots: number };

export function perpSlotStatus(input: {
  /** `market_index` of every perp slot, used or not. */
  perpSlotMarketIndices: number[];
  tokenSlotCount: number;
  serum3SlotCount?: number;
  marketIndex: number;
}): PerpSlotStatus {
  const { perpSlotMarketIndices, tokenSlotCount, serum3SlotCount = 0, marketIndex } = input;
  if (perpSlotMarketIndices.includes(marketIndex)) return { kind: 'ok' };
  if (perpSlotMarketIndices.includes(PERP_MARKET_INDEX_UNSET)) return { kind: 'ok' };
  const max = maxPerpSlots(tokenSlotCount, serum3SlotCount);
  const perpSlotCount = perpSlotMarketIndices.length;
  if (perpSlotCount >= max) return { kind: 'full', maxPerpSlots: max };
  return { kind: 'expand', perpSlotCount, maxPerpSlots: max, addable: max - perpSlotCount };
}

export function perpSlotMessage(status: PerpSlotStatus, marketName?: string): string | null {
  const market = marketName ? ` ${marketName}` : ' this market';
  if (status.kind === 'expand') {
    return `Your account has no free perp market slot. Add one to trade${market} (about ${PERP_SLOT_RENT_SOL} SOL of rent per slot).`;
  }
  if (status.kind === 'full') {
    return `Your account already uses ${status.maxPerpSlots} perp markets, the most one account can hold. Close your position and orders in another market to trade${market}.`;
  }
  return null;
}

/**
 * The same check for a basket of orders across markets: every market not yet
 * on the account needs its own free slot.
 */
export function basketPerpSlotProblem(input: {
  perpSlotMarketIndices: number[];
  tokenSlotCount: number;
  serum3SlotCount?: number;
  marketIndices: number[];
}): string | null {
  const { perpSlotMarketIndices, tokenSlotCount, serum3SlotCount = 0, marketIndices } = input;
  const newMarkets = new Set(marketIndices.filter(i => !perpSlotMarketIndices.includes(i)));
  const free = perpSlotMarketIndices.filter(i => i === PERP_MARKET_INDEX_UNSET).length;
  if (newMarkets.size <= free) return null;
  const max = maxPerpSlots(tokenSlotCount, serum3SlotCount);
  const inUse = perpSlotMarketIndices.length - free;
  if (inUse + newMarkets.size > max) {
    return `These orders need ${inUse + newMarkets.size} perp markets on your account; one account holds at most ${max}. Close your position and orders in another market first.`;
  }
  const missing = newMarkets.size - free;
  return `Your account needs ${missing} more perp market slot${missing === 1 ? '' : 's'} for these orders. Expand it from the trade ticket (about ${PERP_SLOT_RENT_SOL} SOL of rent per slot).`;
}

/** Relayer or program text for `NoFreePerpPositionIndex` (error 6013, 0x177d). */
export function isNoFreePerpSlotError(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes('nofreeperppositionindex') ||
    t.includes('no free perp position index') ||
    /"custom":\s*6013\b/.test(t) ||
    /error number: 6013\b/.test(t) ||
    t.includes('custom program error: 0x177d')
  );
}

export const NO_FREE_PERP_SLOT_MESSAGE =
  'Your account has no free perp market slot for this market. Expand your account, or close your position and orders in another market.';

/**
 * While a market is `reduce_only`, an order that adds exposure is retried,
 * charged and stalls the market's queue for about 10 s, so block it here.
 * `positionBase` is the signed position in base units (long > 0).
 */
export function reduceOnlyViolation(input: {
  marketReduceOnly: boolean;
  side: OrderSide;
  size: number;
  positionBase: number;
  /** The order's own reduce-only flag: the program then clamps it to the position. */
  orderReduceOnly?: boolean;
}): string | null {
  const { marketReduceOnly, side, size, positionBase, orderReduceOnly = false } = input;
  if (!marketReduceOnly || !(size > 0)) return null;
  const lead = 'This market only accepts orders that reduce a position.';
  if (positionBase === 0) return `${lead} You have no position here.`;
  const buying = side === 'Buy';
  if (buying === positionBase > 0) {
    return `${lead} ${buying ? 'Sell' : 'Buy'} to reduce your ${positionBase > 0 ? 'long' : 'short'}.`;
  }
  const held = Math.abs(positionBase);
  // Tolerate float noise from UI-scaled sizes.
  if (!orderReduceOnly && size > held * (1 + 1e-9)) {
    return `${lead} The size is larger than your position (${held}).`;
  }
  return null;
}
