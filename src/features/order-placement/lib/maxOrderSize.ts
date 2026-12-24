/**
 * The largest order the trade ticket's margin slider offers.
 *
 * Two limits apply to an order, and the smaller one wins:
 * - margin: free collateral at the market's max leverage;
 * - the account cap: the relayer refuses an order that leaves the account's
 *   whole exposure, over every market, above `max_account_leverage` x equity.
 *
 * Both are measured after the fill, so what the fill itself costs (taker fee,
 * slippage) comes off first. At 20x, 0.35% of notional is 7% of the margin.
 */
import type { OrderSide } from './PerpLimitOrderIntent';

export interface ExposurePosition {
  marketId: string;
  /** Signed size in base units: above zero is long. */
  base: number;
  markPrice: number;
}

export interface MaxOrderSizeInput {
  marketId: string;
  side: OrderSide;
  /** Mark for a market order, the typed price for a limit order. */
  price: number;
  freeCollateral: number;
  marketMaxLeverage: number;
  equity: number;
  /** Null when /config does not publish one: only the margin limit applies. */
  accountMaxLeverage: number | null;
  positions: ExposurePosition[];
  /** Expected cost of the fill as a share of its notional. */
  costRate: number;
}

/** In base units; 0 when there is no room for an order on this side. */
export function maxOrderSize(input: MaxOrderSizeInput): number {
  const { marketId, side, price, freeCollateral, marketMaxLeverage, costRate } = input;
  if (!(price > 0)) return 0;
  const byMargin = (freeCollateral * marketMaxLeverage) / (1 + marketMaxLeverage * costRate);

  const cap = input.accountMaxLeverage;
  if (cap === null) return Math.max(0, byMargin / price);

  // Exposure is a sum of absolute sizes, so an order against the position in
  // its own market first shrinks it: that side has the position's size to
  // spare, the other side has that much less.
  const direction = side === 'Buy' ? 1 : -1;
  let used = 0;
  for (const position of input.positions) {
    const notional = position.base * position.markPrice;
    used += position.marketId === marketId ? direction * notional : Math.abs(notional);
  }
  const byAccount = (cap * input.equity - used) / (1 + cap * costRate);

  return Math.max(0, Math.min(byMargin, byAccount) / price);
}
