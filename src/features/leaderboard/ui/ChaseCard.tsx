/**
 * The "Your rank" card under the hero: the connected wallet's rank and
 * points, how many points it is from the rank above and from the top 10, and
 * the two things to do next (earn more, share). It also covers a wallet that
 * isn't connected, is still loading, or isn't on this board yet.
 * `ChaseBarMobile` is the short version pinned to the bottom of a phone.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bone, ScoreCount, points, shortAddress } from '@/features/points';
import { cn } from '@/shared/lib/utils';
import type { BoardMe } from '../api/leaderboardClient';
import type { Chase, Delta } from '../model/board';
import { ChaseBar, DeltaTag, Kicker } from './atoms';
import { PixelUfo, TintedAlien } from './Podium';

const BLOCK = 'px-4 py-4 md:px-6 md:py-5';
const ACTION =
  'flex h-11 flex-[1_1_auto] items-center justify-center px-4 text-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:cursor-not-allowed disabled:opacity-40 md:flex-none';
const PRIMARY = 'bg-amber-200 font-semibold text-dark-forest hover:bg-amber-100';
const SECONDARY = 'border border-rock/28 text-rock hover:border-rock/50 hover:bg-rock/5';

const rankText = (rank: number) => `#${rank.toLocaleString('en-US')}`;
const barLabel = (next: NonNullable<Chase['next']>) =>
  `${next.percent} percent of the way to rank ${next.rank}`;

function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono tabular-nums', className)}>{children}</span>;
}

/** The middle of the card for a ranked wallet; null when there's nothing to say. */
function chaseLines(rank: number, chase: Chase | null): ReactNode {
  const next = rank > 1 ? (chase?.next ?? null) : null;
  const top10 = chase?.top10Gap ?? null;
  if (rank > 1 && !next && top10 === null) return null;
  return (
    <>
      {rank === 1 ? (
        <p className="text-[15px]">You're in first place.</p>
      ) : next && next.gap > 0 ? (
        <p className="text-[15px]">
          <Mono className="text-amber-200">{points(next.gap)} pts</Mono> to overtake{' '}
          <Mono>
            {rankText(next.rank)} {shortAddress(next.wallet)}
          </Mono>
        </p>
      ) : next ? (
        <p className="text-[15px]">
          Tied with{' '}
          <Mono>
            {rankText(next.rank)} {shortAddress(next.wallet)}
          </Mono>
        </p>
      ) : null}
      {next && <ChaseBar percent={next.percent} label={barLabel(next)} />}
      {top10 !== null &&
        (top10 > 0 ? (
          <p className="text-[13px] text-rock/65">
            <Mono className="text-rock">{points(top10)} pts</Mono> to reach the top 10.
          </p>
        ) : (
          <p className="text-[13px] text-rock/65">Tied on points with #10.</p>
        ))}
    </>
  );
}

export function ChaseCard({
  wallet,
  me,
  chase,
  delta,
  boardLabel,
  earnHref,
  onShare,
  onConnect,
  className,
}: {
  /** The connected wallet; undefined when none is. */
  wallet: string | undefined;
  /** Undefined while loading. */
  me: BoardMe | null | undefined;
  chase: Chase | null;
  delta: Delta | null;
  /** "Week 3", "Season 1". */
  boardLabel: string;
  earnHref: string;
  onShare: () => void;
  /** Given, a wallet that isn't connected gets a "Connect wallet" button. */
  onConnect?: () => void;
  className?: string;
}) {
  const loading = !!wallet && me === undefined;
  const rank = wallet && me ? me.rank : null;

  let identity: ReactNode;
  let middle: ReactNode = null;
  let canShare = false;

  if (!wallet) {
    identity = <p className="mt-1 text-[15px]">Connect a wallet to see your rank.</p>;
  } else if (loading) {
    identity = (
      <>
        <Bone className="mt-1 h-[34px] w-24" />
        <Bone className="mt-1.5 h-4 w-20" />
      </>
    );
    middle = (
      <>
        <Bone className="h-5 w-64 max-w-full" />
        <Bone className="h-[18px] w-full" />
        <Bone className="h-4 w-44 max-w-full" />
      </>
    );
  } else if (!me || rank === null) {
    identity = (
      <>
        <p className="mt-1 text-[15px]">You're not on the {boardLabel} board yet.</p>
        <p className="mt-0.5 text-[13px] text-rock/65">Earn points to get ranked.</p>
      </>
    );
  } else {
    canShare = true;
    identity = (
      <>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 font-mono text-[34px] leading-[1.1] text-amber-200 tabular-nums">
          {rankText(rank)}
          <DeltaTag delta={delta} className="text-sm" />
        </p>
        <p className="mt-0.5 font-mono text-[13px] text-rock/70 tabular-nums">
          <ScoreCount value={me.points} /> pts
        </p>
      </>
    );
    middle = chaseLines(rank, chase);
  }

  const earn = (primary: boolean) => (
    <Link to={earnHref} className={cn(ACTION, primary ? PRIMARY : SECONDARY)}>
      Earn more points
    </Link>
  );

  return (
    <section
      aria-label="Your rank"
      aria-busy={loading || undefined}
      className={cn(
        'flex flex-col border border-amber-200/50 bg-amber-200/5 text-rock md:flex-row',
        // With a middle block: three in a row when wide, the middle on its own row in between.
        middle && 'md:flex-wrap lg:flex-nowrap',
        className
      )}
    >
      <div
        className={cn(
          BLOCK,
          'flex min-w-0 items-center gap-[18px] border-b border-outline md:border-r',
          middle
            ? 'md:flex-[1_1_300px] lg:flex-[0_1_300px] lg:border-b-0'
            : 'md:flex-1 md:border-b-0'
        )}
      >
        {wallet ? (
          <TintedAlien wallet={wallet} className="w-[66px] text-amber-200" />
        ) : (
          <PixelUfo className="w-[60px] text-amber-200" />
        )}
        <div className="min-w-0 flex-1">
          <Kicker className="tracking-[0.18em]">Your rank</Kicker>
          {identity}
        </div>
      </div>

      {middle && (
        <div
          className={cn(
            BLOCK,
            'flex min-w-0 flex-col justify-center gap-2.5 border-b border-outline md:order-3 md:basis-full md:border-b-0 lg:order-none lg:flex-[1_1_380px] lg:border-r'
          )}
        >
          {middle}
        </div>
      )}

      <div
        className={cn(
          BLOCK,
          'flex flex-wrap justify-center gap-2.5 md:flex-[0_1_220px] md:flex-col md:flex-nowrap',
          middle && 'md:order-2 md:border-b md:border-outline lg:order-none lg:border-b-0'
        )}
      >
        {!wallet && onConnect && (
          <button type="button" onClick={onConnect} className={cn(ACTION, PRIMARY)}>
            Connect wallet
          </button>
        )}
        {earn(!!wallet || !onConnect)}
        {(canShare || loading) && (
          <button
            type="button"
            onClick={onShare}
            disabled={!canShare}
            className={cn(ACTION, SECONDARY)}
          >
            Share my rank
          </button>
        )}
      </div>
    </section>
  );
}

/** The phone's rank bar, fixed to the bottom of the screen. Nothing unless the wallet is ranked. */
export function ChaseBarMobile({
  wallet,
  me,
  chase,
  delta,
}: {
  wallet: string | undefined;
  me: BoardMe | null | undefined;
  chase: Chase | null;
  delta: Delta | null;
}) {
  if (!wallet || !me || me.rank === null) return null;
  const rank = me.rank;
  const next = rank > 1 ? (chase?.next ?? null) : null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2.5 border-t border-amber-200 bg-surface px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-rock md:hidden">
      <div className="flex items-center gap-3">
        <TintedAlien wallet={wallet} className="w-11 text-amber-200" />
        <span className="font-mono text-2xl text-amber-200 tabular-nums">
          <span className="sr-only">Your rank: </span>
          {rankText(rank)}
        </span>
        <DeltaTag delta={delta} className="text-xs" />
        <span className="min-w-0 flex-1 text-right text-[13px]">
          {rank === 1 ? (
            'First place'
          ) : next && next.gap > 0 ? (
            <>
              <Mono className="text-amber-200">{points(next.gap)} pts</Mono> to{' '}
              <Mono>{rankText(next.rank)}</Mono>
            </>
          ) : next ? (
            <>
              Tied with <Mono>{rankText(next.rank)}</Mono>
            </>
          ) : null}
        </span>
      </div>
      {next && <ChaseBar percent={next.percent} label={barLabel(next)} className="h-3" />}
    </div>
  );
}
