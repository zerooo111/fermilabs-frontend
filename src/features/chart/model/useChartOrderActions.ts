/**
 * Cancel and move for the wallet's resting orders on the chart. There is no
 * modify instruction, so a move cancels the order and places a new limit order
 * with the same side and remaining size at the new price. The cancel goes
 * first so the two never rest together (and never both reserve margin); if the
 * new order then fails, the user is told the old one is gone. While the
 * market's intake is paused there are no actions: the lines are read-only.
 */
import { useMemo, useRef } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { toast } from '@/shared/ui/toast';
import { useMarketTradingState } from '@/entities/market';
import { usePerps } from '@/features/order-placement/lib/usePerps';
import type { ChartOrder } from '@/features/chart/lib/order-lines';
import type { ChartOrderActions } from './usePositionPriceLines';

export function useChartOrderActions(
  orders: readonly ChartOrder[],
  market: { uuid: string; tickSize: number } | null,
  markPrice: number | null
): ChartOrderActions | undefined {
  const { publicKey } = useWallet();
  const perps = usePerps();
  // usePerps hands out new functions every render; read them at call time.
  const perpsRef = useRef(perps);
  perpsRef.current = perps;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const markRef = useRef(markPrice);
  markRef.current = markPrice;

  const connected = !!publicKey;
  const uuid = market?.uuid;
  const tickSize = market?.tickSize;
  // Intake paused: cancels and moves would be refused, so the lines go read-only.
  const { intakeBlocked } = useMarketTradingState(uuid);

  return useMemo(() => {
    if (!connected || uuid === undefined || !tickSize || intakeBlocked) return undefined;
    const decimals = Math.max(0, Math.ceil(-Math.log10(tickSize) - 1e-9));

    const cancel = async (orderId: string) =>
      (await perpsRef.current.cancelOrder(orderId, uuid)).success;

    const move = async (orderId: string, price: number) => {
      const order = ordersRef.current.find(o => o.id === orderId);
      if (!order) return false;
      const cancelled = await perpsRef.current.cancelOrder(orderId, uuid);
      if (!cancelled.success) return false;
      const priceText = price.toFixed(decimals);
      const placed = await perpsRef.current.openPosition({
        side: order.side === 'buy' ? 'Buy' : 'Sell',
        price: priceText,
        size: String(order.size),
        // openPosition only reads side, price, size and reduceOnly.
        leverage: '1',
        marginMode: 'cross',
      });
      if (!placed.success) {
        toast.error(`Order cancelled, but re-placing it at ${priceText} failed`);
      }
      return placed.success;
    };

    return { cancel, move, markPrice: () => markRef.current };
  }, [connected, uuid, tickSize, intakeBlocked]);
}
