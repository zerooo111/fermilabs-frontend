/**
 * Quick multi-order palette (⌘K / Ctrl+K).
 *
 * One line of text becomes a basket of market orders: "long 2 SOL, short 0.5
 * BTC, l 1,000 JLP". Parsing is live, so every leg shows its size, its market
 * and its notional — or why it does not resolve — before Enter hands the
 * basket to the quick ticket.
 */
import { useMemo, useRef } from 'react';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import { useShortcut } from '@ui-sdk/react/shortcuts';
import { Lightning, MagnifyingGlass, XCircle } from '@phosphor-icons/react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';

import { cn } from '@/lib/utils';
import { dialogMotion, dialogSurface, popupBackdrop, popupReset } from '@/shared/ui/popup';
import { TokenLogo } from '@/shared/ui/token-logo';
import { favoriteMarketIdsAtom } from '@/features/market-selector/model/favorites';
import { MAX_BASKET_LEGS, parseQuickOrder } from '../model/parse';
import {
  QUICK_ORDER_SHORTCUT,
  quickOrderBasketAtom,
  quickOrderInputAtom,
  quickOrderRecentBasesAtom,
  quickOrderStageAtom,
} from '../model/atoms';
import { useQuickOrderMarkets } from '../model/useQuickOrderMarkets';
import { QuickTicket } from './QuickTicket';

const usd = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="border border-outline px-1.5 font-mono text-[10px] leading-4 text-rock/70">
      {children}
    </kbd>
  );
}

/** True when keystrokes belong to whatever the user is typing in. */
function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

export function QuickOrderPalette() {
  const [stage, setStage] = useAtom(quickOrderStageAtom);
  const [input, setInput] = useAtom(quickOrderInputAtom);
  const setBasket = useSetAtom(quickOrderBasketAtom);
  const favorites = useAtomValue(favoriteMarketIdsAtom);
  const recentBases = useAtomValue(quickOrderRecentBasesAtom);

  const markets = useQuickOrderMarkets(stage !== 'closed');
  const parsed = useMemo(() => parseQuickOrder(input, markets), [input, markets]);
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // ⌘K / Ctrl+K opens the palette and closes it again. Opening is a page
  // shortcut: it pauses under any modal, and stays out of the way while the
  // user is typing somewhere else. Closing belongs to the palette, so it runs
  // from the command line itself. (The quick ticket registers its own.)
  useShortcut(QUICK_ORDER_SHORTCUT, () => setStage('palette'), {
    when: () => stage === 'closed' && !isTyping(),
    description: 'Quick multi-order',
  });
  useShortcut(QUICK_ORDER_SHORTCUT, () => setStage('closed'), {
    layer: contentRef,
    description: 'Close quick multi-order',
  });

  const review = () => {
    if (!parsed.valid) return;
    setBasket(parsed.legs.flatMap(l => (l.ok ? [l.leg] : [])));
    setStage('ticket');
  };

  const hintBases = useMemo(() => {
    const favoured = markets.filter(m => favorites.includes(m.id)).map(m => m.base);
    const recent = recentBases.filter(b => markets.some(m => m.base === b));
    const rest = markets.map(m => m.base);
    return [...new Set([...favoured, ...recent, ...rest])].slice(0, 8);
  }, [markets, favorites, recentBases]);

  return (
    <>
      <Dialog
        open={stage === 'palette'}
        onOpenChange={next => setStage(next ? 'palette' : 'closed')}
      >
        <DialogBackdrop className={popupBackdrop} />
        {/* Focus opens on the command line; a command kept from last time is
            selected, so typing replaces it. Handing over to the ticket leaves
            focus to the ticket instead of sending it back to the page. */}
        <DialogContent
          ref={contentRef}
          initialFocus={() => inputRef.current}
          finalFocus={stage === 'ticket' ? 'none' : undefined}
          className={cn(
            popupReset,
            dialogSurface,
            dialogMotion,
            'fixed top-[14vh] left-1/2 flex w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 flex-col outline-none'
          )}
        >
          <DialogTitle className="sr-only">Quick multi-order</DialogTitle>

          {/* Command line */}
          <div className="flex items-center gap-3 border-b border-outline px-4">
            <MagnifyingGlass size={16} className="shrink-0 text-rock/50" />
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  review();
                }
              }}
              placeholder="long 2 SOL, short 0.5 BTC"
              aria-label="Quick order command"
              spellCheck={false}
              autoComplete="off"
              className="h-12 w-full bg-transparent font-mono text-base text-rock outline-none placeholder:font-sans placeholder:text-rock/40"
            />
            <DialogClose
              aria-label="Close"
              className="border border-outline px-1.5 font-mono text-[10px] leading-4 text-rock/60 transition-colors hover:border-rock/40 hover:text-rock focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
            >
              Esc
            </DialogClose>
          </div>

          {/* Live parse */}
          {parsed.legs.length > 0 ? (
            <ol className="flex flex-col divide-y divide-outline/60">
              {parsed.legs.map((leg, i) => {
                if (!leg.ok) {
                  return (
                    <li
                      key={`${i}-${leg.raw}`}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm"
                    >
                      <XCircle size={16} className="shrink-0 text-danger" />
                      <span className="font-mono text-rock/50">{leg.raw}</span>
                      <span className="ml-auto text-right text-xs text-danger">{leg.error}</span>
                    </li>
                  );
                }
                const info = markets.find(m => m.id === leg.leg.market.id);
                const notional = info?.markPrice ? info.markPrice * leg.leg.size : null;
                return (
                  <li
                    key={`${i}-${leg.raw}`}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm"
                  >
                    <TokenLogo symbol={leg.leg.market.base} size={18} />
                    <span
                      className={cn(
                        'w-12 font-medium',
                        leg.leg.side === 'Buy' ? 'text-success' : 'text-danger'
                      )}
                    >
                      {leg.leg.side === 'Buy' ? 'Long' : 'Short'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {leg.leg.size.toLocaleString('en-US')}
                    </span>
                    <span className="text-rock/70">{leg.leg.market.base}</span>
                    <span className="ml-auto font-mono text-sm tabular-nums text-rock/60">
                      {notional === null ? 'no mark price' : `≈ ${usd(notional)}`}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="flex flex-col gap-2 px-4 py-5 text-xs text-rock/50">
              <p>
                Type one order per comma: <span className="font-mono text-rock/70">side</span>{' '}
                <span className="font-mono text-rock/70">size</span>{' '}
                <span className="font-mono text-rock/70">market</span> — up to {MAX_BASKET_LEGS} of
                them.
              </p>
              <p className="font-mono text-rock/40">long 2 SOL, short 0.5 BTC, l 100 JLP</p>
              {hintBases.length > 0 && (
                <p className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-rock/40">Markets</span>
                  {hintBases.map(base => (
                    <button
                      key={base}
                      type="button"
                      onClick={() => {
                        setInput(prev => `${prev.trim() ? `${prev}, ` : ''}long 1 ${base}`);
                        inputRef.current?.focus();
                      }}
                      className="border border-outline px-1.5 py-0.5 font-mono text-[11px] text-rock/70 transition-colors hover:border-rock/40 hover:text-rock"
                    >
                      {base}
                    </button>
                  ))}
                </p>
              )}
            </div>
          )}

          {parsed.error && (
            <p className="flex items-center gap-1.5 border-t border-outline px-4 py-2.5 text-xs text-danger">
              <XCircle size={14} /> {parsed.error}
            </p>
          )}

          {/* Shortcuts */}
          <div className="flex items-center gap-4 border-t border-outline px-4 py-2 text-[11px] text-rock/50">
            <span className="flex items-center gap-1.5">
              <Kbd>Enter</Kbd> Review
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Esc</Kbd> Close
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <Lightning size={12} />
              {parsed.legs.length === 0
                ? 'Market orders · IOC'
                : `${parsed.legs.filter(l => l.ok).length} of ${parsed.legs.length} ready`}
            </span>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mounted only while reviewing, so its pre-flight hooks stay idle */}
      {stage === 'ticket' && <QuickTicket markets={markets} />}
    </>
  );
}
