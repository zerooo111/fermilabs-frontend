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
import { fetchBoard, type BoardParams } from '../api/leaderboardClient';
import { PAGE_SIZE, SOURCES, neighbourWindow } from './board';
import { buildPeriods, pickPeriod, type PeriodId } from './periods';

const STALE_MS = 60_000;

function retry(failures: number, err: unknown): boolean {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    if (status && status >= 400 && status < 500) return false;
  }
  return failures < 1;
}

function useBoard(params: BoardParams, enabled = true) {
  return useQuery({
    queryKey: ['points', 'board', params],
    queryFn: ({ signal }) => fetchBoard(params, signal),
    staleTime: STALE_MS,
    placeholderData: keepPreviousData,
    enabled,
    retry,
  });
}

export interface BoardView {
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
  const periods = useMemo(() => buildPeriods(epochs.data ?? [], now), [epochs.data, now]);
  const period = pickPeriod(periods, params.get('period'));
  const rawSource = params.get('source');
  const source = SOURCES.find(s => s === rawSource) ?? null;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const find = params.get('find');

  const go = useCallback(
    (next: Partial<BoardView>) => {
      setParams(
        prev => {
          const p = new URLSearchParams(prev);
          const set = (k: string, v: string | null | undefined) => (v ? p.set(k, v) : p.delete(k));
          if ('period' in next)
            set('period', next.period === periods.defaultId ? null : next.period);
          if ('source' in next) set('source', next.source);
          if ('find' in next) set('find', next.find);
          // A new period or source starts from the first page.
          const pageNext = next.page ?? ('period' in next || 'source' in next ? 1 : undefined);
          if (pageNext !== undefined) set('page', pageNext > 1 ? String(pageNext) : null);
          return p;
        },
        { replace: true }
      );
    },
    [setParams, periods.defaultId]
  );

  return { periods, period, source, page, find, go, epochsReady: !epochs.isPending };
}

/** Every read behind one view of the board, for the wallet `me`. */
export function useLeaderboard(
  view: { epoch: number | undefined; source: PointsCategory | null; page: number },
  me: string | undefined,
  enabled: boolean
) {
  const scope = { epoch: view.epoch, category: view.source ?? undefined };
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
  scope: { epoch: number | undefined; source: PointsCategory | null },
  wallet: string | null,
  enabled: boolean
) {
  const q = useBoard(
    {
      epoch: scope.epoch,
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
