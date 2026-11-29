/**
 * What the board ranks by: points, volume, trades or PnL, as one joined row
 * of buttons over the period tabs. A gateway that only serves points gets no
 * switch at all.
 */
import { cn } from '@/shared/lib/utils';
import { METRICS, type MetricId } from '../model/metric';

export function MetricSwitch({
  metrics,
  metric,
  onMetric,
  className,
}: {
  /** The metrics the gateway can serve, points first. */
  metrics: MetricId[];
  metric: MetricId;
  onMetric: (id: MetricId) => void;
  className?: string;
}) {
  if (metrics.length <= 1) return null;
  return (
    <div
      role="group"
      aria-label="Rank by"
      className={cn('flex max-w-full md:self-start', className)}
    >
      {metrics.map(id => {
        const on = id === metric;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onMetric(id)}
            className={cn(
              'relative -ml-px h-11 min-w-0 flex-1 border px-4 text-sm whitespace-nowrap transition-colors duration-150 first:ml-0 md:min-w-24 md:flex-none',
              'focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
              on
                ? 'z-10 border-amber-200 bg-amber-200 text-dark-forest'
                : 'border-rock/20 text-rock/75 hover:z-[5] hover:border-rock/40 hover:text-rock'
            )}
          >
            {METRICS[id].label}
          </button>
        );
      })}
    </div>
  );
}
