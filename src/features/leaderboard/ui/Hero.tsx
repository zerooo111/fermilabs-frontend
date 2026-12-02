/**
 * The top of the leaderboard page: the headline and one plain sentence, the
 * podium beside them, and a row of up to four totals for the board under
 * both. On narrower screens the podium moves under the headline. Two checker
 * strips run along the bottom edge.
 */
import type { ReactNode } from 'react';
import { Bone, useNow } from '@/features/points';
import { cn } from '@/shared/lib/utils';

const pad = (n: number) => String(n).padStart(2, '0');

/** Time left until `to`: `2d 14h 06m`, or the short `2d 14h` / `14h 06m`. */
function ClosesIn({ to, short }: { to: number; short?: boolean }) {
  const now = useNow(1000);
  const mins = Math.max(0, Math.floor((to - now) / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (short) return <>{d > 0 ? `${d}d ${pad(h)}h` : `${h}h ${pad(m)}m`}</>;
  return (
    <>
      {d}d {pad(h)}h {pad(m)}m
    </>
  );
}

/** One of the totals under the headline: "Wallets 268,486", "Volume $1,284,300". */
export interface HeroStat {
  label: string;
  /** Already formatted, or the live countdown. Undefined while it loads. */
  value: ReactNode | undefined;
  /** `gain` is the green of points earned; plain otherwise. */
  tone?: 'gain';
}

/** The countdown to the end of the running week, for a `HeroStat`. */
export function WeekClosesIn({ to }: { to: number }) {
  return <ClosesIn to={to} />;
}

export function Hero({
  kicker,
  live,
  stats,
  blurb,
  children,
}: {
  /** "Season 1 · Week 4 · Live". */
  kicker: string;
  /** The week is running: the kicker gets a blinking square. */
  live: boolean;
  /** Up to four totals, in a row under the headline. */
  stats: HeroStat[];
  /** One plain sentence: what the board ranks and how. */
  blurb: string;
  /** The podium. */
  children: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-outline">
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex flex-col text-dark-forest">
        <div className="lb-d50 h-3" />
        <div className="lb-d75 h-3" />
      </div>

      <div className="relative mx-auto flex max-w-[1280px] flex-col gap-8 px-4 pt-7 pb-14 md:px-8 md:pt-10 md:pb-16">
        {/* The headline and its sentence on the left, the podium on the right once both fit. */}
        <div className="grid grid-cols-1 gap-6 min-[1136px]:grid-cols-[minmax(0,1fr)_minmax(0,560px)] min-[1136px]:items-end min-[1136px]:justify-between min-[1136px]:gap-12">
          <div className="flex min-w-0 flex-col gap-3 md:gap-4">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tracking-[0.2em] text-rock/60 uppercase md:text-xs">
              {live && <span aria-hidden className="lb-blink inline-block size-1.5 bg-lichen" />}
              <span>{kicker}</span>
            </p>
            <h1 className="font-serif text-[46px] leading-none font-normal tracking-[-0.02em] md:text-[64px]">
              Leaderboard
            </h1>
            <p className="max-w-[460px] text-[15px] leading-[1.45] text-rock/72 md:text-base">
              {blurb}
            </p>
          </div>
          <div className="min-w-0 empty:hidden">{children}</div>
        </div>

        {/* Unboxed, four to a row from a tablet up, so one or two totals don't stretch. */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-outline pt-6 md:grid-cols-4">
          {stats.map(stat => (
            <div key={stat.label} className="min-w-0">
              <dt className="truncate text-[11px] tracking-[0.18em] text-rock/60 uppercase">
                {stat.label}
              </dt>
              <dd
                className={cn(
                  'mt-1.5 truncate font-mono text-xl tabular-nums md:text-[28px] md:leading-tight',
                  stat.tone === 'gain' && 'text-success'
                )}
              >
                {stat.value === undefined ? <Bone className="h-7 w-20" /> : stat.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
