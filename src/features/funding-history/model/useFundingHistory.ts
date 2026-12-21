import { useQuery } from '@tanstack/react-query';

import { fetchFundingHistory, type FundingWindow } from '../api/fundingClient';

/** The gateway adds a sample a minute and caches answers for 30 s. */
const REFETCH_MS = 60_000;

/**
 * Funding history for one market and window. Disabled until `enabled`, so the
 * request is only made once the panel is open and never on page load.
 */
export function useFundingHistory(marketId: string, window: FundingWindow, enabled: boolean) {
  return useQuery({
    queryKey: ['v2', 'funding', marketId, window],
    queryFn: ({ signal }) => fetchFundingHistory(marketId, window, signal),
    enabled,
    staleTime: 30_000,
    refetchInterval: enabled ? REFETCH_MS : false,
    // A gateway that predates the endpoint answers 404; asking again won't help.
    retry: false,
  });
}
