/**
 * The toast shown once when the connected wallet comes back to a higher rank
 * than it last saw: who it passed (or how many places it climbed) and the old
 * and new rank. Reaching the top 10 gets its own wording.
 */
import { toast } from 'sonner';
import { shortAddress } from '@/features/points';
import type { Overtake } from '../model/overtake';
import { TintedAlien } from './Podium';

const rankText = (rank: number) => `#${rank.toLocaleString('en-US')}`;

export function showOvertakeToast({
  wallet,
  overtake,
  passed,
}: {
  wallet: string;
  overtake: Overtake;
  /** The wallet now directly below; named when the move was a single place. */
  passed?: string;
}) {
  const places = overtake.from - overtake.to;
  // On a phone the bottom of the screen holds the rank bar, so the toast goes up top.
  const phone = window.matchMedia('(max-width: 767px)').matches;

  toast.custom(
    () => (
      <div
        role="status"
        className="relative flex w-[22rem] max-w-[calc(100vw-2rem)] items-center gap-4 border border-rock/28 bg-surface py-4 pr-[18px] pl-[34px] font-sans text-rock shadow-2xl shadow-black/60"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-success" />
        <span aria-hidden className="lb-d75 absolute inset-y-0 left-1.5 w-1.5 text-success" />
        <span aria-hidden className="lb-d50 absolute inset-y-0 left-3 w-1.5 text-success" />
        <TintedAlien wallet={wallet} className="w-11 text-amber-200" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px]">
            {overtake.reachedTop10 ? (
              'Top 10 reached'
            ) : places > 1 ? (
              `You moved up ${places.toLocaleString('en-US')} places`
            ) : passed ? (
              <>
                You passed <span className="font-mono">{shortAddress(passed)}</span>
              </>
            ) : (
              'You moved up'
            )}
          </p>
          {overtake.reachedTop10 && (
            <p className="mt-0.5 text-[13px] text-rock/70">You're now in the top 10.</p>
          )}
          <p className="mt-1 font-mono text-[13px] text-rock/70 tabular-nums">
            <span className="sr-only">
              From rank {overtake.from.toLocaleString('en-US')} to rank{' '}
              {overtake.to.toLocaleString('en-US')}
            </span>
            <span aria-hidden>
              {rankText(overtake.from)} <span className="text-success">▲</span>{' '}
              <span className="text-amber-200">{rankText(overtake.to)}</span>
            </span>
          </p>
        </div>
      </div>
    ),
    {
      id: 'leaderboard-overtake',
      duration: 8000,
      position: phone ? 'top-center' : undefined,
      unstyled: true,
      style: { padding: 0, background: 'transparent', border: 'none' },
    }
  );
}
