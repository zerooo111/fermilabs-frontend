/**
 * What the board ranks by: points, volume, trades or PnL, as tabs at the
 * start of the board card's header. A gateway that only serves points gets
 * no switch at all.
 */
import { cn } from '@/shared/lib/utils';
import { METRICS, type MetricId } from '../model/metric';
import { TAB, TAB_OFF, TAB_ON } from './tabs';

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
    <div role="group" aria-label="Rank by" className={cn('flex max-w-full gap-1', className)}>
      {metrics.map(id => {
        const on = id === metric;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onMetric(id)}
            className={cn(TAB, 'min-w-0 flex-1 md:flex-none', on ? TAB_ON : TAB_OFF)}
          >
            {METRICS[id].label}
          </button>
        );
      })}
    </div>
  );
}
