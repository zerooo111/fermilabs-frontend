/**
 * The connected wallet's resting limit orders in one market, for the chart.
 * Reads the same live feed as the Orders tab (userOpenOrdersAtom, kept current
 * by the account stream), so lines follow placements, fills and cancels as
 * they stream in, and empty out when the wallet disconnects.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useWallet } from '@solana/wallet-adapter-react';
import { userOpenOrdersAtom } from '@/shared/api/sse-atoms';
import { nextExpiry, toChartOrders, type ChartOrder } from '@/features/chart/lib/order-lines';

// setTimeout overflows past ~24.8 days; re-check at least this often.
const MAX_WAIT_MS = 60 * 60 * 1000;
const NO_ORDERS: readonly ChartOrder[] = [];

export function useChartOrders(
  market: { uuid: string; baseDecimals: number; quoteDecimals: number } | null
): readonly ChartOrder[] {
  const { publicKey } = useWallet();
  const owner = publicKey?.toBase58() ?? null;
  const orders = useAtomValue(userOpenOrdersAtom);
  const [now, setNow] = useState(() => Date.now());

  // A timed order's line goes when it expires, even if the feed is quiet.
  useEffect(() => {
    const next = nextExpiry(orders, Date.now());
    if (next === null) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(next - Date.now() + 50, MAX_WAIT_MS)
    );
    return () => window.clearTimeout(timer);
  }, [orders, now]);

  const uuid = market?.uuid;
  const baseDecimals = market?.baseDecimals;
  const quoteDecimals = market?.quoteDecimals;
  const computed = useMemo(() => {
    if (!owner || uuid === undefined || baseDecimals === undefined || quoteDecimals === undefined) {
      return NO_ORDERS;
    }
    return toChartOrders(orders, { uuid, baseDecimals, quoteDecimals }, owner, Date.now());
    // `now` only re-runs this when an expiry passes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, owner, uuid, baseDecimals, quoteDecimals, now]);

  // Keep the same array while nothing drawn changed, so the chart doesn't
  // re-render on every account event (balances, PnL) that leaves orders alone.
  const stable = useRef<readonly ChartOrder[]>(NO_ORDERS);
  if (JSON.stringify(stable.current) !== JSON.stringify(computed)) stable.current = computed;
  return stable.current;
}
