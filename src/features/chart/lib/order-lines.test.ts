import { describe, expect, it } from 'vitest';
import type { Order } from '@/shared/api/useSequencerApi';
import {
  buildOrderLines,
  nextExpiry,
  orderIdOfLine,
  orderMoveProblem,
  toChartOrders,
  type ChartOrder,
} from './order-lines';

const WALLET = 'CJBeLPrBjvQ3nFBeqNGNLz4QcJ2bdLRemzFta4f5ZJhA';
const SOL_PERP = { uuid: '0', baseDecimals: 9, quoteDecimals: 6 };
const NOW = 1796891718_000;
const COLORS = { buy: '#219e61', sell: '#d53736' };

// Native units, as mapV2AccountOrders produces them (0.415 SOL at 60.25 USDC).
const order = (over: Partial<Order> = {}): Order => ({
  order_id: '1111416330441000485590232',
  market_id: '0',
  market_name: 'SOL-PERP',
  owner: WALLET,
  side: 'Sell',
  price: 60_250_000,
  quantity: 415_000_000,
  expiry: 1796892618_000,
  timestamp: 0,
  base_mint: '',
  quote_mint: '',
  ...over,
});

describe('toChartOrders', () => {
  it('converts to UI units', () => {
    expect(toChartOrders([order()], SOL_PERP, WALLET, NOW)).toEqual([
      { id: '1111416330441000485590232', side: 'sell', price: 60.25, size: 0.415, gtc: false },
    ]);
  });

  it('keeps only the selected market', () => {
    expect(toChartOrders([order({ market_id: '1' })], SOL_PERP, WALLET, NOW)).toEqual([]);
  });

  it("drops another wallet's orders", () => {
    expect(toChartOrders([order({ owner: 'someone-else' })], SOL_PERP, WALLET, NOW)).toEqual([]);
  });

  it('drops expired orders and keeps good-till-cancel ones', () => {
    const expired = order({ order_id: 'a', expiry: NOW - 1 });
    const gtc = order({ order_id: 'b', expiry: 0 });
    expect(toChartOrders([expired, gtc], SOL_PERP, WALLET, NOW).map(o => o.id)).toEqual(['b']);
  });
});

describe('nextExpiry', () => {
  it('finds the soonest future expiry', () => {
    const orders = [
      order({ expiry: 0 }),
      order({ expiry: NOW - 5 }),
      order({ expiry: NOW + 900_000 }),
      order({ expiry: NOW + 60_000 }),
    ];
    expect(nextExpiry(orders, NOW)).toBe(NOW + 60_000);
  });

  it('is null with no timed orders', () => {
    expect(nextExpiry([order({ expiry: 0 })], NOW)).toBeNull();
  });
});

describe('buildOrderLines', () => {
  it('draws one read-only line per order, coloured and labelled by side', () => {
    const lines = buildOrderLines(
      [
        { id: '1', side: 'sell', price: 60.25, size: 0.415, gtc: true },
        { id: '2', side: 'buy', price: 59.5, size: 1.25, gtc: true },
        { id: '3', side: 'sell', price: 61.21, size: 0.415, gtc: true },
      ],
      COLORS
    );
    expect(lines).toEqual([
      { id: 'order:3', price: 61.21, color: COLORS.sell, label: 'Sell 0.415', style: 'dotted' },
      { id: 'order:1', price: 60.25, color: COLORS.sell, label: 'Sell 0.415', style: 'dotted' },
      { id: 'order:2', price: 59.5, color: COLORS.buy, label: 'Buy 1.25', style: 'dotted' },
    ]);
    for (const line of lines) {
      expect(line).not.toHaveProperty('drag');
      expect(line).not.toHaveProperty('closable');
    }
  });
});

describe('editable order lines', () => {
  const gtc: ChartOrder = { id: '1', side: 'sell', price: 60.25, size: 0.415, gtc: true };
  const timed: ChartOrder = { id: '2', side: 'buy', price: 59.5, size: 1.25, gtc: false };

  it('lets a GTC order be dragged and closed, a timed one only closed', () => {
    const [a, b] = buildOrderLines([gtc, timed], COLORS, { editable: true });
    expect(a).toMatchObject({ id: 'order:1', drag: 'move', closable: true });
    expect(b).toMatchObject({ id: 'order:2', closable: true });
    expect(b).not.toHaveProperty('drag');
  });

  it('holds a moving order at its new price, locked', () => {
    const [line] = buildOrderLines([gtc], COLORS, {
      editable: true,
      pending: { '1': { action: 'move', price: 61 } },
    });
    expect(line).toMatchObject({ price: 61, quantity: 'Moving…' });
    expect(line).not.toHaveProperty('drag');
    expect(line).not.toHaveProperty('closable');
  });

  it('marks a cancelling order', () => {
    const [line] = buildOrderLines([gtc], COLORS, {
      editable: true,
      pending: { '1': { action: 'cancel' } },
    });
    expect(line).toMatchObject({ price: 60.25, quantity: 'Cancelling…' });
  });
});

describe('orderIdOfLine', () => {
  it('reads order lines and ignores position lines', () => {
    expect(orderIdOfLine('order:123')).toBe('123');
    expect(orderIdOfLine('stop_loss')).toBeNull();
  });
});

describe('orderMoveProblem', () => {
  it('keeps buys below and sells above the mark', () => {
    expect(orderMoveProblem('buy', 59, 60)).toBeNull();
    expect(orderMoveProblem('buy', 60, 60)).toMatch(/below/);
    expect(orderMoveProblem('sell', 61, 60)).toBeNull();
    expect(orderMoveProblem('sell', 59.9, 60)).toMatch(/above/);
    expect(orderMoveProblem('buy', 70, null)).toBeNull();
  });
});
