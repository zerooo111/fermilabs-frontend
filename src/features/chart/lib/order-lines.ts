/**
 * The connected wallet's resting limit orders as chart price lines: one
 * read-only line per order, coloured by side, tagged "Sell 0.415".
 */
import type { PriceLine } from 'candleframe/chart';
import type { Order } from '@/shared/api/useSequencerApi';
import { isExpired } from '@/shared/lib/order-expiry';

export interface ChartOrder {
  id: string;
  side: 'buy' | 'sell';
  /** UI units. */
  price: number;
  /** Base units. */
  size: number;
}

interface OrderMarket {
  uuid: string;
  baseDecimals: number;
  quoteDecimals: number;
}

/**
 * The orders to draw for one market: this wallet's, not yet expired, in UI
 * units. Orders from another market or another owner (the feed still holds
 * the previous wallet's until the new one's first account event) are dropped.
 */
export function toChartOrders(
  orders: readonly Order[],
  market: OrderMarket,
  owner: string,
  nowMs: number
): ChartOrder[] {
  const baseScale = 10 ** market.baseDecimals;
  const quoteScale = 10 ** market.quoteDecimals;
  return orders
    .filter(o => o.market_id === market.uuid)
    .filter(o => !o.owner || o.owner === owner)
    .filter(o => !isExpired(o.expiry, nowMs))
    .map(o => ({
      id: String(o.order_id),
      side: o.side === 'Buy' ? ('buy' as const) : ('sell' as const),
      price: o.price / quoteScale,
      size: o.quantity / baseScale,
    }))
    .filter(o => Number.isFinite(o.price) && o.price > 0 && o.size > 0);
}

/** The soonest future expiry among `orders` (ms), or null if none is timed. */
export function nextExpiry(orders: readonly Order[], nowMs: number): number | null {
  let next: number | null = null;
  for (const o of orders) {
    if (o.expiry > nowMs && (next === null || o.expiry < next)) next = o.expiry;
  }
  return next;
}

export const orderLineId = (orderId: string) => `order:${orderId}`;

export function buildOrderLines(
  orders: readonly ChartOrder[],
  colors: { buy: string; sell: string }
): PriceLine[] {
  return [...orders]
    .sort((a, b) => b.price - a.price || a.id.localeCompare(b.id))
    .map(o => ({
      id: orderLineId(o.id),
      price: o.price,
      color: o.side === 'buy' ? colors.buy : colors.sell,
      label: `${o.side === 'buy' ? 'Buy' : 'Sell'} ${o.size.toLocaleString(undefined, {
        maximumFractionDigits: 4,
      })}`,
      style: 'dotted' as const,
    }));
}
