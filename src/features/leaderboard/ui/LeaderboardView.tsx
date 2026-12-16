/**
 * The leaderboard: the headline, podium and the board's totals, the
 * connected wallet's chase card, then one card holding the board: what it
 * ranks by, period tabs and search in its header, source pills, the table
 * (whose column names re-rank it) and its pages. It ranks by points, and by volume, trades or PnL where the
 * gateway serves them. The view lives in the URL. Rank changes, the week's
 * totals and the season board's "this week" column come from newer gateway
 * fields and are left out when the gateway doesn't send them.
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
import { Hero, WeekClosesIn, type HeroStat } from './Hero';
import { MetricSwitch } from './MetricSwitch';
import { showOvertakeToast } from './OvertakeToast';
import { Pagination } from './Pagination';
import { Podium } from './Podium';
import { ShareRankDialog } from './ShareRankDialog';
import { TradingNote } from './TradingNote';
import './leaderboard.css';

const EARN = { label: 'Earn more points', href: '/dashboard/points' };
const TRADE = { label: 'Trade', href: '/perps' };
const TRADERS: [string, string] = ['trader', 'traders'];

/**
 * The totals under the headline, from what the board already says. Points:
 * wallets ranked, the week's points and new wallets (when the gateway sends
 * the week's summary). A trading board: traders, volume and trades. Both end
 * with the running week's countdown. A total the board doesn't have is left
 * out rather than shown as zero.
 */
function heroStats(
  board: Board | undefined,
  metric: MetricId,
  weekLabel: string | null,
  closesAtMs: number | null
): HeroStat[] {
  const stats: HeroStat[] = [];
  if (metric === 'points') {
    stats.push({ label: 'Wallets ranked', value: board ? count(board.total) : undefined });
    const summary = board?.summary;
    if (weekLabel && typeof summary?.week_points === 'number')
      stats.push({
        label: `Points ${weekLabel}`,
        value: `+${points(summary.week_points)}`,
        tone: 'gain',
      });
    if (weekLabel && summary)
      stats.push({ label: `New ${weekLabel}`, value: count(summary.new_count) });
  } else {
    const sum = board?.trading?.summary;
    stats.push({ label: 'Traders', value: board ? count(board.total) : undefined });
    stats.push({ label: 'Volume', value: sum ? usdWhole(sum.volume_usd) : undefined });
    stats.push({ label: 'Trades', value: sum ? count(sum.trades) : undefined });
  }
  if (closesAtMs !== null)
    stats.push({ label: 'Week closes in', value: <WeekClosesIn to={closesAtMs} /> });
  return stats;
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
        kicker={kicker}
        live={!!running}
        stats={heroStats(fresh, metricId, weekLabel, running?.ends_at_ms ?? null)}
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

      <section className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 pt-8 pb-18 md:px-8">
        {/* The board's card: the header row, the source pills, the note, the table. */}
        <div className="border border-outline">
          <BoardControls
            lead={
              <MetricSwitch
                metrics={metrics}
                metric={metricId}
                onMetric={id => go({ metric: id, find: null })}
                className="w-full md:w-auto"
              />
            }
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
          {trading && (
            <div className="border-b border-outline px-3 py-3 md:px-4">
              <TradingNote metric={metricId} trading={board?.trading} />
            </div>
          )}
          <div className="px-1 pb-1 md:px-2">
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
              sortable={metrics}
              onSort={id => go({ metric: id, find: null })}
            />
          </div>
        </div>
        {total > PAGE_SIZE && !failed && (
          <Pagination
            page={page}
            pages={pages}
            total={total}
            unit={trading ? TRADERS : undefined}
            onPage={p => go({ page: p })}
          />
        )}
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
