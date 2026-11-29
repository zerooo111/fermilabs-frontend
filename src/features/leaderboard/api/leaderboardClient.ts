/**
 * The leaderboard read of `GET /v2/points/leaderboard`. The first four row
 * fields are the original contract; everything marked optional was added
 * with the leaderboard page (gateway docs/points.md, "Leaderboard extras")
 * and is missing on a gateway from before that. The page hides what it
 * can't show, so read the optional fields as "maybe not there".
 */
import axios from 'axios';
import { API_ROUTES_V2, config } from '@/shared/config/constants';
import type { PointsCategory } from '@/features/points';

export interface BoardRow {
  rank: number;
  wallet: string;
  points: number;
  details: Record<string, unknown> | null;
  /** Rank on the baseline board; null when it wasn't ranked there. */
  prev_rank?: number | null;
  /** `prev_rank - rank`: positive means it climbed. */
  change?: number | null;
  /** No points before this week. Always false without a baseline. */
  new?: boolean;
  /** Points in the board's week; equals `points` on a week board. */
  week_points?: number | null;
  /** The category behind most of `points`. */
  top_source?: PointsCategory | null;
  /** Trading boards only: the wallet's taker volume and trade count in the window. */
  volume_usd?: number;
  trades?: number;
  /** Trading boards only: `wallet` is a trading account whose owner isn't known. */
  account_only?: boolean;
}

export interface BoardMe {
  wallet: string;
  /** Null when the wallet isn't on this board. */
  rank: number | null;
  position: number | null;
  points: number;
  prev_rank?: number | null;
  change?: number | null;
  new?: boolean;
  week_points?: number | null;
  top_source?: PointsCategory | null;
  /** The row directly above. `gap` is its points minus mine (0 on a tie). */
  next?: { rank: number; wallet: string; points: number; gap: number } | null;
  /** Rank 10's points and the gap to them; null inside the top 10. */
  top10?: { points: number; gap: number } | null;
  /** The rows at rank - 1, rank and rank + 1 that exist. */
  neighbours?: BoardRow[];
}

export interface BoardWeek {
  epoch: number;
  name: string | null;
  status: string;
  starts_at_ms: number;
  ends_at_ms: number;
}

/** What rank changes compare against. */
export type Baseline = 'week_start' | 'previous_week';

export interface BoardSummary {
  week_points: number | null;
  /** The week's points by category, largest first. */
  mix: { category: PointsCategory; points: number }[];
  climber: {
    wallet: string;
    rank: number;
    prev_rank: number;
    change: number;
    points: number;
    week_points: number | null;
    top_source: PointsCategory | null;
  } | null;
  new_count: number;
  /** The three best-ranked new wallets. */
  new: { wallet: string; rank: number; points: number }[];
}

export interface Board {
  epoch: number | null;
  category: PointsCategory | null;
  campaign: string | null;
  total: number;
  rows: BoardRow[];
  me: BoardMe | null;
  week?: BoardWeek | null;
  baseline?: Baseline | null;
  baseline_epoch?: number | null;
  summary?: BoardSummary;
  /** Set on a trading board (volume, trades, PnL); see `tradingToBoard`. */
  trading?: {
    sides: 'taker' | 'both';
    summary: { volume_usd: number; trades: number; wallets: number };
    excluded: { account: string; reason: string }[];
    window: {
      kind: 'season' | 'epoch' | '24h';
      epoch: number | null;
      starts_at_ms: number;
      ends_at_ms: number;
    };
  };
}

export interface BoardParams {
  limit: number;
  offset: number;
  epoch?: number;
  category?: PointsCategory;
  wallet?: string;
}

export async function fetchBoard(params: BoardParams, signal?: AbortSignal): Promise<Board> {
  const res = await axios.get<Board>(
    `${config.devnet.gatewayUrl}${API_ROUTES_V2.points_leaderboard}`,
    { params, signal }
  );
  return res.data;
}
