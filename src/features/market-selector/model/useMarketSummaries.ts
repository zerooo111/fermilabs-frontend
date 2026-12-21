/**
 * Per-market stats for the market selector.
 *
 * The trade page's SSE stream only carries the selected market, so the
 * selector asks the gateway for all of them. It loads once with the page, so
 * the table is filled and in its final order the first time it opens, and
 * polls only while it is open:
 * - /v2/markets: mark, oracle, open interest and funding for every market
 * - /v2/stats/volume/24h: per-market quote volume
 * - /v2/candles (1h, last 24h) per market: 24h change and the sparkline
 */
import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useAtomValue } from 'jotai';
import { fetchV2Markets } from '@/shared/api/v2-api';
import { mapV2MetaToMetrics } from '@/shared/api/v2-adapter';
import { fetchV2Volume24h, VOLUME_24H_QUERY_KEY } from '@/shared/hooks/useVolume24h';
import { quoteLotsToUi } from '@/shared/lib/mango-sdk-conversions';
import { fetchPerpsCandles, processPerpsCandleData } from '@/features/chart/lib/perps-chart';
import { marketRiskForTier, marketRiskLimits } from '@/features/order-placement/lib/useOrderForm';
import { serverConfigAtom, useMarginTier } from '@/entities/server';
import { marketListing, marketNameToSlug, type Market } from '@/entities/market';

export interface MarketSummary {
  id: string;
  /** Display name, e.g. "SOL-PERP". */
  symbol: string;
  base: string;
  /** Company name for RWA markets ("NVIDIA"); null for crypto. */
  displayName: string | null;
  /** Extra line for an ambiguous name ("KRX 000660, in USD"). */
  displaySubtitle: string | null;
  maxLeverage: number;
  markPrice: number | null;
  oraclePrice: number | null;
  /** 24h funding, in percent (same as the chart header). */
  funding24h: number | null;
  openInterestUsd: number | null;
  volume24hUsd: number | null;
  /** Signed 24h price change, absolute and percent. */
  change24h: number | null;
  change24hPct: number | null;
  /** Hourly closes over the last 24h, oldest first. */
  sparkline: number[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

// The table is prefetched so it is filled the first time it opens, but its
// eleven requests must not compete with the order book and chart for the
// page's first seconds. Hold them back this long, or until it is opened.
const PREFETCH_DELAY_MS = 2_500;

/** `polling`: keep the numbers live (the selector is open). */
export function useMarketSummaries(markets: Market[], polling: boolean) {
  const serverConfig = useAtomValue(serverConfigAtom);
  const marginTier = useMarginTier();

  const [prefetch, setPrefetch] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setPrefetch(true), PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const enabled = prefetch || polling;

  const metaQuery = useQuery({
    queryKey: ['market-selector', 'meta'],
    queryFn: ({ signal }) => fetchV2Markets({ signal }),
    enabled,
    refetchInterval: polling ? 5_000 : false,
    refetchOnWindowFocus: polling,
  });

  // Same cache entry as the chart header's 24h volume: one request serves both.
  const volumeQuery = useQuery({
    queryKey: VOLUME_24H_QUERY_KEY,
    queryFn: ({ signal }) => fetchV2Volume24h(signal),
    enabled,
    refetchInterval: polling ? 15_000 : false,
    refetchOnWindowFocus: polling,
  });

  // Opening refreshes straight away instead of waiting out the first interval.
  const refetchMeta = metaQuery.refetch;
  const refetchVolume = volumeQuery.refetch;
  useEffect(() => {
    if (!polling) return;
    void refetchMeta({ cancelRefetch: false });
    void refetchVolume({ cancelRefetch: false });
  }, [polling, refetchMeta, refetchVolume]);

  const candleQueries = useQueries({
    queries: markets.map(market => ({
      queryKey: ['market-selector', 'candles-24h', market.uuid],
      queryFn: async () => {
        const now = Date.now();
        const raw = await fetchPerpsCandles({
          marketId: market.uuid,
          tf: '1h',
          from: new Date(now - DAY_MS).toISOString(),
          to: new Date(now).toISOString(),
        });
        return processPerpsCandleData(raw, market)
          .map(c => c.close)
          .filter((c): c is number => c !== undefined && Number.isFinite(c));
      },
      enabled,
      staleTime: 60_000,
      refetchInterval: polling ? 60_000 : (false as const),
      refetchOnWindowFocus: polling,
    })),
  });

  const closesByMarket = candleQueries.map(q => q.data);
  // useQueries returns a fresh array each render; memo on when the data changed
  const candlesVersion = candleQueries.map(q => q.dataUpdatedAt).join(',');

  const summaries = useMemo<MarketSummary[]>(() => {
    const metaById = new Map(
      (metaQuery.data?.markets ?? []).map(m => [
        m.market,
        mapV2MetaToMetrics({ market: m.market, meta: m.meta as Record<string, string> }),
      ])
    );
    const volumeById = new Map(
      (volumeQuery.data?.per_market ?? []).map(v => [v.market, v.volume_quote_lots])
    );

    return markets.map((market, i) => {
      const metrics = metaById.get(market.uuid);
      const markPrice = metrics?.mark_price_ui || null;
      const closes = closesByMarket[i] ?? [];
      const last = markPrice ?? closes[closes.length - 1] ?? null;
      const first = closes[0];
      const change24h = last !== null && first ? last - first : null;
      const volumeLots = volumeById.get(market.uuid);
      const hasFunding = metaQuery.data?.markets.some(
        m => m.market === market.uuid && 'funding_rate_daily' in m.meta
      );
      const risk = marketRiskForTier(
        serverConfig?.markets.find(m => m.market_index === parseInt(market.uuid, 10)),
        serverConfig?.margin_policy,
        marginTier
      );
      const listing = marketListing(market.name);

      return {
        id: market.uuid,
        symbol: marketNameToSlug(market.name),
        base: marketNameToSlug(market.name).split(/[-/]/)[0],
        displayName: listing?.displayName ?? null,
        displaySubtitle: listing?.subtitle ?? null,
        maxLeverage: marketRiskLimits(risk).maxLeverage,
        markPrice,
        oraclePrice: metrics?.oracle_price_ui || null,
        funding24h: metrics && hasFunding ? metrics.funding_rate_daily_pct : null,
        openInterestUsd:
          metrics && markPrice !== null ? metrics.open_interest_base_ui * markPrice : null,
        volume24hUsd:
          volumeLots !== undefined
            ? quoteLotsToUi(volumeLots, {
                quoteDecimals: market.quote_decimals,
                quoteLotSize: market.quote_lot_size,
              })
            : volumeQuery.data
              ? 0
              : null,
        change24h,
        change24hPct: change24h !== null && first ? (change24h / first) * 100 : null,
        sparkline: last !== null && closes.length > 0 ? [...closes.slice(0, -1), last] : closes,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markets, metaQuery.data, volumeQuery.data, serverConfig, marginTier, candlesVersion]);

  return {
    summaries,
    // First load of what the default order depends on. False again on error:
    // the rows then show with dashes.
    isLoading: metaQuery.isLoading || volumeQuery.isLoading,
  };
}
