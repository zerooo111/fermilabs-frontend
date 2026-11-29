/**
 * The note under a trading board's controls: what the ranked number means
 * and which accounts are left off the board. The accounts themselves sit
 * behind "Show accounts".
 */
import { Info } from 'lucide-react';
import { shortAddress } from '@/features/points';
import { cn } from '@/shared/lib/utils';
import type { Board } from '../api/leaderboardClient';
import type { MetricId } from '../model/metric';
import { excludedSummary, metricDefinition, reasonLabel } from '../lib/tradingNote';

export function TradingNote({
  metric,
  trading,
  className,
}: {
  metric: MetricId;
  /** The trading board's own facts; undefined on the points board or while loading. */
  trading: Board['trading'];
  className?: string;
}) {
  if (!trading) return null;
  const definition = metricDefinition(metric, trading.sides);
  if (!definition) return null;
  const excluded = excludedSummary(trading.excluded);
  return (
    <div
      className={cn('flex gap-3 border border-rock/15 px-4 py-3 text-sm text-rock/70', className)}
    >
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-200" />
      <div className="min-w-0 flex-1">
        <p>
          {definition}
          {excluded && ` ${excluded}`}
        </p>
        {excluded && (
          <details className="group">
            {/* The padding makes the toggle a 44px target without spreading the note. */}
            <summary className="-mb-2.5 inline-flex min-h-11 cursor-pointer list-none items-center text-[13px] text-rock underline decoration-rock/40 underline-offset-4 transition-colors duration-150 hover:decoration-rock focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">Show accounts</span>
              <span className="hidden group-open:inline">Hide accounts</span>
            </summary>
            <ul className="mt-2.5 flex flex-col gap-1.5 pb-1 text-[13px]">
              {trading.excluded.map(e => (
                <li key={e.account} className="flex flex-wrap gap-x-3">
                  <span title={e.account} className="font-mono text-rock tabular-nums">
                    {shortAddress(e.account)}
                  </span>
                  <span>{reasonLabel(e.reason)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
