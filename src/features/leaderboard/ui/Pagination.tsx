/** Where you are in the board ("Page 1 of 49 · 1,204 wallets") and the buttons to move. */
import { cn } from '@/shared/lib/utils';
import { points } from '@/features/points';

function PageButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'size-11 flex-none border border-rock/28 font-mono text-rock transition-colors duration-150 enabled:hover:border-rock/50',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
        'disabled:cursor-not-allowed disabled:border-rock/20 disabled:text-rock/40'
      )}
    >
      {children}
    </button>
  );
}

const WALLETS: [string, string] = ['wallet', 'wallets'];

export function Pagination({
  page,
  pages,
  total,
  unit = WALLETS,
  onPage,
}: {
  /** The page being shown, from 1. */
  page: number;
  pages: number;
  /** How many are on the board. */
  total: number;
  /** What they are called, one and many: wallets, or traders on a trading board. */
  unit?: [one: string, many: string];
  onPage: (page: number) => void;
}) {
  const first = page <= 1;
  const last = page >= pages;
  return (
    <nav
      aria-label="Leaderboard pages"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-[13px] text-rock/60">
        Page <span className="font-mono text-rock tabular-nums">{points(page)}</span> of{' '}
        <span className="font-mono tabular-nums">{points(pages)}</span> ·{' '}
        <span className="font-mono tabular-nums">{points(total)}</span>{' '}
        {total === 1 ? unit[0] : unit[1]}
      </p>
      <div className="flex gap-2">
        <PageButton label="First page" onClick={() => onPage(1)} disabled={first}>
          «
        </PageButton>
        <PageButton label="Previous page" onClick={() => onPage(page - 1)} disabled={first}>
          ‹
        </PageButton>
        <PageButton label="Next page" onClick={() => onPage(page + 1)} disabled={last}>
          ›
        </PageButton>
        <PageButton label="Last page" onClick={() => onPage(pages)} disabled={last}>
          »
        </PageButton>
      </div>
    </nav>
  );
}
