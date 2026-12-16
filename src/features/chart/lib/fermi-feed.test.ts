import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { FeedEvent } from 'candleframe/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFermiFeed } from './fermi-feed';

// A market with no mark symbol: the gateway answers
// GET /v2/candles/:market?price=mark with 404 {"error":"mark_unavailable"}.
const httpError = (status: number, data: unknown) =>
  new AxiosError('Request failed with status code ' + status, 'ERR_BAD_REQUEST', undefined, null, {
    status,
    statusText: '',
    data,
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
  });

const feed = (source: 'mark' | 'ltp' = 'mark') =>
  createFermiFeed({
    marketId: '3',
    symbol: 'AAPL-PERP',
    base: 'AAPL',
    quote: 'USDC',
    tickSize: 0.01,
    conversion: { base_decimals: 9, quote_decimals: 6, base_lot_size: 1, quote_lot_size: 1 },
    interval: '1h',
    source,
  });

// Resolves once the feed has emitted at least `count` events.
function connect(count: number) {
  const events: FeedEvent[] = [];
  let settle: () => void;
  const done = new Promise<void>(resolve => {
    settle = resolve;
  });
  const instance = feed();
  const connection = instance.connect(event => {
    events.push(event);
    if (events.length >= count) settle();
  });
  return { instance, connection, events, done };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createFermiFeed history load', () => {
  it('treats a 404 as empty history, not an error', async () => {
    vi.spyOn(axios, 'get').mockRejectedValue(httpError(404, { error: 'mark_unavailable' }));

    const { instance, events, done } = connect(2);
    await done;

    expect(events).toEqual([
      { type: 'stream.status', stream: 'candles', status: 'loading' },
      {
        type: 'stream.status',
        stream: 'candles',
        status: 'loading',
        message: 'No price data yet',
      },
    ]);

    // Live SSE mark ticks still seed the forming candle.
    instance.pushPrice(255.5);
    expect(events[events.length - 1]).toMatchObject({
      type: 'candles.history',
      candles: [{ open: 255.5, high: 255.5, low: 255.5, close: 255.5 }],
    });
  });

  it('keeps showing the error state for other failures', async () => {
    vi.spyOn(axios, 'get').mockRejectedValue(httpError(500, { error: 'internal' }));

    const { events, done } = connect(2);
    await done;

    expect(events[1]).toMatchObject({
      type: 'stream.status',
      stream: 'candles',
      status: 'error',
      message: 'Request failed with status code 500',
    });
  });

  it('reports older pages as exhausted when the endpoint 404s', async () => {
    vi.spyOn(axios, 'get').mockRejectedValue(httpError(404, { error: 'mark_unavailable' }));

    const { connection, events, done } = connect(2);
    await done;
    connection.loadOlder?.(Date.now());
    await vi.waitFor(() => expect(events).toHaveLength(3));

    expect(events[2]).toEqual({ type: 'candles.prepend', candles: [], exhausted: true });
  });
});
