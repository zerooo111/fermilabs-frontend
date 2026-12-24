/**
 * The chart header's funding cell. It shows the live daily rate as before
 * and opens the funding history panel on click.
 */
import { Suspense, useState } from 'react';
import { lazyChunk } from '@/shared/lib/chunk-reload';

import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { cn } from '@/lib/utils';

const FundingHistoryPanel = lazyChunk(() => import('./FundingHistoryPanel'));

export function FundingCell({
  marketId,
  marketName,
  dailyPct,
}: {
  marketId: string;
  marketName: string;
  /** Live daily funding rate in percent; undefined until the stream has one. */
  dailyPct: number | undefined;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Funding history"
          className={cn(
            'flex h-full cursor-pointer flex-col justify-center px-3 text-left transition-colors',
            'hover:bg-rock/5 focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-amber-200',
            open && 'bg-rock/5'
          )}
        >
          <span className="text-[11px] leading-none whitespace-nowrap text-rock/55 underline decoration-rock/25 decoration-dotted underline-offset-2">
            24h Funding
          </span>
          <span
            className={cn(
              'font-mono text-sm leading-tight tabular-nums',
              dailyPct && dailyPct > 0 ? 'text-danger' : 'text-rock'
            )}
          >
            {dailyPct !== undefined ? `${dailyPct.toFixed(4)}%` : '0.0000%'}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-[380px] max-w-[calc(100vw-1rem)] p-3"
      >
        {open && (
          <Suspense fallback={<div className="h-[268px]" aria-busy="true" />}>
            <FundingHistoryPanel
              marketId={marketId}
              marketName={marketName}
              liveDailyPct={dailyPct ?? null}
            />
          </Suspense>
        )}
      </PopoverContent>
    </Popover>
  );
}
