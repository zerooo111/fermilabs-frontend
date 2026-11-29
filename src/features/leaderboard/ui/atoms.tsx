/** Small pieces every part of the leaderboard uses. */
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import type { Delta } from '../model/board';

/** The spaced uppercase label over a block. */
export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-[11px] tracking-[0.2em] text-rock/60 uppercase', className)}>
      {children}
    </p>
  );
}

/** A rank move: `▲ 5`, `▼ 2`, `–` or `NEW`. Renders nothing without a delta. */
export function DeltaTag({ delta, className }: { delta: Delta | null; className?: string }) {
  if (!delta) return null;
  const base = cn('font-mono tabular-nums', className);
  switch (delta.kind) {
    case 'up':
      return (
        <span className={cn(base, 'text-success')}>
          <span aria-hidden>▲ </span>
          <span className="sr-only">Up </span>
          {delta.places.toLocaleString('en-US')}
        </span>
      );
    case 'down':
      return (
        <span className={cn(base, 'text-danger')}>
          <span aria-hidden>▼ </span>
          <span className="sr-only">Down </span>
          {delta.places.toLocaleString('en-US')}
        </span>
      );
    case 'new':
      return <span className={cn(base, 'text-amber-200')}>NEW</span>;
    default:
      return (
        <span className={cn(base, 'text-rock/60')}>
          <span aria-hidden>–</span>
          <span className="sr-only">No change</span>
        </span>
      );
  }
}

/**
 * A progress bar whose leading edge breaks into a 75% then a 50% checker.
 * `percent` is 0 to 100.
 */
export function ChaseBar({
  percent,
  label,
  className,
}: {
  percent: number;
  label: string;
  className?: string;
}) {
  // The two checker steps are 12px each; the solid part stops short of them.
  const solid = `max(0px, calc(${Math.max(0, Math.min(100, percent))}% - 24px))`;
  return (
    <div
      role="img"
      aria-label={label}
      className={cn('relative h-[18px] border border-rock/28 text-amber-200', className)}
    >
      <div
        className="absolute inset-y-0 left-0 bg-amber-200 transition-[width] duration-700 ease-out motion-reduce:transition-none"
        style={{ width: solid }}
      />
      <div
        className="lb-d75 absolute inset-y-0 w-3 transition-[left] duration-700 ease-out motion-reduce:transition-none"
        style={{ left: solid }}
      />
      <div
        className="lb-d50 absolute inset-y-0 w-3 transition-[left] duration-700 ease-out motion-reduce:transition-none"
        style={{ left: `calc(${solid} + 12px)` }}
      />
    </div>
  );
}
