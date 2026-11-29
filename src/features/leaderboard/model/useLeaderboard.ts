/**
 * The leaderboard page's reads and its URL state (`?period=&source=&page=&find=`),
 * so a link opens the same view. The first page of the board is always read:
 * it carries the podium, rank 10, the summary and the connected wallet's
 * place. Another page is a second read; page 1 is the same one.
 */
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { usePointsEpochs, useNow, type PointsCategory } from '@/features/points';
import { fetchBoard, type Board } from '../api/leaderboardClient';
import { fetchTradingBoard } from '../api/tradingClient';
import { availableMetrics, pickMetric, tradingToBoard, type MetricId } from './metric';
import { PAGE_SIZE, SOURCES, neighbourWindow } from './board';
import {
  buildPeriods,
  buildTradingPeriods,
  pickPeriod,
  type Period,
  type PeriodId,
} from './periods';

const STALE_MS = 60_000;

function retry(failures: number, err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status && status >= 400 && status < 500) return false;
  }
  return failures < 1;
}

/** One read of any board: which metric, which window, which rows. */
interface BoardQuery {
  metric: MetricId;
  period: Pick<Period, 'id' | 'epoch'>;
  /** Points only. */
  category?: PointsCategory;
  wallet?: string;
  limit: number;
  offset: number;
}

async function readBoard(q: BoardQuery, signal?: AbortSignal): Promise<Board> {
  const { metric, period, category, wallet, limit, offset } = q;
  if (metric === 'points') {
    return fetchBoard({ epoch: period.epoch, category, wallet, limit, offset }, signal);
  }
  const window = period.epoch === undefined ? (period.id === '24h' ? '24h' : 'season') : undefined;
  return tradingToBoard(
    await fetchTradingBoard({ metric, epoch: period.epoch, window, wallet, limit, offset }, signal)
  );
}

function useBoard(params: BoardQuery, enabled = true) {
  return useQuery({
    queryKey: ['points', 'board', params],
    queryFn: ({ signal }) => readBoard(params, signal),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
    enabled,
    retry,
  });
}

/**
 * Which trading metrics the gateway serves. One small read, kept for the
 * session; a 404 from an older gateway means none.
 */
function useTradingCapabilities() {
  return useQuery({
    queryKey: ['points', 'trading-capabilities'],
    queryFn: async ({ signal }) =>
      (await fetchTradingBoard({ metric: 'volume', window: '24h', limit: 1, offset: 0 }, signal))
        .capabilities,
    staleTime: 10 * 60_000,
    retry,
  });
}

export interface BoardView {
  metric: MetricId;
  period: PeriodId;
  source: PointsCategory | null;
  page: number;
  /** A searched wallet to highlight. */
  find: string | null;
}

/** The view in the URL, and a setter that keeps what it isn't given. */
export function useBoardView() {
  const [params, setParams] = useSearchParams();
  const epochs = usePointsEpochs();
  // The tabs only change when a week starts or ends; a minute is fine.
  const now = useNow(60_000);
  const capabilities = useTradingCapabilities();
  const metrics = useMemo(() => availableMetrics(capabilities.data), [capabilities.data]);
  // Until the gateway has answered, a linked trading metric waits rather than falling back.
  const wanted = params.get('metric');
  const metricsReady = !wanted || wanted === 'points' || !capabilities.isPending;
  const metric = pickMetric(metrics, wanted);
  const periods = useMemo(
    () =>
      metric === 'points'
        ? buildPeriods(epochs.data ?? [], now)
        : buildTradingPeriods(epochs.data ?? [], now),
    [metric, epochs.data, now]
  );
  const period = pickPeriod(periods, params.get('period'));
  const rawSource = params.get('source');
  // Sources split points; the trading boards have none.
  const source = metric === 'points' ? (SOURCES.find(s => s === rawSource) ?? null) : null;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const find = params.get('find');

  const go = useCallback(
    (next: Partial<BoardView>) => {
      setParams(
        prev => {
          const p = new URLSearchParams(prev);
          const set = (k: string, v: string | null | undefined) => (v ? p.set(k, v) : p.delete(k));
          if ('metric' in next) {
            set('metric', next.metric === 'points' ? null : next.metric);
            // Each metric has its own tabs and default, and only points has sources.
            p.delete('period');
            p.delete('source');
          } else {
            if ('period' in next)
              set('period', next.period === periods.defaultId ? null : next.period);
            if ('source' in next) set('source', next.source);
          }
          if ('find' in next) set('find', next.find);
          // A new metric, period or source starts from the first page.
          const pageNext =
            next.page ?? ('metric' in next || 'period' in next || 'source' in next ? 1 : undefined);
          if (pageNext !== undefined) set('page', pageNext > 1 ? String(pageNext) : null);
          return p;
        },
        { replace: true }
      );
    },
    [setParams, periods.defaultId]
  );

  return {
    metric,
    metrics,
    periods,
    period,
    source,
    page,
    find,
    go,
    ready: !epochs.isPending && metricsReady,
  };
}

/** Every read behind one view of the board, for the wallet `me`. */
export function useLeaderboard(
  view: { metric: MetricId; period: Period; source: PointsCategory | null; page: number },
  me: string | undefined,
  enabled: boolean
) {
  const scope = {
    metric: view.metric,
    period: { id: view.period.id, epoch: view.period.epoch },
    category: view.source ?? undefined,
  };
  const first = useBoard({ ...scope, wallet: me, limit: PAGE_SIZE, offset: 0 }, enabled);
  const paged = useBoard(
    { ...scope, wallet: me, limit: PAGE_SIZE, offset: (view.page - 1) * PAGE_SIZE },
    enabled
  );
  // A gateway from before the page doesn't send the rows around `me`.
  const mine = first.data?.me;
  const needAround = !!mine?.position && mine.neighbours === undefined;
  const around = useBoard(
    { ...scope, ...neighbourWindow(mine?.position ?? 1) },
    enabled && needAround
  );
  // Kept rows from another board would pin the wrong wallets.
  const aroundRows = needAround && !around.isPlaceholderData ? around.data?.rows : undefined;
  return { first, paged, around: aroundRows };
}

/** Where a searched wallet sits on the board. */
export function useFindWallet(
  scope: { metric: MetricId; period: Period; source: PointsCategory | null },
  wallet: string | null,
  enabled: boolean
) {
  const q = useBoard(
    {
      metric: scope.metric,
      period: { id: scope.period.id, epoch: scope.period.epoch },
      category: scope.source ?? undefined,
      wallet: wallet ?? undefined,
      limit: 1,
      offset: 0,
    },
    enabled && !!wallet
  );
  const me = q.data?.me?.wallet === wallet && !q.isPlaceholderData ? q.data.me : undefined;
  return { me, isFetching: q.isFetching, isError: q.isError };
}
