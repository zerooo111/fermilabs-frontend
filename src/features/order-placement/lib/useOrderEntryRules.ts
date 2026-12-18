/**
 * The selected market's order-entry rules for the trade ticket: the RWA
 * price band, free perp slots (with the expand action), and reduce-only.
 */
import { useState } from 'react';
import { useAtomValue } from 'jotai';
import { useWallet } from '@solana/wallet-adapter-react';

import { useMarketTradingState, useSelectedMarket } from '@/entities/market';
import { marketMetricsAtom } from '@/shared/api/sse-atoms';
import { usePositions } from '@/shared/hooks/usePositions';
import { toast } from '@/shared/ui/toast';
import type { OrderSide } from './PerpLimitOrderIntent';
import {
  perpSlotMessage,
  perpSlotStatus,
  priceBandWarning,
  reduceOnlyViolation,
  type PerpSlotStatus,
} from './rwaOrderRules';
import { useExpandPerpSlots, usePerpAccountSlots } from './usePerpAccountSlots';

const OK: PerpSlotStatus = { kind: 'ok' };

export function useOrderEntryRules(input: {
  side: OrderSide;
  sizeValue: number;
  priceValue: number;
  isMarketOrder: boolean;
  orderReduceOnly: boolean;
}) {
  const { side, sizeValue, priceValue, isMarketOrder, orderReduceOnly } = input;
  const { publicKey } = useWallet();
  const { selectedMarket } = useSelectedMarket();
  const marketIndex = selectedMarket ? parseInt(selectedMarket.uuid, 10) : null;
  const metrics = useAtomValue(marketMetricsAtom);

  // Live oracle for the selected market, else the last market snapshot.
  const quoteDecimals = selectedMarket?.quoteDecimals ?? selectedMarket?.quote_decimals ?? 6;
  const snapshotOracle = selectedMarket?.perp_state?.index_price
    ? selectedMarket.perp_state.index_price / 10 ** quoteDecimals
    : null;
  const oraclePrice =
    metrics && metrics.market === selectedMarket?.uuid && metrics.oracle_price_ui > 0
      ? metrics.oracle_price_ui
      : snapshotOracle;

  const bandWarning = isMarketOrder
    ? null
    : priceBandWarning({ marketIndex, side, price: priceValue, oraclePrice });

  const slots = usePerpAccountSlots();
  const slotStatus =
    publicKey && slots.data && marketIndex !== null
      ? perpSlotStatus({
          perpSlotMarketIndices: slots.data.perpSlotMarketIndices,
          tokenSlotCount: slots.data.tokenSlotCount,
          serum3SlotCount: slots.data.serum3SlotCount,
          marketIndex,
        })
      : OK;
  const marketName = selectedMarket?.name?.split(' ')[0];
  const slotProblem = perpSlotMessage(slotStatus, marketName);
  const canExpand = slotStatus.kind === 'expand' && !!slots.data?.expandEnabled;

  const expandSlots = useExpandPerpSlots();
  const [expanding, setExpanding] = useState(false);
  const expand = async () => {
    setExpanding(true);
    try {
      await expandSlots(1);
      toast.success('Account expanded. You can trade this market now.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not expand the account');
    } finally {
      setExpanding(false);
    }
  };

  // The market's on-chain `reduce_only` flag, from the trading-state poller the
  // perps page already runs (every 10 s, a plain byte read). Reading it here
  // through the mango-v4 client pulled that whole SDK in on every page load.
  const marketReduceOnly = useMarketTradingState(selectedMarket?.uuid).reduceOnly;
  const { data: positions } = usePositions({
    marketId: selectedMarket?.uuid,
    enabled: marketReduceOnly,
  });
  const position = positions?.find(p => p.market_id === selectedMarket?.uuid);
  const baseDecimals = selectedMarket?.baseDecimals ?? selectedMarket?.base_decimals ?? 0;
  const positionBase = position ? Number(position.base_position) / 10 ** baseDecimals : 0;
  const reduceOnlyProblem = reduceOnlyViolation({
    marketReduceOnly,
    side,
    size: sizeValue,
    positionBase: Number.isFinite(positionBase) ? positionBase : 0,
    orderReduceOnly,
  });

  return {
    bandWarning,
    slotProblem,
    canExpand,
    expand,
    expanding,
    reduceOnlyProblem,
    /** True when the order must not be sent. */
    blocked: slotStatus.kind !== 'ok' || reduceOnlyProblem !== null,
  };
}
