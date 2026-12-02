/**
 * The top three wallets, each standing in the beam of a small hovering UFO:
 * second on the left, first in the middle with the tallest beam, third on the
 * right. Under each beam is a card with the rank, wallet and the value the
 * board ranks by, which links to that wallet's points page (a trading
 * account whose owner isn't known has no such page, so its card is plain).
 */
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bone, points, shortAddress, walletPointsPath } from '@/features/points';
import { H, W, alienSprite } from '@/features/points/model/alienSprite';
import { cn } from '@/shared/lib/utils';
import type { BoardRow } from '../api/leaderboardClient';
import { weekPoints } from '../model/board';
import { METRICS, type Metric } from '../model/metric';
import { spokenAmount, valueTone } from '../lib/value';
import { CountUp } from './atoms';

const UFO_ROWS = [
  '.....#####.....',
  '....#ooooo#....',
  '...#ooooooo#...',
  '.#############.',
  '##a##a###a##a##',
  '.#############.',
  '...#########...',
];
// Hull, dome, and the lights, which take the text colour.
const UFO_FILL: Record<string, string> = {
  '#': 'fill-rock',
  o: 'fill-dark-forest',
  a: 'fill-current',
};

/** A pixel UFO, 15 x 7. Size it with a width class; its lights use the text colour. */
export function PixelUfo({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${UFO_ROWS[0].length} ${UFO_ROWS.length}`}
      className={cn('shrink-0', className)}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {UFO_ROWS.flatMap((row, y) =>
        [...row].map((ch, x) =>
          UFO_FILL[ch] ? (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} className={UFO_FILL[ch]} />
          ) : null
        )
      )}
    </svg>
  );
}

/**
 * A wallet's alien drawn in the text colour instead of its own, for the
 * places where the colour means something (a podium place, "you").
 */
export function TintedAlien({
  wallet,
  className,
  style,
}: {
  wallet: string;
  className?: string;
  style?: CSSProperties;
}) {
  const { cells } = useMemo(() => alienSprite(wallet), [wallet]);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn('shrink-0', className)}
      style={style}
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden
    >
      {cells.flatMap((row, y) =>
        row.map((on, x) =>
          on ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} /> : null
        )
      )}
    </svg>
  );
}

// In reading order (first, second, third); `order` puts second on the left.
const SLOTS = [
  { order: 'order-2', beam: 'h-[160px] sm:h-[200px]', delay: '0s' },
  { order: 'order-1', beam: 'h-[110px] sm:h-[140px]', delay: '-0.5s' },
  { order: 'order-3', beam: 'h-[84px] sm:h-[110px]', delay: '-1s' },
];

const PLACE_TAGS: Record<number, string> = { 1: '1st place', 2: '2nd place', 3: '3rd place' };

const COLUMN =
  'flex w-[calc((100%-16px)/3)] min-w-0 flex-col items-center sm:w-[calc((100%-40px)/3)]';
const CARD =
  'flex w-full flex-col gap-[3px] border border-t-[3px] border-outline bg-background px-2.5 pt-2.5 pb-3 sm:gap-1.5 sm:px-[18px] sm:pt-4 sm:pb-[18px]';

/** The UFO and its beam. `children` stand in the beam. */
function Beam({ slot, children }: { slot: (typeof SLOTS)[number]; children?: ReactNode }) {
  return (
    <>
      <div aria-hidden className="lb-bob" style={{ animationDelay: slot.delay }}>
        <PixelUfo className="w-[60px] sm:w-[90px]" />
      </div>
      <div className={cn('relative w-full', slot.beam)}>
        <div
          aria-hidden
          className="absolute inset-0 bg-current opacity-[0.12] [clip-path:polygon(38%_0,62%_0,100%_100%,0_100%)] sm:[clip-path:polygon(40%_0,60%_0,100%_100%,0_100%)]"
        />
        <div
          aria-hidden
          className="lb-d50 lb-crawl absolute inset-0 opacity-40 [clip-path:polygon(44%_0,56%_0,78%_100%,22%_100%)] sm:[clip-path:polygon(45%_0,55%_0,76%_100%,24%_100%)]"
        />
        {children}
      </div>
    </>
  );
}

export function Podium({
  rows,
  boardEpoch,
  metric = METRICS.points,
}: {
  /** The board's first rows; undefined while they load. */
  rows: BoardRow[] | undefined;
  boardEpoch: number | null;
  /** What the board ranks by. */
  metric?: Metric;
}) {
  if (!rows) {
    return (
      <div aria-busy className="flex items-end justify-center gap-2 sm:gap-5">
        <span className="sr-only">Loading the top three wallets</span>
        {SLOTS.map((slot, i) => (
          <div
            key={i}
            className={cn(COLUMN, slot.order, i === 0 ? 'text-amber-200' : 'text-lichen')}
          >
            <Beam slot={slot} />
            <div className={cn(CARD, 'border-t-current')}>
              <Bone className="h-6 w-8 sm:h-10 sm:w-12" />
              <Bone className="h-4 w-full max-w-16 sm:h-5 sm:max-w-24" />
              <Bone className="h-[22px] w-full max-w-14 sm:h-[35px] sm:max-w-28" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const top = rows.filter(r => r.rank >= 1 && r.rank <= 3).slice(0, 3);
  if (!top.length) return null;

  return (
    <ol aria-label="Top three wallets" className="flex items-end justify-center gap-2 sm:gap-5">
      {top.map((row, i) => {
        const slot = SLOTS[i];
        const first = row.rank === 1;
        const tag = PLACE_TAGS[row.rank];
        // Points only, and on a week board the points are the week's, so the line would repeat them.
        const week =
          metric.id === 'points' && boardEpoch === null ? weekPoints(row, boardEpoch) : null;
        const card = (
          <>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <span
                className={cn(
                  'font-mono text-2xl leading-none tabular-nums sm:text-[40px]',
                  first ? 'text-amber-200' : 'text-lichen'
                )}
              >
                {String(row.rank).padStart(2, '0')}
              </span>
              <span
                aria-hidden={row.account_only || undefined}
                className="hidden text-[11px] tracking-[0.18em] text-rock/60 uppercase sm:inline"
              >
                {tag}
              </span>
            </span>
            <span className="truncate font-mono text-[11px] leading-4 text-rock/75 group-hover:text-amber-200 sm:text-sm sm:leading-5 sm:text-rock sm:group-hover:text-amber-200">
              {shortAddress(row.wallet)}
            </span>
            <CountUp
              value={row.points}
              format={metric.format}
              className={cn(
                'truncate font-mono text-[15px] leading-[22px] tabular-nums sm:text-2xl sm:leading-[35px]',
                valueTone(metric, row.points)
              )}
            />
            {week !== null && (
              <span className="hidden font-mono text-[13px] leading-[19px] text-success tabular-nums sm:block">
                +{points(week)} this week
              </span>
            )}
          </>
        );
        return (
          <li
            key={row.wallet}
            className={cn(COLUMN, slot.order, first ? 'text-amber-200' : 'text-lichen')}
          >
            <Beam slot={slot}>
              <TintedAlien
                wallet={row.wallet}
                className="absolute bottom-[14px] left-1/2 -ml-[27px] w-[55px] sm:bottom-[26px] sm:-ml-[44px] sm:w-[88px]"
              />
            </Beam>
            {row.account_only ? (
              <div
                title={row.wallet}
                className={cn(CARD, 'text-rock', first ? 'border-t-amber-200' : 'border-t-lichen')}
              >
                <span className="sr-only">{tag}, trading account, </span>
                {card}
              </div>
            ) : (
              <Link
                to={walletPointsPath(row.wallet)}
                title={row.wallet}
                aria-label={[
                  tag,
                  shortAddress(row.wallet),
                  spokenAmount(metric, row.points),
                  week !== null ? `${points(week)} this week` : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                className={cn(
                  CARD,
                  'group text-rock transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
                  first ? 'border-t-amber-200' : 'border-t-lichen'
                )}
              >
                {card}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
