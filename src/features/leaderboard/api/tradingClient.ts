/**
 * The trading boards of `GET /v2/leaderboard/trading`: wallets ranked by
 * volume, trades or PnL over a window. The gateway says which metrics it can
 * serve (`capabilities`); a gateway from before these boards answers 404 and
 * the page then shows points only.
 */
import axios from 'axios';
import { config } from '@/shared/config/constants';

export const TRADING_PATH = '/v2/leaderboard/trading';

export type TradingMetric = 'volume' | 'trades' | 'pnl';

export interface TradingRow {
  rank: number;
  /** The owner wallet; the trading account itself when its owner isn't known. */
  wallet: string;
  volume_usd: number;
  trades: number;
  /** Only when the gateway serves PnL. */
  pnl_usd?: number | null;
  /** `wallet` is a trading account whose owner isn't known yet. */
  account_only?: boolean;
}

export interface TradingBoard {
  metric: TradingMetric;
  window: {
    kind: 'season' | 'epoch' | '24h';
    epoch: number | null;
    starts_at_ms: number;
    ends_at_ms: number;
  };
  /** Which sides of a trade count: only the taker's today. */
  sides: 'taker' | 'both';
  capabilities: Record<TradingMetric, boolean>;
  total: number;
  rows: TradingRow[];
  me:
    | (Omit<TradingRow, 'rank'> & {
        rank: number | null;
        position: number | null;
        /** The row above; `gap` is in the board's metric. */
        next: { rank: number; wallet: string; gap: number } | null;
        top10: { gap: number } | null;
        neighbours: TradingRow[];
      })
    | null;
  /** Everything on the board added up. */
  summary: { volume_usd: number; trades: number; wallets: number };
  /** Accounts left off the board, and why. */
  excluded: { account: string; reason: string }[];
}

export interface TradingParams {
  metric: TradingMetric;
  /** A week's epoch number; else `window`. */
  epoch?: number;
  window?: 'season' | '24h';
  wallet?: string;
  limit: number;
  offset: number;
}

export async function fetchTradingBoard(
  params: TradingParams,
  signal?: AbortSignal
): Promise<TradingBoard> {
  const res = await axios.get<TradingBoard>(`${config.devnet.gatewayUrl}${TRADING_PATH}`, {
    params,
    signal,
  });
  return res.data;
}
