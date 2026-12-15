import { useAtomValue } from 'jotai';
import {
  intakeBlockedReason,
  isIntakeBlocked,
  marketTradingStatesAtom,
  UNKNOWN_TRADING_STATE,
  type MarketTradingState,
} from './trading-state';

export interface MarketTradingStateView extends MarketTradingState {
  /** Orders and cancels would be refused on chain. */
  intakeBlocked: boolean;
  /** What to tell the trader while `intakeBlocked`. */
  blockedReason: string | null;
}

export function viewOf(state: MarketTradingState): MarketTradingStateView {
  return {
    ...state,
    intakeBlocked: isIntakeBlocked(state.status),
    blockedReason: intakeBlockedReason(state.status),
  };
}

/** A market's on-chain trading state; `unknown` (usable) until the first read lands. */
export function useMarketTradingState(marketId: string | null | undefined): MarketTradingStateView {
  const states = useAtomValue(marketTradingStatesAtom);
  return viewOf((marketId != null && states[marketId]) || UNKNOWN_TRADING_STATE);
}

/** Every market's state, for lists (market selector, ⌘K basket). */
export function useMarketTradingStates(): Record<string, MarketTradingState> {
  return useAtomValue(marketTradingStatesAtom);
}
