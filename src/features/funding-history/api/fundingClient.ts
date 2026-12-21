/**
 * Funding-rate history from the gateway (`GET /v2/funding/:market`).
 *
 * The gateway samples each market's rate once a minute and answers with
 * bucket averages sized to the window. Rates are percentages.
 */
import axios from 'axios';

import { API_ROUTES_V2, config } from '@/shared/config/constants';

export type FundingWindow = '24h' | '7d' | '30d';

export interface FundingPoint {
  /** Start of the bucket. */
  ts_ms: number;
  hourly_pct: number;
  daily_pct: number;
}

export interface FundingHistory {
  market: string;
  market_name: string | null;
  window: FundingWindow;
  bucket_secs: number;
  current: { hourly_pct: number | null; daily_pct: number | null };
  /** Mean of the buckets in the window; null when there are none. */
  avg_daily_pct: number | null;
  /** Oldest first. */
  history: FundingPoint[];
}

export async function fetchFundingHistory(
  marketId: string,
  window: FundingWindow,
  signal?: AbortSignal
): Promise<FundingHistory> {
  const path = API_ROUTES_V2.funding.replace('{marketId}', encodeURIComponent(marketId));
  const { data } = await axios.get<FundingHistory>(`${config.devnet.gatewayUrl}${path}`, {
    params: { window },
    signal,
  });
  return data;
}
