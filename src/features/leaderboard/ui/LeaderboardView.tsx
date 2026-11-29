/**
 * The leaderboard: the hero and podium, the connected wallet's chase card,
 * then the board with its metric switch, period tabs, source pills, pages
 * and side rail. It ranks by points, and by volume, trades or PnL where the
 * gateway serves them. The view lives in the URL. Rank changes, the rail and
 * the season board's "this week" column come from newer gateway fields and
 * are left out when the gateway doesn't send them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { points } from '@/features/points';
import { cn } from '@/shared/lib/utils';
import type { Board } from '../api/leaderboardClient';
import { emptyBoardTitle, heroBlurb } from '../lib/copy';
import {
  PAGE_SIZE,
  TOP_N,
  chase,
  hasBaseline,
  neighbourRows,
  pageCount,
  pageOf,
  pinnedRows,
  rowDelta,
} from '../model/board';
import { METRICS, count, usdWhole, type MetricId } from '../model/metric';
import { overtake, readSeenRank, writeSeenRank } from '../model/overtake';
import { useBoardView, useFindWallet, useLeaderboard } from '../model/useLeaderboard';
import { BoardControls } from './BoardControls';
import { BoardTable } from './BoardTable';
import { ChaseBarMobile, ChaseCard } from './ChaseCard';
import { Hero, type HeroStat } from './Hero';
import { MetricSwitch } from './MetricSwitch';
import { showOvertakeToast } from './OvertakeToast';
import { Pagination } from './Pagination';
import { Podium } from './Podium';
import { ShareRankDialog } from './ShareRankDialog';
import { SideRail } from './SideRail';
import { TradingNote } from './TradingNote';
import './leaderboard.css';

const EARN = { label: 'Earn more points', href: '/dashboard/points' };
const TRADE = { label: 'Trade', href: '/perps' };
const TRADERS: [string, string] = ['trader', 'traders'];

/**
 * The hero's third fact. Points: what the board's week earned (`weekLabel`
 * names it). A trading board: everything on it added up, in trades on the
 * trades board and in volume otherwise.
 */
function heroStat(board: Board | undefined, metric: MetricId, weekLabel: string): HeroStat | null {
  if (!board) return null;
  if (metric === 'points') {
    const earned = board.summary?.week_points;
    return typeof earned === 'number'
      ? { label: weekLabel, value: `+${points(earned)}`, tone: 'gain' }
      : null;
  }
  const sum = board.trading?.summary;
  if (!sum) return null;
  return metric === 'trades'
    ? { label: 'Trades', value: count(sum.trades) }
    : { label: 'Volume', value: usdWhole(sum.volume_usd) };
}

export function LeaderboardView() {
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58();
  const {
    metric: metricId,
    metrics,
    periods,
    period,
    source,
    page,
    find,
    go,
    ready,
  } = useBoardView();
  const metric = METRICS[metricId];
  const trading = metricId !== 'points';
  const view = { metric: metricId, period, source };
  const { first, paged, around } = useLeaderboard({ ...view, page }, wallet, ready);
  const found = useFindWallet(view, find, ready);

  const board = first.data;
  // Kept data from the last period or source isn't this board's.
  const fresh = board && !first.isPlaceholderData ? board : undefined;
  // Rows kept from another metric would show its numbers in this one's unit,
  // so those wait for the new board instead of staying up while it loads.
  const [loadedMetric, setLoadedMetric] = useState<MetricId | null>(null);
  if (fresh && loadedMetric !== metricId) setLoadedMetric(metricId);
  const sameMetric = loadedMetric === metricId;
  const me = wallet ? fresh?.me : null;
  const baseline = hasBaseline(fresh);
  const aroundMe = useMemo(() => neighbourRows(me, around), [me, around]);
  const tenth = fresh?.rows.find(r => r.rank === TOP_N);
  const chasing = useMemo(() => chase(me, { neighbours: around, tenth }), [me, around, tenth]);
  const myDelta = me && me.rank !== null ? rowDelta(me, baseline) : null;

  const rows =
    paged.data && sameMetric && (!paged.isPlaceholderData || paged.data.rows.length)
      ? paged.data.rows
      : undefined;
  const pinned = useMemo(
    () => (wallet && rows && !paged.isPlaceholderData ? pinnedRows(rows, aroundMe, wallet) : null),
    [wallet, rows, aroundMe, paged.isPlaceholderData]
  );
  const total = sameMetric ? (board?.total ?? 0) : 0;
  const pages = pageCount(total);

  // Scroll to a wallet's row once the page that holds it is drawn.
  const rowEls = useRef(new Map<string, HTMLElement>());
  const rowRef = useCallback((w: string, el: HTMLElement | null) => {
    if (el) rowEls.current.set(w, el);
    else rowEls.current.delete(w);
  }, []);
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  useEffect(() => {
    if (!scrollTo || paged.isPlaceholderData || !rows?.some(r => r.wallet === scrollTo)) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rowEls.current
      .get(scrollTo)
      ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    setScrollTo(null);
  }, [scrollTo, rows, paged.isPlaceholderData]);

  const jumpToMe = () => {
    if (!wallet || !me?.position) return;
    go({ page: pageOf(me.position) });
    setScrollTo(wallet);
  };

  // A searched wallet: page to it once its place is known.
  const foundPosition = found.me?.position ?? null;
  const lastFound = useRef<string | null>(null);
  useEffect(() => {
    if (!find || !foundPosition) return;
    const key = `${find}:${metricId}:${period.id}:${source}`;
    if (lastFound.current === key) return;
    lastFound.current = key;
    go({ page: pageOf(foundPosition) });
    setScrollTo(find);
  }, [find, foundPosition, metricId, period.id, source, go]);
  const findStatus = !find
    ? 'idle'
    : found.me
      ? found.me.position
        ? 'found'
        : 'missing'
      : found.isError
        ? 'error'
        : 'searching';

  // The overtake moment, once per board, against the rank last shown here.
  const boardKey = `${metricId}:${period.id}:${source ?? 'all'}`;
  const myRank = me?.rank ?? null;
  const settled = !!wallet && !!fresh && fresh.me?.wallet === wallet;
  const below = aroundMe.find(r => myRank !== null && r.rank === myRank + 1)?.wallet;
  useEffect(() => {
    if (!wallet || !settled) return;
    const moved = overtake(readSeenRank(wallet, boardKey), myRank);
    if (moved) showOvertakeToast({ wallet, overtake: moved, passed: below });
    writeSeenRank(wallet, boardKey, myRank);
    // `below` only words the toast; it must not re-run the check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet, settled, boardKey, myRank]);

  const [sharing, setSharing] = useState(false);

  const running = periods.running;
  const kicker = [
    periods.season !== null ? `Season ${periods.season}` : null,
    running ? `Week ${running.epoch}` : null,
    running ? 'Live' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // The board's week: the one being viewed, or on the season board the newest with results.
  const week = fresh?.week && fresh.week.epoch >= 1 ? fresh.week : null;
  const weekIsRunning = !!week && week.epoch === running?.epoch;
  const weekLabel = week ? (weekIsRunning ? 'this week' : `week ${week.epoch}`) : null;
  const seasonBoard = period.epoch === undefined;
  const ranked = !!me && me.rank !== null;
  const failed = paged.isError || first.isError;

  return (
    // The phone's rank bar is fixed to the bottom; the padding keeps the last rows clear of it.
    <div className={cn('text-rock', ranked && 'max-md:pb-24')}>
      <Hero
        title={metric.title}
        kicker={kicker}
        live={!!running}
        closesAtMs={running?.ends_at_ms ?? null}
        total={fresh?.total}
        totalLabel={trading ? 'Traders' : 'Wallets'}
        stat={heroStat(
          trading || week ? fresh : undefined,
          metricId,
          week && !weekIsRunning ? `Week ${week.epoch}` : 'This week'
        )}
        blurb={heroBlurb(metricId, running)}
      >
        <Podium rows={fresh?.rows} boardEpoch={fresh ? fresh.epoch : null} metric={metric} />
      </Hero>

      <section className="mx-auto w-full max-w-[1280px] px-4 pt-8 md:px-8">
        <ChaseCard
          wallet={wallet}
          me={wallet ? (fresh ? (fresh.me ?? null) : undefined) : null}
          chase={chasing}
          delta={myDelta}
          boardLabel={period.label}
          action={trading ? TRADE : EARN}
          metric={metric}
          onShare={() => setSharing(true)}
        />
      </section>

      <section className="mx-auto flex w-full max-w-[1280px] flex-wrap items-start gap-10 px-4 pt-10 pb-18 md:px-8">
        {/* A column of full-width blocks: the table sizes its columns from its own width. */}
        <div className="flex min-w-0 flex-[999_1_620px] flex-col gap-5">
          <MetricSwitch
            metrics={metrics}
            metric={metricId}
            onMetric={id => go({ metric: id, find: null })}
          />
          <BoardControls
            periods={periods.periods}
            period={period.id}
            onPeriod={id => go({ period: id, find: null })}
            source={source}
            onSource={s => go({ source: s })}
            showSources={!trading}
            find={find}
            onFind={w => go({ find: w })}
            findStatus={findStatus}
            canJump={ranked}
            onJump={jumpToMe}
          />
          {trading && <TradingNote metric={metricId} trading={board?.trading} />}
          <BoardTable
            rows={rows}
            error={failed}
            fading={paged.isPlaceholderData}
            pinned={pinned}
            me={wallet}
            find={find}
            baseline={baseline}
            boardEpoch={paged.data ? paged.data.epoch : null}
            showSeasonWeekColumn={
              !trading && seasonBoard && !!rows?.some(r => typeof r.week_points === 'number')
            }
            showSource={!trading && !source && !!rows?.some(r => r.top_source)}
            leaderPoints={fresh?.rows[0]?.points}
            metric={metric}
            rowRef={rowRef}
            emptyTitle={emptyBoardTitle(metricId, period)}
          />
          {total > PAGE_SIZE && !failed && (
            <Pagination
              page={page}
              pages={pages}
              total={total}
              unit={trading ? TRADERS : undefined}
              onPage={p => go({ page: p })}
            />
          )}
        </div>
        <SideRail summary={fresh?.summary} baseline={fresh?.baseline} weekLabel={weekLabel} />
      </section>

      <ChaseBarMobile wallet={wallet} me={me} chase={chasing} delta={myDelta} metric={metric} />
      {wallet && me && me.rank !== null && (
        <ShareRankDialog
          open={sharing}
          onOpenChange={setSharing}
          wallet={wallet}
          rank={me.rank}
          points={me.points}
          total={total}
          periodLabel={period.label}
          metric={metric}
        />
      )}
    </div>
  );
}
