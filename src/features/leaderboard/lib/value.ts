/** How the value a board ranks by is coloured and read aloud. */
import type { Metric } from '../model/metric';

/** The text colour class: green for a gain and red for a loss, where the metric has them. */
export function valueTone(metric: Metric, value: number): string | undefined {
  if (!metric.signed || value === 0) return undefined;
  return value > 0 ? 'text-success' : 'text-danger';
}

/** The value for a screen reader: "4,310 points", "$12,400 volume". */
export function spokenAmount(metric: Metric, value: number): string {
  return metric.id === 'points' ? `${metric.format(value)} points` : metric.amount(value);
}
