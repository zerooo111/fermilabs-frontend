/**
 * The selected market's trading state, next to the market selector:
 * - RWA markets: OPEN / CLOSED / Trading paused / Opening soon, with when the
 *   underlying next opens or closes (client note §3);
 * - crypto markets: nothing, unless trading is paused.
 */
import { memo, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  nextTransition,
  rwaCalendarOf,
  useMarketTradingState,
  type MarketTradingStatus,
} from '@/entities/market';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

const COPY: Record<Exclude<MarketTradingStatus, 'unknown'>, { label: string; detail: string }> = {
  open: {
    label: 'Open',
    detail: 'The underlying market is open: the price follows live references and funding applies.',
  },
  closed: {
    label: 'Closed',
    detail:
      'Underlying market closed: price held within ±5% of the last close; funding paused. The price can jump when the market reopens, by more than the band.',
  },
  paused: {
    label: 'Trading paused',
    detail: 'Orders and cancels are off until trading resumes. Resting orders stay on the book.',
  },
  dark: {
    label: 'Opening soon',
    detail: 'This market is listed but not open yet. Trading starts at launch.',
  },
};

const TONE: Record<Exclude<MarketTradingStatus, 'unknown'>, string> = {
  open: 'border-success/40 text-success',
  closed: 'border-amber-200/40 text-amber-200',
  paused: 'border-danger/50 text-danger',
  dark: 'border-outline text-rock/70',
};

const localFmt = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const utcFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** Re-renders once a minute so the next transition rolls over on time. */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function MarketSessionBadgeBase({
  market,
}: {
  market: { uuid: string; name?: string | null } | null;
}) {
  const state = useMarketTradingState(market?.uuid);
  const now = useMinuteClock();
  if (!market) return null;
  const calendar = rwaCalendarOf(market);
  const status = state.status;
  // Crypto markets trade around the clock: only say something when paused.
  if (status === 'unknown' || (!calendar && status !== 'paused')) return null;

  const next =
    calendar && (status === 'open' || status === 'closed') ? nextTransition(calendar, now) : null;
  const copy = COPY[status];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'mx-3 inline-flex h-6 shrink-0 cursor-default items-center gap-1.5 border px-2 text-[11px] leading-none whitespace-nowrap',
            TONE[status]
          )}
        >
          <span
            aria-hidden
            className={cn('size-1.5 rounded-full bg-current', status === 'open' && 'animate-pulse')}
          />
          {copy.label}
          {next && (
            <span className="text-rock/55 max-xl:hidden">
              · {next.state === 'OPEN' ? 'opens' : 'closes'} {localFmt.format(next.at)}
            </span>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-72 font-sans text-xs">
        <p>{copy.detail}</p>
        {next && (
          <p className="mt-1 text-rock/60">
            Underlying {next.state === 'OPEN' ? 'opens' : 'closes'} {utcFmt.format(next.at)} UTC
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export const MarketSessionBadge = memo(MarketSessionBadgeBase);
