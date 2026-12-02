/**
 * The ranked rows of one board page. With room it is a table: rank and its
 * move, wallet, then the columns of what the board ranks by. Points has top
 * source, this week's points and points; a trading board has a second number
 * (trades beside volume, volume beside trades or PnL) and the ranked one.
 * Narrower than 640px (a phone) each row packs into rank, alien, wallet and
 * the ranked value, and the whole row opens the wallet. The layout follows
 * the table's own width, not the window's, so it holds up whatever sits
 * beside it. The connected wallet's row and a searched wallet's row are
 * marked, and when the connected wallet is on another page its rows are
 * pinned above or below this one.
 */
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/shared/lib/utils';
import {
  Bone,
  CATEGORY_LABELS,
  Notice,
  PixelAlien,
  points,
  shortAddress,
  walletPointsPath,
} from '@/features/points';
import type { BoardRow } from '../api/leaderboardClient';
import { TOP_N, barPercent, rowDelta, weekPoints, type Delta, type Pinned } from '../model/board';
import { METRICS, count, usdWhole, type Metric, type MetricId } from '../model/metric';
import { spokenAmount, valueTone } from '../lib/value';
import { DeltaTag } from './atoms';

/**
 * A column name. When the board can rank by that column it is a button that
 * re-ranks by it; the column the board is ranked by carries a ▾.
 */
function ColumnHead({
  label,
  id,
  ranked,
  sortable,
  onSort,
}: {
  label: string;
  id: MetricId;
  ranked: boolean;
  sortable: boolean;
  onSort?: (id: MetricId) => void;
}) {
  const mark = (
    <span aria-hidden className={cn('ml-1 inline-block', !ranked && 'invisible')}>
      ▾
    </span>
  );
  if (!sortable || ranked || !onSort)
    return (
      <span aria-hidden className={cn('text-right', ranked && 'text-rock')}>
        {label}
        {mark}
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => onSort(id)}
      aria-label={`Rank by ${label.toLowerCase()}`}
      className="-my-1.5 justify-self-end py-1.5 text-right tracking-[0.2em] uppercase transition-colors duration-150 hover:text-rock focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
    >
      {label}
      {mark}
    </button>
  );
}

/**
 * Column widths in px: the mockup's, and a tighter set for a narrow table.
 * `second` and `value` grow past these when a number needs more room.
 */
const WIDE = { source: 130, week: 120, second: 120, value: 130 };
const NARROW = { source: 100, week: 84, second: 88, value: 104 };

/** The second number on a trading board: its column name and how it reads. */
const SECOND = {
  volume: {
    label: 'Volume',
    of: (r: BoardRow) => r.volume_usd,
    format: usdWhole,
    phone: (n: number) => `${usdWhole(n)} vol`,
    spoken: METRICS.volume.amount,
  },
  trades: {
    label: 'Trades',
    of: (r: BoardRow) => r.trades,
    format: count,
    phone: METRICS.trades.amount,
    spoken: METRICS.trades.amount,
  },
};

// The columns come from variables set on the table, so the header and every
// row line up. The table measures itself (`@container`): phone rows below
// 640px, the table from there, and the mockup's wide columns from 800px.
const GRID =
  'grid items-center gap-3 px-2.5 grid-cols-[var(--lb-rank-sm)_minmax(0,1fr)_auto] @[640px]:px-3 @[640px]:grid-cols-(--lb-cols) @[800px]:gap-4 @[800px]:grid-cols-(--lb-cols-wide)';
const LINE = 'border-b border-dashed border-rock/15';
const ROW_HEIGHT = 'h-[62px] @[640px]:h-[54px]';
const PHONE_TOP_RULE = 'border-t border-outline @[640px]:border-t-0';

/** A Paper Mono character's width as a share of the font size, rounded up. */
const MONO = 0.62;
const monoWidth = (chars: number, fontSize: number) => Math.ceil(chars * fontSize * MONO);

function deltaLength(delta: Delta | null): number {
  if (!delta) return 0;
  if (delta.kind === 'new') return 3;
  if (delta.kind === 'same') return 1;
  return delta.places.toLocaleString('en-US').length + 2;
}

/** How wide the rank column must be for the longest rank and move shown. */
function rankColumn(rows: BoardRow[], baseline: boolean) {
  let rank = 2;
  let delta = 0;
  for (const r of rows) {
    rank = Math.max(rank, points(r.rank).length + 1);
    delta = Math.max(delta, deltaLength(rowDelta(r, baseline)));
  }
  // The rank sits in a box: its text plus 10px of padding a side and the border.
  const box = (size: number) => Math.max(36, monoWidth(rank, size) + 22);
  const table = box(15) + (delta ? 10 + monoWidth(delta, 12) : 0);
  return {
    phone: Math.max(box(14), monoWidth(delta, 11)),
    narrow: Math.max(baseline ? 92 : 68, table),
    wide: Math.max(baseline ? 112 : 76, table),
  };
}

function Tag({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        'flex-none border px-[5px] py-px font-mono text-[10px] tracking-[0.12em] uppercase',
        className
      )}
    >
      {children}
    </span>
  );
}

/** "+1,284" in green; a zero or a loss is shown as it is. */
function Week({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        value > 0 ? 'text-success' : value < 0 ? 'text-danger' : 'text-rock/60',
        className
      )}
    >
      {value > 0 && '+'}
      {points(value)}
      <span className="sr-only"> this week</span>
    </span>
  );
}

function Top10Divider() {
  return (
    <li aria-hidden className="relative flex h-11 items-center justify-center @[640px]:h-12">
      <div className="lb-d50 absolute inset-x-0 top-[13px] h-[18px] text-amber-200 opacity-30 @[640px]:top-3 @[640px]:h-6" />
      <span className="relative border border-amber-200/50 bg-background px-2.5 py-[3px] text-[10px] tracking-[0.22em] text-amber-200 uppercase @[640px]:px-3.5 @[640px]:py-1 @[640px]:text-[11px] @[640px]:tracking-[0.24em]">
        Top {TOP_N}
      </span>
    </li>
  );
}

function Skipped({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <li
      className={cn(
        'flex h-10 items-center justify-center font-mono text-xs tracking-[0.3em] text-rock/60 tabular-nums',
        LINE
      )}
    >
      <span aria-hidden className="mr-[1ch]">
        · · ·
      </span>
      {count.toLocaleString('en-US')} more
      <span aria-hidden className="ml-[1ch]">
        · · ·
      </span>
    </li>
  );
}

export function BoardTable({
  rows,
  error,
  fading,
  pinned,
  me,
  find,
  baseline,
  boardEpoch,
  showSeasonWeekColumn,
  showSource,
  leaderPoints,
  metric = METRICS.points,
  rowRef,
  emptyTitle,
  sortable = [],
  onSort,
}: {
  /** The page being shown; undefined while it loads. */
  rows: BoardRow[] | undefined;
  error: boolean;
  /** The previous page is still up while the next one loads. */
  fading: boolean;
  /** The rows around `me` when it isn't on this page. */
  pinned: Pinned | null;
  /** The connected wallet. */
  me: string | undefined;
  /** The searched wallet. */
  find: string | null;
  /** Rank moves exist on this board. */
  baseline: boolean;
  boardEpoch: number | null;
  /** "This week" is a number of its own, not the same as "Points". */
  showSeasonWeekColumn: boolean;
  showSource: boolean;
  /** Rank 1's value: the scale of the bar behind each row. */
  leaderPoints: number | undefined;
  /** What the board ranks by; each row's `points` holds that value. */
  metric?: Metric;
  rowRef?: (wallet: string, el: HTMLElement | null) => void;
  emptyTitle: string;
  /** The metrics a column name can re-rank the board by. */
  sortable?: MetricId[];
  onSort?: (id: MetricId) => void;
}) {
  if (error) return <Notice title="Couldn't load the leaderboard.">Try again in a minute.</Notice>;
  if (rows?.length === 0) return <Notice title={emptyTitle} />;

  // Top source and "this week" belong to points; a trading board has its second number instead.
  const trading = metric.id !== 'points';
  const withSource = !trading && showSource;
  const withWeek = !trading && showSeasonWeekColumn;
  const second = trading && metric.secondary ? SECOND[metric.secondary] : null;

  const all = [...(rows ?? []), ...(rows ? (pinned?.rows ?? []) : [])];
  const rank = rankColumn(all, baseline);
  const longest = (text: (r: BoardRow) => string) =>
    all.reduce((n, r) => Math.max(n, text(r).length), 0);
  const valueWidth = monoWidth(
    longest(r => metric.format(r.points)),
    16
  );
  const secondWidth = second
    ? monoWidth(
        longest(r => second.format(second.of(r) ?? 0)),
        13
      )
    : 0;
  const columns = (rankWidth: number, w: typeof WIDE) =>
    [
      `${rankWidth}px`,
      'minmax(0,1fr)',
      withSource && `${w.source}px`,
      withWeek && `${w.week}px`,
      second && `${Math.max(w.second, secondWidth)}px`,
      `${Math.max(w.value, valueWidth)}px`,
    ]
      .filter(Boolean)
      .join(' ');
  const vars = {
    '--lb-rank-sm': `${rank.phone}px`,
    '--lb-cols': columns(rank.narrow, NARROW),
    '--lb-cols-wide': columns(rank.wide, WIDE),
  } as CSSProperties;

  const row = (r: BoardRow, bar: number) => {
    const isMe = r.wallet === me;
    const isFound = !isMe && r.wallet === find;
    // A trading account whose owner isn't known has no points page to open.
    const account = !!r.account_only;
    const source = withSource && r.top_source ? CATEGORY_LABELS[r.top_source] : undefined;
    const week = withWeek ? weekPoints(r, boardEpoch) : null;
    const secondValue = second ? second.of(r) : undefined;
    const under = account ? 'Account' : source;
    const who = (
      <>
        <PixelAlien wallet={r.wallet} className="w-[33px]" />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-sm">{shortAddress(r.wallet)}</span>
            {isMe && <Tag className="border-amber-200/70 text-amber-200">You</Tag>}
            {isFound && <Tag className="border-lichen/70 text-lichen">Found</Tag>}
            {account && (
              <Tag className="hidden border-rock/25 text-rock/60 @[640px]:block">Account</Tag>
            )}
          </span>
          {under && <span className="truncate text-xs text-rock/65 @[640px]:hidden">{under}</span>}
        </span>
      </>
    );
    return (
      <li
        key={r.wallet}
        ref={el => {
          rowRef?.(r.wallet, el);
        }}
        className={cn(
          'relative isolate transition-colors duration-150',
          GRID,
          ROW_HEIGHT,
          LINE,
          isMe
            ? 'bg-amber-200/10 shadow-[inset_3px_0_0_var(--color-amber-200)]'
            : isFound
              ? 'bg-lichen/10 shadow-[inset_3px_0_0_var(--color-lichen)]'
              : 'hover:bg-rock/5'
        )}
      >
        {bar > 0 && (
          <div
            aria-hidden
            className={cn(
              'absolute inset-y-0 right-0 -z-10 opacity-[0.08]',
              r.rank <= 3 ? 'bg-amber-200' : 'bg-lichen'
            )}
            style={{ width: `${bar}%` }}
          />
        )}

        <span className="flex flex-col items-start gap-0.5 font-mono leading-tight tabular-nums @[640px]:flex-row @[640px]:items-center @[640px]:gap-2.5">
          {/* The rank in a box, the top three in amber. */}
          <span
            className={cn(
              'inline-flex h-7 min-w-9 items-center justify-center border px-2.5 text-sm @[640px]:h-8 @[640px]:text-[15px]',
              r.rank <= 3
                ? 'border-amber-200/70 text-amber-200'
                : isMe
                  ? 'border-amber-200/40 text-amber-200'
                  : 'border-rock/20 text-rock'
            )}
          >
            <span className="sr-only">Rank </span>
            {points(r.rank)}
          </span>
          <DeltaTag delta={rowDelta(r, baseline)} className="text-[11px] @[640px]:text-xs" />
        </span>

        {account ? (
          <span
            title={r.wallet}
            className="flex min-w-0 items-center gap-3 self-stretch text-rock @[640px]:gap-3.5"
          >
            {who}
          </span>
        ) : (
          // In a phone row the link's ::after covers the row, so all of it opens the wallet.
          <Link
            to={walletPointsPath(r.wallet)}
            className="flex min-w-0 items-center gap-3 self-stretch text-rock transition-colors duration-150 hover:text-amber-200 after:absolute after:inset-0 after:z-10 @[640px]:gap-3.5 @[640px]:after:hidden"
          >
            {who}
          </Link>
        )}

        {withSource && (
          <span className="hidden truncate text-[13px] text-rock/72 @[640px]:block">{source}</span>
        )}
        {withWeek && (
          <span className="hidden text-right font-mono text-[13px] tabular-nums @[640px]:block">
            {week !== null && <Week value={week} />}
          </span>
        )}
        {second && (
          <span className="hidden text-right font-mono text-[13px] text-rock/65 tabular-nums @[640px]:block">
            {secondValue !== undefined && (
              <>
                <span aria-hidden>{second.format(secondValue)}</span>
                <span className="sr-only">{second.spoken(secondValue)}</span>
              </>
            )}
          </span>
        )}
        <span className="flex flex-col items-end font-mono leading-tight tabular-nums">
          <span
            className={cn(
              'text-[15px] @[640px]:text-base',
              valueTone(metric, r.points) ?? 'text-rock'
            )}
          >
            <span aria-hidden>{metric.format(r.points)}</span>
            <span className="sr-only">{spokenAmount(metric, r.points)}</span>
          </span>
          {week !== null && <Week value={week} className="text-[11px] @[640px]:hidden" />}
          {second && secondValue !== undefined && (
            <span className="text-[11px] text-rock/60 @[640px]:hidden">
              {second.phone(secondValue)}
            </span>
          )}
        </span>
      </li>
    );
  };

  return (
    <div className="@container" style={vars}>
      {/* The column names are for the eye (each row's values say what they are), except the ones that re-rank the board. */}
      <div
        className={cn(
          GRID,
          'hidden border-b border-outline py-2.5 text-[11px] tracking-[0.2em] text-rock/60 uppercase @[640px]:grid'
        )}
      >
        <span aria-hidden>Rank</span>
        <span aria-hidden>Wallet</span>
        {withSource && <span aria-hidden>Top source</span>}
        {withWeek && (
          <span aria-hidden className="text-right">
            This week
          </span>
        )}
        {second && metric.secondary && (
          <ColumnHead
            label={second.label}
            id={metric.secondary}
            ranked={false}
            sortable={sortable.includes(metric.secondary)}
            onSort={onSort}
          />
        )}
        <ColumnHead label={metric.label} id={metric.id} ranked sortable onSort={onSort} />
      </div>

      {!rows ? (
        <div role="status" className={PHONE_TOP_RULE}>
          <span className="sr-only">Loading the leaderboard…</span>
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className={cn('flex items-center px-2.5 @[640px]:px-3', ROW_HEIGHT, LINE)}>
              <Bone className="h-5 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <ol
          aria-label="Leaderboard"
          className={cn('transition-opacity duration-150', PHONE_TOP_RULE, fading && 'opacity-60')}
        >
          {pinned?.where === 'above' && (
            <>
              {pinned.rows.map(r => row(r, 0))}
              <Skipped count={pinned.skipped} />
            </>
          )}
          {rows.flatMap((r, i) => {
            const li = row(r, barPercent(r.points, leaderPoints));
            return r.rank === TOP_N && i < rows.length - 1
              ? [li, <Top10Divider key="top-10" />]
              : [li];
          })}
          {pinned?.where === 'below' && (
            <>
              <Skipped count={pinned.skipped} />
              {pinned.rows.map(r => row(r, 0))}
            </>
          )}
        </ol>
      )}
    </div>
  );
}
