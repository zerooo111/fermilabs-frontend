/**
 * The points leaderboard: the hero and podium, the connected wallet's chase
 * card, then the board with its period tabs, source pills, pages and side
 * rail. The view lives in the URL. Rank changes, the rail and the season
 * board's "this week" column come from newer gateway fields and are left out
 * when the gateway doesn't send them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { cn } from '@/shared/lib/utils';
import { dateUtcShort } from '../model/format';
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
import { overtake, readSeenRank, writeSeenRank } from '../model/overtake';
import { useBoardView, useFindWallet, useLeaderboard } from '../model/useLeaderboard';
import { BoardControls } from './BoardControls';
import { BoardTable } from './BoardTable';
import { ChaseBarMobile, ChaseCard } from './ChaseCard';
import { Hero } from './Hero';
import { showOvertakeToast } from './OvertakeToast';
import { Pagination } from './Pagination';
import { Podium } from './Podium';
import { ShareRankDialog } from './ShareRankDialog';
import { SideRail } from './SideRail';
import './leaderboard.css';

export function LeaderboardView() {
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58();
  const { periods, period, source, page, find, go, epochsReady } = useBoardView();
  const { first, paged, around } = useLeaderboard(
    { epoch: period.epoch, source, page },
    wallet,
    epochsReady
  );
  const found = useFindWallet({ epoch: period.epoch, source }, find, epochsReady);

  const board = first.data;
  // Kept data from the last period or source isn't this board's.
  const fresh = board && !first.isPlaceholderData ? board : undefined;
  const me = wallet ? fresh?.me : null;
  const baseline = hasBaseline(fresh);
  const aroundMe = useMemo(() => neighbourRows(me, around), [me, around]);
  const tenth = fresh?.rows.find(r => r.rank === TOP_N);
  const chasing = useMemo(() => chase(me, { neighbours: around, tenth }), [me, around, tenth]);
  const myDelta = me && me.rank !== null ? rowDelta(me, baseline) : null;

  const rows =
    paged.data && (!paged.isPlaceholderData || paged.data.rows.length)
      ? paged.data.rows
      : undefined;
  const pinned = useMemo(
    () => (wallet && rows && !paged.isPlaceholderData ? pinnedRows(rows, aroundMe, wallet) : null),
    [wallet, rows, aroundMe, paged.isPlaceholderData]
  );
  const total = board?.total ?? 0;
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
    const key = `${find}:${period.id}:${source}`;
    if (lastFound.current === key) return;
    lastFound.current = key;
    go({ page: pageOf(foundPosition) });
    setScrollTo(find);
  }, [find, foundPosition, period.id, source, go]);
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
  const boardKey = `${period.id}:${source ?? 'all'}`;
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
  const blurb = running
    ? `Every wallet earning ALIEN points, ranked by points. Week ${running.epoch} closes on ${dateUtcShort(running.ends_at_ms)}.`
    : 'Every wallet earning ALIEN points, ranked by points.';
  // The board's week: the one being viewed, or on the season board the newest with results.
  const week = fresh?.week && fresh.week.epoch >= 1 ? fresh.week : null;
  const weekIsRunning = !!week && week.epoch === running?.epoch;
  const weekLabel = week ? (weekIsRunning ? 'this week' : `week ${week.epoch}`) : null;
  const seasonBoard = period.epoch === undefined;
  const ranked = !!me && me.rank !== null;

  return (
    <div className={cn('text-rock', ranked && 'max-md:pb-24')}>
      <Hero
        kicker={kicker}
        live={!!running}
        closesAtMs={running?.ends_at_ms ?? null}
        wallets={fresh?.total}
        weekPoints={week ? fresh?.summary?.week_points : null}
        weekPointsLabel={week && !weekIsRunning ? `Week ${week.epoch}` : 'This week'}
        blurb={blurb}
      >
        <Podium rows={fresh?.rows} boardEpoch={fresh ? fresh.epoch : null} />
      </Hero>

      <section className="mx-auto w-full max-w-[1280px] px-4 pt-8 md:px-8">
        <ChaseCard
          wallet={wallet}
          me={wallet ? (fresh ? (fresh.me ?? null) : undefined) : null}
          chase={chasing}
          delta={myDelta}
          boardLabel={period.label}
          earnHref="/dashboard/points"
          onShare={() => setSharing(true)}
        />
      </section>

      <section className="mx-auto flex w-full max-w-[1280px] flex-wrap items-start gap-10 px-4 pt-10 pb-18 md:px-8">
        <div className="flex min-w-0 flex-[999_1_620px] flex-col gap-5">
          <BoardControls
            periods={periods.periods}
            period={period.id}
            onPeriod={id => go({ period: id, find: null })}
            source={source}
            onSource={s => go({ source: s })}
            find={find}
            onFind={w => go({ find: w })}
            findStatus={findStatus}
            canJump={ranked}
            onJump={jumpToMe}
          />
          <BoardTable
            rows={rows}
            error={paged.isError || first.isError}
            fading={paged.isPlaceholderData}
            pinned={pinned}
            me={wallet}
            find={find}
            baseline={baseline}
            boardEpoch={paged.data ? paged.data.epoch : null}
            showSeasonWeekColumn={
              seasonBoard && !!rows?.some(r => typeof r.week_points === 'number')
            }
            showSource={!source && !!rows?.some(r => r.top_source)}
            leaderPoints={fresh?.rows[0]?.points}
            rowRef={rowRef}
            emptyTitle={
              seasonBoard
                ? 'No one is on this board yet.'
                : `No one has ${period.label === 'This week' ? 'points this week' : `points for ${period.label.toLowerCase()}`} yet.`
            }
          />
          {total > PAGE_SIZE && (
            <Pagination page={page} pages={pages} total={total} onPage={p => go({ page: p })} />
          )}
        </div>
        <SideRail summary={fresh?.summary} baseline={fresh?.baseline} weekLabel={weekLabel} />
      </section>

      <ChaseBarMobile wallet={wallet} me={me} chase={chasing} delta={myDelta} />
      {wallet && me && me.rank !== null && (
        <ShareRankDialog
          open={sharing}
          onOpenChange={setSharing}
          wallet={wallet}
          rank={me.rank}
          points={me.points}
          total={total}
          periodLabel={period.label}
        />
      )}
    </div>
  );
}
