/**
 * Draws the open position, its SL and its TP as CandleFrame price lines and
 * turns drags on them into trigger-leg edits:
 *   • drag the SL or TP line to move it, × removes it
 *   • drag out of the position line to place a new leg; beyond the mark in the
 *     position's favour it is a take profit, against it a stop loss
 * A saved price is held until the keeper echoes it, so the line doesn't jump
 * back between the save and the next poll.
 *
 * The wallet's resting limit orders are drawn here too, under the position's
 * lines (setPriceLines replaces every host line, so all of a pane's lines go
 * through one call). With order actions, × cancels an order and dragging a
 * good-till-cancel order moves it; the line holds "Cancelling…" / "Moving…"
 * until the feed drops the old order.
 */
import { useEffect, useRef, useState } from 'react';
import type { ChartApi, PriceLine } from 'candleframe/chart';
import { toast } from '@/shared/ui/toast';
import type { ChartPosition, TriggerKind } from '@/features/chart/ui/PositionLines';
import {
  buildOrderLines,
  formatSize,
  orderIdOfLine,
  orderMoveProblem,
  sideLabel,
  type ChartOrder,
  type OrderPending,
} from '@/features/chart/lib/order-lines';

/** What the chart can do to the wallet's resting orders. */
export interface ChartOrderActions {
  /** Cancels one order; resolves false if it wasn't sent. */
  cancel: (orderId: string) => Promise<boolean>;
  /** Re-places one order at `price` (cancel + place); resolves false if it wasn't moved. */
  move: (orderId: string, price: number) => Promise<boolean>;
  /** The current mark; orders must stay on their side of it. */
  markPrice: () => number | null;
}

const LABEL: Record<TriggerKind, string> = { stop_loss: 'SL', take_profit: 'TP' };
// Give up waiting for the keeper to echo a save after this long.
const PENDING_TIMEOUT_MS = 20_000;
const BUY = '#219e61';
const SELL = '#d53736';

interface Pending {
  kind: TriggerKind;
  /** null = removing the leg. */
  price: number | null;
}

const decimalsOf = (tick: number) => Math.max(0, Math.ceil(-Math.log10(tick) - 1e-9));

const formatSigned = (n: number) =>
  `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const pnlAt = (pos: ChartPosition, price: number) =>
  (price - pos.entryPrice) * pos.size * (pos.side === 'long' ? 1 : -1);

// Which leg a price would be: beyond the mark in the position's favour is a
// take profit, against it a stop loss.
const kindAt = (pos: ChartPosition, price: number): TriggerKind => {
  const ref = pos.markPrice || pos.entryPrice;
  const favourable = pos.side === 'long' ? price > ref : price < ref;
  return favourable ? 'take_profit' : 'stop_loss';
};

// A leg on the wrong side of the mark would fire on the keeper's next poll.
const problemWith = (pos: ChartPosition, kind: TriggerKind, price: number) => {
  const long = pos.side === 'long';
  const mark = pos.markPrice;
  if (!mark) return null;
  if (kind === 'stop_loss' && (long ? price >= mark : price <= mark)) {
    return `Stop loss must be ${long ? 'below' : 'above'} the mark price`;
  }
  if (kind === 'take_profit' && (long ? price <= mark : price >= mark)) {
    return `Take profit must be ${long ? 'above' : 'below'} the mark price`;
  }
  return null;
};

function buildLines(pos: ChartPosition, pending: Pending | null, editable: boolean): PriceLine[] {
  const lines: PriceLine[] = [];
  const long = pos.side === 'long';
  if (pos.entryPrice > 0) {
    const pnl = pos.unrealizedPnl;
    lines.push({
      id: 'entry',
      price: pos.entryPrice,
      color: (pnl ?? 0) >= 0 ? BUY : SELL,
      label: `${long ? 'Long' : 'Short'} ${pos.size.toLocaleString(undefined, {
        maximumFractionDigits: 4,
      })}`,
      ...(pnl !== null ? { quantity: `${formatSigned(pnl)} ${pos.quoteUnit}` } : {}),
      style: 'solid',
      ...(editable ? { drag: 'copy' as const } : {}),
    });
  }
  for (const kind of ['take_profit', 'stop_loss'] as const) {
    const price =
      pending?.kind === kind ? pending.price : kind === 'stop_loss' ? pos.stopLoss : pos.takeProfit;
    if (price === null) continue;
    lines.push({
      id: kind,
      price,
      color: kind === 'take_profit' ? BUY : SELL,
      label: pending?.kind === kind ? `${LABEL[kind]} saving…` : LABEL[kind],
      quantity: `${formatSigned(pnlAt(pos, price))} ${pos.quoteUnit}`,
      style: 'dashed',
      ...(editable ? { drag: 'move' as const, closable: true } : {}),
    });
  }
  return lines;
}

export function usePositionPriceLines(
  chart: ChartApi | null,
  position: ChartPosition | null,
  onTriggerChange?: (kind: TriggerKind, price: number | null) => Promise<boolean>,
  orders: readonly ChartOrder[] = [],
  orderActions?: ChartOrderActions
) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [orderPending, setOrderPending] = useState<Record<string, OrderPending>>({});

  // An order's action is done once the feed drops it (cancelled, or replaced
  // by the moved order); give up after the same timeout as a leg save.
  useEffect(() => {
    const ids = Object.keys(orderPending);
    if (ids.length === 0) return;
    const live = new Set(orders.map(o => o.id));
    if (ids.some(id => !live.has(id))) {
      setOrderPending(prev => {
        const next = { ...prev };
        for (const id of Object.keys(next)) if (!live.has(id)) delete next[id];
        return next;
      });
      return;
    }
    const timer = setTimeout(() => setOrderPending({}), PENDING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [orderPending, orders]);

  useEffect(() => {
    if (!pending || !position) return;
    const current = pending.kind === 'stop_loss' ? position.stopLoss : position.takeProfit;
    const settled =
      pending.price === null
        ? current === null
        : current !== null && Math.abs(current - pending.price) < position.tick / 2;
    if (settled) {
      setPending(null);
      return;
    }
    const timer = setTimeout(() => setPending(null), PENDING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pending, position]);

  const editable = !!onTriggerChange && !pending;
  const linesKey = JSON.stringify([
    ...buildOrderLines(
      orders,
      { buy: BUY, sell: SELL },
      { editable: !!orderActions, pending: orderPending }
    ),
    ...(position ? buildLines(position, pending, editable) : []),
  ]);

  useEffect(() => {
    chart?.setPriceLines(JSON.parse(linesKey) as PriceLine[]);
  }, [chart, linesKey]);

  // Event handlers read the latest props through refs.
  const positionRef = useRef(position);
  positionRef.current = position;
  const saveRef = useRef(onTriggerChange);
  saveRef.current = onTriggerChange;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const orderActionsRef = useRef(orderActions);
  orderActionsRef.current = orderActions;

  useEffect(() => {
    if (!chart) return;
    const commit = async (kind: TriggerKind, price: number | null) => {
      const save = saveRef.current;
      if (!save) return;
      setPending({ kind, price });
      let saved = false;
      try {
        saved = await save(kind, price);
      } finally {
        if (!saved) setPending(null);
      }
    };

    const runOrder = async (orderId: string, step: OrderPending, run: () => Promise<boolean>) => {
      setOrderPending(prev => ({ ...prev, [orderId]: step }));
      let done = false;
      try {
        done = await run();
      } finally {
        if (!done) {
          setOrderPending(prev => {
            const next = { ...prev };
            delete next[orderId];
            return next;
          });
        }
      }
    };

    const offDrag = chart.subscribePriceLineDrag(event => {
      const orderId = orderIdOfLine(event.id);
      if (orderId !== null) {
        const actions = orderActionsRef.current;
        const order = ordersRef.current.find(o => o.id === orderId);
        if (!actions || !order) return;
        const problem = orderMoveProblem(order.side, event.price, actions.markPrice());
        if (event.phase === 'start' || event.phase === 'move') {
          return `${sideLabel(order.side)} ${problem ? '✕' : formatSize(order.size)}`;
        }
        if (event.phase !== 'end' || event.price === event.fromPrice) return;
        if (problem) {
          toast.error(problem);
          return;
        }
        void runOrder(orderId, { action: 'move', price: event.price }, () =>
          actions.move(orderId, event.price)
        );
        return;
      }
      const pos = positionRef.current;
      if (!pos) return;
      const kind = event.mode === 'copy' ? kindAt(pos, event.price) : (event.id as TriggerKind);
      if (kind !== 'stop_loss' && kind !== 'take_profit') return;
      if (event.phase === 'start' || event.phase === 'move') {
        return problemWith(pos, kind, event.price)
          ? `${LABEL[kind]} ✕`
          : `${LABEL[kind]} ${formatSigned(pnlAt(pos, event.price))} ${pos.quoteUnit}`;
      }
      if (event.phase !== 'end') return;
      const before = kind === 'stop_loss' ? pos.stopLoss : pos.takeProfit;
      if (before !== null && Math.abs(before - event.price) < pos.tick / 2) return;
      const problem = problemWith(pos, kind, event.price);
      if (problem) {
        toast.error(problem);
        return;
      }
      void commit(kind, Number(event.price.toFixed(decimalsOf(pos.tick))));
    });
    const offAction = chart.subscribePriceLineAction(event => {
      if (event.action !== 'close') return;
      const orderId = orderIdOfLine(event.id);
      if (orderId !== null) {
        const actions = orderActionsRef.current;
        if (actions) void runOrder(orderId, { action: 'cancel' }, () => actions.cancel(orderId));
        return;
      }
      if (event.id === 'stop_loss' || event.id === 'take_profit') void commit(event.id, null);
    });
    return () => {
      offDrag();
      offAction();
    };
  }, [chart]);
}
