/**
 * The header of the board's card: what it ranks by (`lead`), the period
 * tabs, "Find a wallet" and "Jump to me" on one row, then the source pills
 * (points only) on a row of their own. The page owns what is picked (it
 * lives in the URL); this draws it and reports the clicks.
 */
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import {
  CATEGORY_LABELS,
  isValidAddress,
  shortAddress,
  type PointsCategory,
} from '@/features/points';
import { SOURCES } from '../model/board';
import type { Period, PeriodId } from '../model/periods';
import { TAB, TAB_OFF, TAB_ON } from './tabs';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200';
const ON = 'border-amber-200 bg-amber-200 text-dark-forest';
const OFF = 'border-rock/20 text-rock/75 hover:border-rock/40 hover:text-rock';

// A row that scrolls sideways without a scrollbar. The padding (pulled back
// by the margin) leaves room for the focus ring, which the scroll box would
// otherwise cut off. The page sets `scrollbar-width` on everything, so these
// need `!` to win.
const SCROLL_ROW =
  '-m-1.5 overflow-x-auto p-1.5 [scrollbar-width:none]! [&::-webkit-scrollbar]:hidden!';

export function BoardControls({
  lead,
  periods,
  period,
  onPeriod,
  source,
  onSource,
  showSources = true,
  onFind,
  find,
  findStatus,
  canJump,
  onJump,
}: {
  /** Drawn first on the header row: the "rank by" tabs. */
  lead?: ReactNode;
  /** Season first, then weeks newest first. */
  periods: Period[];
  period: PeriodId;
  onPeriod: (id: PeriodId) => void;
  /** Null is "All sources". */
  source: PointsCategory | null;
  onSource: (s: PointsCategory | null) => void;
  /** Sources split points; a trading board has none. */
  showSources?: boolean;
  /** Called with a full address on submit, or null when the field is cleared. */
  onFind: (wallet: string | null) => void;
  /** The wallet being searched for. */
  find: string | null;
  findStatus: 'idle' | 'searching' | 'found' | 'missing' | 'error';
  /** The connected wallet is on this board. */
  canJump: boolean;
  onJump: () => void;
}) {
  const inputId = useId();
  const messageId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(find ?? '');
  const [invalid, setInvalid] = useState(false);

  // The field follows the searched wallet when it changes outside (a link, Back).
  const [shown, setShown] = useState(find);
  if (find !== shown) {
    setShown(find);
    setValue(find ?? '');
    setInvalid(false);
  }

  const clear = () => {
    setValue('');
    setInvalid(false);
    if (find !== null) onFind(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const address = value.trim();
    if (!address) return clear();
    if (!isValidAddress(address)) return setInvalid(true);
    setInvalid(false);
    setValue(address);
    onFind(address);
  };

  // Keep the picked period in view when the tabs scroll sideways.
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = tabs.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !on) return;
    const left = on.offsetLeft;
    const right = left + on.offsetWidth;
    if (left < box.scrollLeft) box.scrollLeft = left - 6;
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 6;
  }, [period, periods.length]);

  // A found wallet needs no message: the table highlights its row.
  const status = () => {
    if (!find) return null;
    if (findStatus === 'searching') return 'Looking…';
    if (findStatus === 'error') return "Couldn't look that wallet up. Try again.";
    if (findStatus !== 'missing') return null;
    return (
      <>
        <span className="font-mono text-rock">{shortAddress(find)}</span> isn't on this board.
      </>
    );
  };

  return (
    <div className="border-b border-outline">
      <div className="px-3 py-2.5 md:px-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          {lead}
          {lead && <span aria-hidden className="hidden h-5 w-px bg-outline md:block" />}
          <div
            ref={tabs}
            role="group"
            aria-label="Period"
            className={cn('relative flex max-w-[calc(100%+0.75rem)] min-w-0 gap-1', SCROLL_ROW)}
          >
            {periods.map(p => {
              const on = p.id === period;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPeriod(p.id)}
                  className={cn(TAB, on ? TAB_ON : TAB_OFF)}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="flex w-full gap-2 md:ml-auto md:w-auto">
            <form
              onSubmit={submit}
              noValidate
              className={cn(
                'flex h-11 min-w-0 flex-1 items-center gap-2 border pl-3 md:h-9 text-rock/60 transition-colors duration-150 md:flex-none',
                !value && 'pr-3',
                invalid
                  ? 'border-danger'
                  : 'border-rock/20 focus-within:border-amber-200 hover:border-rock/40 focus-within:hover:border-amber-200'
              )}
            >
              <Search aria-hidden className="size-3.5 flex-none" />
              <label htmlFor={inputId} className="sr-only">
                Find a wallet
              </label>
              <input
                ref={input}
                id={inputId}
                type="text"
                value={value}
                onChange={e => {
                  setValue(e.target.value);
                  setInvalid(false);
                  if (!e.target.value && find !== null) onFind(null);
                }}
                placeholder="Find a wallet"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                aria-invalid={invalid}
                aria-describedby={invalid ? messageId : undefined}
                // 16px on a phone, or iOS zooms the page when the field is focused.
                className={cn(
                  'h-full min-w-0 flex-1 bg-transparent font-mono text-base text-rock caret-amber-200 placeholder:text-rock/50 md:flex-none md:text-[13px]',
                  value ? 'md:w-[118px]' : 'md:w-[150px]'
                )}
                // The border is the focus state, so the field drops the page's outline.
                style={{ outline: 'none' }}
              />
              {value && (
                <button
                  type="button"
                  aria-label="Clear the wallet search"
                  onClick={() => {
                    clear();
                    input.current?.focus();
                  }}
                  className={cn(
                    'flex size-11 flex-none items-center md:size-9 justify-center text-rock/60 transition-colors duration-150 hover:text-rock focus-visible:-outline-offset-4!',
                    FOCUS
                  )}
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              )}
            </form>
            <button
              type="button"
              onClick={onJump}
              disabled={!canJump}
              className={cn(
                'h-11 flex-none border border-rock/28 px-3.5 text-sm md:h-9 text-rock transition-colors duration-150 enabled:hover:border-rock/50 disabled:cursor-not-allowed disabled:opacity-40',
                FOCUS
              )}
            >
              Jump to me
            </button>
          </div>
        </div>

        {/* Always in the page so a screen reader hears the message arrive. */}
        <div aria-live="polite" className="mt-2 text-[13px] text-rock/65 empty:mt-0 md:text-right">
          {invalid ? (
            <span id={messageId} className="text-danger">
              Enter a full wallet address.
            </span>
          ) : (
            status()
          )}
        </div>
      </div>

      {showSources && (
        <div
          role="group"
          aria-label="Source"
          className={cn(
            'flex gap-2 border-t border-outline px-3 py-2.5 md:m-0 md:flex-wrap md:overflow-visible md:px-4',
            SCROLL_ROW
          )}
        >
          {[null, ...SOURCES].map(s => (
            <button
              key={s ?? 'all'}
              type="button"
              aria-pressed={s === source}
              onClick={() => onSource(s)}
              className={cn(
                'h-11 flex-none border px-3 text-[13px] whitespace-nowrap transition-colors duration-150 md:h-8',
                FOCUS,
                s === source ? ON : OFF
              )}
            >
              {s === null ? 'All sources' : CATEGORY_LABELS[s]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
