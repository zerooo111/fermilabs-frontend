/**
 * The top of the leaderboard page: the headline, a line of plain copy and up
 * to three facts about the board, with the podium beside them. On
 * narrower screens the podium moves under the headline and the facts follow
 * it. Two checker strips run along the bottom edge.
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

function Tile({
  label,
  className,
  valueClassName,
  children,
}: {
  label: string;
  className?: string;
  valueClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex-[1_1_110px] bg-background px-4 py-3.5', className)}>
      <dt className="text-[11px] tracking-[0.18em] whitespace-nowrap text-rock/60 uppercase">
        {label}
      </dt>
      <dd className={cn('mt-1.5 font-mono text-xl whitespace-nowrap tabular-nums', valueClassName)}>
        {children}
      </dd>
    </div>
  );
}

/** The third fact: "This week +31,870", "Volume $1,284,300". */
export interface HeroStat {
  label: string;
  /** Already formatted. */
  value: string;
  /** `gain` is the green-grey of points earned; plain otherwise. */
  tone?: 'gain';
}

export function Hero({
  title = 'Points',
  kicker,
  live,
  closesAtMs,
  total,
  totalLabel = 'Wallets',
  stat,
  blurb,
  children,
}: {
  /** The headline's first word: "Points leaderboard", "Volume leaderboard". */
  title?: string;
  /** "Season 1 · Week 4". */
  kicker: string;
  /** The week is running: the kicker gets a blinking square. */
  live: boolean;
  /** When the running week ends; null hides the countdown. */
  closesAtMs: number | null;
  /** How many are on the board; undefined while it loads. */
  total: number | undefined;
  /** "Wallets", or "Traders" on a trading board. */
  totalLabel?: string;
  /** Null or undefined hides the tile. */
  stat?: HeroStat | null;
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

      {/* One column until the text and the podium fit side by side (the mockup's 400px + 560px); then the podium takes the right and spans both rows. */}
      <div className="relative mx-auto grid max-w-[1280px] grid-cols-1 gap-y-5 px-4 pt-7 pb-12 md:gap-y-8 md:px-8 md:pt-10 md:pb-16 min-[1136px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] min-[1136px]:grid-rows-[1fr_auto] min-[1136px]:gap-x-12 min-[1136px]:gap-y-[22px] min-[1136px]:pt-14 min-[1136px]:pb-0">
        <div className="flex min-w-0 flex-col gap-2.5 md:gap-[22px] min-[1136px]:col-start-1 min-[1136px]:row-start-1 min-[1136px]:self-end">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tracking-[0.2em] text-rock/60 uppercase md:text-xs">
            {live && <span aria-hidden className="lb-blink inline-block size-1.5 bg-lichen" />}
            <span>
              {kicker}
              {closesAtMs !== null && (
                <span className="md:hidden">
                  {' '}
                  · closes in <ClosesIn to={closesAtMs} short />
                </span>
              )}
            </span>
          </p>
          <h1 className="font-serif text-[46px] leading-none font-normal tracking-[-0.02em] md:text-[64px] min-[1136px]:text-[clamp(64px,5.3vw,76px)] min-[1136px]:leading-[0.98]">
            {title} <br className="hidden min-[1136px]:block" />
            leaderboard
          </h1>
          <p className="font-serif text-[22px] leading-[1.4] text-amber-200 italic md:text-[30px]">
            See where you rank.
          </p>
        </div>

        <div className="order-3 flex min-w-0 flex-col gap-4 md:gap-[22px] min-[1136px]:order-none min-[1136px]:col-start-1 min-[1136px]:row-start-2 min-[1136px]:pb-24">
          <p className="max-w-[420px] text-[15px] leading-[1.45] text-rock/70">{blurb}</p>
          <dl className="flex max-w-[460px] flex-wrap gap-px border border-outline bg-outline bg-clip-padding">
            {closesAtMs !== null && (
              <Tile label="Week closes in" className="hidden flex-[1_1_130px] md:block">
                <ClosesIn to={closesAtMs} />
              </Tile>
            )}
            <Tile label={totalLabel}>
              {total === undefined ? <Bone className="h-7 w-16" /> : total.toLocaleString('en-US')}
            </Tile>
            {stat && (
              <Tile
                label={stat.label}
                valueClassName={stat.tone === 'gain' ? 'text-lichen' : undefined}
              >
                {stat.value}
              </Tile>
            )}
          </dl>
        </div>

        <div className="order-2 min-w-0 empty:hidden min-[1136px]:order-none min-[1136px]:col-start-2 min-[1136px]:row-span-2 min-[1136px]:row-start-1 min-[1136px]:self-end">
          {children}
        </div>
      </div>
    </section>
  );
}
