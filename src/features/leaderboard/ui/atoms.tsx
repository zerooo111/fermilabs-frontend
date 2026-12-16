/** Small pieces every part of the leaderboard uses. */
import { useEffect, useState, type ReactNode } from 'react';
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

const COUNT_MS = 900;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A number that counts up from zero to `value` when it first shows, written
 * with `format` ("$12,400", "318"). Reduced motion shows the final value
 * straight away. The count only ever sits between zero and the value.
 */
export function CountUp({
  value,
  format,
  className,
}: {
  value: number;
  format: (n: number) => string;
  className?: string;
}) {
  const target = Number.isFinite(value) ? value : 0;
  const [shown, setShown] = useState(() => (reducedMotion() ? target : 0));

  useEffect(() => {
    if (reducedMotion()) {
      setShown(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      // A frame's time can be just before `start`; never count backwards.
      const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      setShown(t < 1 ? target * (1 - (1 - t) ** 3) : target);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  // Whole numbers on the way; the final value keeps its decimals. Adding 0 turns -0 into 0.
  const text = format(shown === target ? target : Math.round(shown) + 0);
  return (
    <span className={className}>
      <span className="sr-only">{format(target)}</span>
      <span aria-hidden>
        {/* In a mono face the separators take a full cell; pull them in. */}
        {text.split(/([,.])/).map((part, i) =>
          part === ',' || part === '.' ? (
            <span key={i} className="-mx-[0.22em]">
              {part}
            </span>
          ) : (
            part
          )
        )}
      </span>
    </span>
  );
}
