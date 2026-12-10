/**
 * The connected wallet's resting limit orders as chart price lines: one dotted
 * line per order, coloured by side, tagged "Sell 0.415". When the chart can
 * act on them, × cancels an order and dragging moves it (cancel + re-place,
 * there is no modify); orders with an expiry can only be cancelled, since a
 * re-placed order would be good-till-cancel.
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
  /** Good-till-cancel (no expiry), so it can be moved. */
  gtc: boolean;
}

/** An action sent for an order and not yet reflected by the feed. */
export type OrderPending = { action: 'cancel' } | { action: 'move'; price: number };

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
      gtc: !(o.expiry > 0),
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

const ORDER_LINE_PREFIX = 'order:';

export const orderLineId = (orderId: string) => `${ORDER_LINE_PREFIX}${orderId}`;

/** The order id behind a line id, or null for a position / SL / TP line. */
export const orderIdOfLine = (lineId: string): string | null =>
  lineId.startsWith(ORDER_LINE_PREFIX) ? lineId.slice(ORDER_LINE_PREFIX.length) : null;

export const sideLabel = (side: ChartOrder['side']) => (side === 'buy' ? 'Buy' : 'Sell');

export const formatSize = (size: number) =>
  size.toLocaleString(undefined, { maximumFractionDigits: 4 });

/**
 * Why an order can't rest at `price`: a buy at or above the mark (a sell at or
 * below it) would cross the book and fill straight away.
 */
export function orderMoveProblem(
  side: ChartOrder['side'],
  price: number,
  markPrice: number | null
): string | null {
  if (!markPrice) return null;
  if (side === 'buy' && price >= markPrice) return 'A buy order must stay below the mark price';
  if (side === 'sell' && price <= markPrice) return 'A sell order must stay above the mark price';
  return null;
}

export function buildOrderLines(
  orders: readonly ChartOrder[],
  colors: { buy: string; sell: string },
  opts: {
    /** Show × and drag handles (wallet connected and the chart can act). */
    editable?: boolean;
    pending?: Readonly<Record<string, OrderPending>>;
  } = {}
): PriceLine[] {
  const { editable = false, pending = {} } = opts;
  return orders
    .map(o => {
      const p = pending[o.id];
      return { o, p, price: p?.action === 'move' ? p.price : o.price };
    })
    .sort((a, b) => b.price - a.price || a.o.id.localeCompare(b.o.id))
    .map(({ o, p, price }): PriceLine => {
      const line: PriceLine = {
        id: orderLineId(o.id),
        price,
        color: o.side === 'buy' ? colors.buy : colors.sell,
        label: `${sideLabel(o.side)} ${formatSize(o.size)}`,
        style: 'dotted',
      };
      if (p) return { ...line, quantity: p.action === 'cancel' ? 'Cancelling…' : 'Moving…' };
      if (!editable) return line;
      return { ...line, closable: true, ...(o.gtc ? { drag: 'move' as const } : {}) };
    });
}
