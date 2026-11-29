/**
 * The cards beside the board: the wallet that climbed the most, where the
 * week's points came from, and the best-ranked new wallets. A card shows
 * only when the gateway sent something for it; with nothing at all the rail
 * isn't drawn and the table takes the full width.
 */
import { Link } from 'react-router-dom';
import { cn } from '@/shared/lib/utils';
import {
  CATEGORY_LABELS,
  PixelAlien,
  points,
  shortAddress,
  walletPointsPath,
} from '@/features/points';
import type { Baseline, BoardSummary } from '../api/leaderboardClient';
import { mixShares } from '../model/board';
import { Kicker } from './atoms';

const CARD = 'border border-outline';
const WALLET_LINK =
  'font-mono text-rock transition-colors duration-150 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200';
/** The fill of each bar in the mix, strongest first. */
const MIX_OPACITY = [1, 0.72, 0.5, 0.34];
const MIX_OPACITY_REST = 0.25;

/** "Resting depth" to "resting depth", for the middle of a sentence. "FLP vault" stays. */
function midSentence(label: string): string {
  return /^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** "Biggest climber" + "this week" or "in week 3". */
function withWeek(title: string, weekLabel: string | null): string {
  if (!weekLabel) return title;
  return weekLabel.startsWith('this ') ? `${title} ${weekLabel}` : `${title} in ${weekLabel}`;
}

function Climber({
  climber,
  title,
}: {
  climber: NonNullable<BoardSummary['climber']>;
  title: string;
}) {
  const source = climber.top_source ? CATEGORY_LABELS[climber.top_source] : undefined;
  return (
    <div className={CARD}>
      <div className="border-b border-outline bg-lichen/10 px-[18px] py-3.5">
        <Kicker className="text-lichen">{title}</Kicker>
      </div>
      <div className="flex items-center gap-4 p-[18px]">
        <PixelAlien wallet={climber.wallet} className="w-[55px]" />
        <div className="min-w-0">
          {/* The padding makes the link a 44px target without moving the text. */}
          <Link
            to={walletPointsPath(climber.wallet)}
            className={cn(WALLET_LINK, '-my-3 inline-block py-3 text-sm')}
          >
            {shortAddress(climber.wallet)}
          </Link>
          <p className="mt-1 font-mono text-[26px] leading-none text-success tabular-nums">
            <span aria-hidden>▲ </span>
            <span className="sr-only">Up </span>
            {points(climber.change)} {climber.change === 1 ? 'place' : 'places'}
          </p>
          <p className="mt-1.5 text-[13px] text-rock/65">
            <span className="font-mono tabular-nums">#{points(climber.prev_rank)}</span> to{' '}
            <span className="font-mono tabular-nums">#{points(climber.rank)}</span>
            {source && ` on ${midSentence(source)}`}
          </p>
        </div>
      </div>
    </div>
  );
}

function Mix({ shares, title }: { shares: ReturnType<typeof mixShares>; title: string }) {
  return (
    <div className={cn(CARD, 'flex flex-col gap-3.5 p-[18px]')}>
      <Kicker>{title}</Kicker>
      <ul className="flex flex-col gap-3.5">
        {shares.map((m, i) => (
          <li key={m.category} className="flex flex-col gap-1.5">
            <div className="flex justify-between gap-3 text-[13px]">
              <span>{CATEGORY_LABELS[m.category] ?? m.category}</span>
              {/* A share that rounds to nothing still earned points. */}
              <span className="font-mono tabular-nums">{m.percent < 1 ? '<1' : m.percent}%</span>
            </div>
            <div aria-hidden className="h-3 bg-rock/8">
              <div
                className="h-full bg-lichen"
                style={{
                  width: `${Math.max(1, m.percent)}%`,
                  opacity: MIX_OPACITY[i] ?? MIX_OPACITY_REST,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewWallets({
  wallets,
  count,
  title,
}: {
  wallets: BoardSummary['new'];
  count: number;
  title: string;
}) {
  const more = count - wallets.length;
  return (
    <div className={cn(CARD, 'p-[18px]')}>
      <Kicker>{title}</Kicker>
      <ul className="mt-1.5">
        {wallets.map(w => (
          <li key={w.wallet} className="flex items-center gap-3">
            <Link
              to={walletPointsPath(w.wallet)}
              className={cn(WALLET_LINK, 'flex min-h-11 min-w-0 flex-1 items-center gap-3')}
            >
              <PixelAlien wallet={w.wallet} className="w-[33px]" />
              <span className="truncate text-[13px]">{shortAddress(w.wallet)}</span>
            </Link>
            <span className="flex-none font-mono text-xs text-rock/65 tabular-nums">
              entered at #{points(w.rank)}
            </span>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="mt-1.5 font-mono text-xs text-rock/50 tabular-nums">+{points(more)} more</p>
      )}
    </div>
  );
}

export function SideRail({
  summary,
  baseline,
  weekLabel,
}: {
  /** Undefined on a gateway without the newer fields: no rail. */
  summary: BoardSummary | undefined;
  /** What rank moves compare against; null when there is nothing to compare. */
  baseline: Baseline | null | undefined;
  /** "this week" or "week 3", for the headings. */
  weekLabel: string | null;
}) {
  if (!summary) return null;
  // Climbs and new wallets only mean something against an earlier board.
  const compared = baseline !== null;
  const climber =
    compared && summary.climber && summary.climber.change > 0 ? summary.climber : null;
  const shares = mixShares(summary.mix ?? []);
  const fresh = compared ? (summary.new ?? []).slice(0, 3) : [];
  if (!climber && !shares.length && !fresh.length) return null;

  return (
    <aside aria-label="Board highlights" className="flex flex-col gap-6">
      {climber && <Climber climber={climber} title={withWeek('Biggest climber', weekLabel)} />}
      {shares.length > 0 && (
        <Mix
          shares={shares}
          title={weekLabel ? `Where ${weekLabel}'s points came from` : 'Where the points came from'}
        />
      )}
      {fresh.length > 0 && (
        <NewWallets
          wallets={fresh}
          count={summary.new_count}
          title={weekLabel ? withWeek('New', weekLabel) : 'New wallets'}
        />
      )}
    </aside>
  );
}
