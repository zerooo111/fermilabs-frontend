import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { API_ROUTES, API_ROUTES_V2, config } from '@/shared/config/constants';

interface Volume24hResponse {
  total_volume_quote_lots: string;
}

/**
 * v2 `/v2/stats/volume/24h` response carries both a base-lots and a
 * quote-lots aggregate per market. Downstream UI renders dollars, so we
 * prefer `volume_quote_lots` and surface it under the legacy
 * `total_volume_quote_lots` key that `quoteLotsToUi` already expects.
 */
export interface V2VolumeResponse {
  total_volume_native_base: string;
  total_volume_quote_lots?: string;
  per_market: Array<{
    market: string;
    volume_native_base: string;
    volume_quote_lots?: string;
  }>;
  window_ms: number;
}

/** One cache entry for `/v2/stats/volume/24h`, shared by every reader. */
export const VOLUME_24H_QUERY_KEY = ['v2', 'volume24h'] as const;

export async function fetchV2Volume24h(signal?: AbortSignal): Promise<V2VolumeResponse> {
  const { data } = await axios.get<V2VolumeResponse>(
    `${config.devnet.gatewayUrl}${API_ROUTES_V2.stats_volume_24h}`,
    { signal }
  );
  return data;
}

// A 24h total moves slowly; every 3 s was a request per open tab for nothing.
const REFETCH_MS = 15_000;

function pickVolume(data: V2VolumeResponse, market?: string): Volume24hResponse {
  const row = market ? data.per_market.find(m => m.market === market) : undefined;
  const total = market
    ? (row?.volume_quote_lots ?? row?.volume_native_base ?? '0')
    : (data.total_volume_quote_lots ?? data.total_volume_native_base);
  return { total_volume_quote_lots: total };
}

export function useVolume24h(market?: string) {
  const v2 = config.devnet.useV2ReadLayer;
  // v2: the response covers every market, so all readers (chart header, market
  // selector) share one query and pick their own slice out of it.
  const shared = useQuery({
    queryKey: VOLUME_24H_QUERY_KEY,
    queryFn: ({ signal }) => fetchV2Volume24h(signal),
    select: data => pickVolume(data, market),
    refetchInterval: REFETCH_MS,
    enabled: v2,
  });
  const legacy = useQuery({
    queryKey: ['volume24h', market],
    queryFn: async () => {
      const params = market ? { market } : undefined;
      const { data } = await axios.get<Volume24hResponse>(
        `${config.devnet.gatewayUrl}${API_ROUTES.volume_24h}`,
        { params }
      );
      return data;
    },
    refetchInterval: REFETCH_MS,
    enabled: !v2,
  });
  return v2 ? shared : legacy;
}
