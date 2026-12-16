/**
 * Market selector
 * Trigger in the chart header that opens a searchable market table with
 * live stats, favourites and keyboard control (⌘/ open, ↑↓ Home End move,
 * Enter pick, ⌘S favourite, Esc close). On small touch screens it opens as a
 * bottom sheet.
 *
 * The list is a UI SDK Command rendered as table rows: focus stays in the
 * search field, which points at the highlighted row (aria-activedescendant),
 * and the pointer and the keys share that one highlight. We keep our own
 * filter and sort (`filter={false}`).
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import { createCommandController } from '@ui-sdk/react/command';
import { useShortcut, useShortcutHint } from '@ui-sdk/react/shortcuts';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { useAtom, useAtomValue } from 'jotai';
import { CaretDown, CaretUp, MagnifyingGlass, Star } from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  marketListing,
  marketNameToSlug,
  marketsAtom,
  MarketKind,
  useMarketTradingStates,
} from '@/entities/market';
import { useMarketSummaries, type MarketSummary } from '../model/useMarketSummaries';
import { favoriteMarketIdsAtom } from '../model/favorites';
import { TokenLogo } from '@/shared/ui/token-logo';
import {
  dialogCentre,
  dialogMotion,
  dialogSurface,
  popupBackdrop,
  popupReset,
  sheetLayout,
} from '@/shared/ui/popup';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import { Sparkline } from './Sparkline';

interface MarketSelectorProps {
  selectedMarketId: string | null;
  onMarketSelect: (marketId: string) => void;
  isLoading: boolean;
  marketKind?: MarketKind; // Optional filter for market type
}

type Tab = 'all' | 'favorites';
type SortKey =
  | 'symbol'
  | 'markPrice'
  | 'change24hPct'
  | 'funding24h'
  | 'volume24hUsd'
  | 'openInterestUsd';

// The market column takes the spare width. Number columns hold a minimum, so
// they sit still while values load in and tick.
const COLUMNS: Array<{ key: SortKey; label: string; className: string }> = [
  { key: 'symbol', label: 'Market', className: 'w-full text-left' },
  {
    key: 'markPrice',
    label: 'Last price',
    className: 'min-w-[5.75rem] text-right sm:min-w-[6.25rem]',
  },
  {
    key: 'change24hPct',
    label: '24h change',
    className: 'min-w-[4.875rem] text-right sm:min-w-[5.375rem] lg:min-w-[11.125rem]',
  },
  {
    key: 'funding24h',
    label: '24h funding',
    className: 'min-w-[5.75rem] text-right hidden md:table-cell',
  },
  {
    key: 'volume24hUsd',
    label: '24h volume',
    className: 'min-w-[6.25rem] text-right hidden sm:table-cell',
  },
  {
    key: 'openInterestUsd',
    label: 'Open interest',
    className: 'min-w-24 text-right hidden md:table-cell',
  },
];

function fmtPrice(value: number | null): string {
  if (value === null) return '—';
  const abs = Math.abs(value);
  const digits = abs >= 10 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 5 : 8;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtUsd(value: number | null): string {
  if (value === null) return '—';
  return `$${value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 })}`;
}

function fmtSigned(value: number, text: string): string {
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${text}`;
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="border border-outline px-1.5 font-mono text-[10px] leading-4 text-rock/70">
      {children}
    </kbd>
  );
}

const FAVORITE_STAR = 'data-favorite-star';

/** A press on a row's star toggles the favourite; it must not also pick the market. */
function onRowSelect(event: Event) {
  if (event.target instanceof Element && event.target.closest(`[${FAVORITE_STAR}]`)) {
    event.preventDefault();
  }
}

/** Centred dialog on desktop, bottom sheet on small touch screens. */
const CONTENT_CLASS = cn(
  popupReset,
  dialogSurface,
  dialogCentre,
  dialogMotion,
  sheetLayout,
  'flex flex-col outline-none data-[presentation=dialog]:w-[min(60rem,calc(100vw-2rem))]'
);

function MarketSelectorBase({
  selectedMarketId,
  onMarketSelect,
  isLoading,
  marketKind,
}: MarketSelectorProps) {
  const allMarkets = useAtomValue(marketsAtom);
  const markets = useMemo(
    () => (marketKind ? allMarkets.filter(m => m.kind === marketKind) : allMarkets),
    [allMarkets, marketKind]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: 'volume24hUsd',
    desc: true,
  });
  const [favorites, setFavorites] = useAtom(favoriteMarketIdsAtom);
  // Listed but not launched yet (on-chain intake paused + reduce-only).
  const tradingStates = useMarketTradingStates();
  const isOpeningSoon = useCallback(
    (id: string) => tradingStates[id]?.status === 'dark',
    [tradingStates]
  );
  // Reads and moves the list's highlight without re-rendering on every hover.
  const [list] = useState(() => createCommandController());
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { summaries, isLoading: statsLoading } = useMarketSummaries(markets, open);
  const selected = summaries.find(s => s.id === selectedMarketId);
  const disabled = isLoading || markets.length === 0;

  const rows = useMemo(() => {
    const q = query.trim().toUpperCase();
    const filtered = summaries.filter(
      s =>
        (tab === 'all' || favorites.includes(s.id)) &&
        (!q ||
          s.symbol.includes(q) ||
          s.base.includes(q) ||
          // "nvidia", "sk hynix", "000660"
          (s.displayName && s.displayName.toUpperCase().includes(q)) ||
          (s.displaySubtitle && s.displaySubtitle.toUpperCase().includes(q)))
    );
    const dir = sort.desc ? -1 : 1;
    return filtered.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * dir;
      // Missing values always sink to the bottom
      if (av === null) return 1;
      if (bv === null) return -1;
      return ((av as number) - (bv as number)) * dir;
    });
  }, [summaries, query, tab, favorites, sort]);

  // Put the highlight back on the first row whenever the list changes shape.
  // Typing does this inside the Command; tab and sort changes happen outside it.
  const firstRowId = rows[0]?.id ?? null;
  const firstRowRef = useRef(firstRowId);
  firstRowRef.current = firstRowId;
  useEffect(() => {
    list.setValue(firstRowRef.current);
  }, [list, tab, sort]);

  const toggleFavorite = useCallback(
    (id: string) =>
      setFavorites(prev => (prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id])),
    [setFavorites]
  );

  const handleOpenChange = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  }, []);

  const pick = useCallback(
    (id: string) => {
      if (isOpeningSoon(id)) return;
      onMarketSelect(id);
      handleOpenChange(false);
    },
    [onMarketSelect, handleOpenChange, isOpeningSoon]
  );

  // ⌘/ opens the selector from anywhere on the page, and closes it again from
  // inside. ⌘K belongs to the quick-order palette (features/quick-order). Page
  // shortcuts pause under modals, so the closing one belongs to this dialog.
  useShortcut(open ? null : 'mod+/', () => setOpen(true), {
    when: () => !disabled,
    description: 'Select market',
  });
  useShortcut(open ? 'mod+/' : null, () => handleOpenChange(false), {
    layer: contentRef,
    description: 'Close market selector',
  });
  // ⌘S stars the highlighted market while the selector is open.
  useShortcut(
    open ? 'mod+s' : null,
    () => {
      const id = list.getValue();
      if (id) toggleFavorite(id);
    },
    { layer: contentRef, when: () => list.getValue() != null, description: 'Favourite market' }
  );
  const openHint = useShortcutHint('mod+/');
  const favoriteHint = useShortcutHint('mod+s');

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The Command clears the query on Escape first; one press should close.
    if (e.key === 'Escape') {
      e.preventDefault();
      handleOpenChange(false);
      return;
    }
    // The Command leaves Home and End to the caret. With nothing typed there is
    // no caret to move, so they jump to the first and last market instead.
    if ((e.key === 'Home' || e.key === 'End') && !query && rows.length > 0) {
      e.preventDefault();
      list.setValue(e.key === 'Home' ? rows[0].id : rows[rows.length - 1].id);
    }
  };

  const onSort = (key: SortKey) =>
    setSort(prev => ({ key, desc: prev.key === key ? !prev.desc : key !== 'symbol' }));

  // Show just the base ("SOL"); every listed market is a perp, so the suffix adds nothing.
  const selectedName = markets.find(m => m.uuid === selectedMarketId)?.name;
  const triggerLabel =
    selected?.base ?? (selectedName && marketNameToSlug(selectedName).split(/[-/]/)[0]);
  const triggerListing = marketListing(selectedName);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} presentation="auto">
      <DialogTrigger
        disabled={disabled}
        aria-label="Select market"
        aria-keyshortcuts={openHint.ariaKeyshortcuts}
        className="flex h-10 items-center gap-2 px-3 text-rock transition-colors hover:bg-rock/5 disabled:opacity-50 data-open:bg-rock/5 focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-amber-200"
      >
        {isLoading ? (
          <span className="flex items-center gap-2 text-sm text-rock/60">
            <Loader2 className="size-4 animate-spin" />
            Loading
          </span>
        ) : (
          <>
            {triggerLabel && <TokenLogo symbol={triggerLabel} size={20} />}
            <span className="text-lg font-medium whitespace-nowrap">
              {triggerLabel ?? 'Select market'}
            </span>
            {triggerListing && (
              <span
                className="hidden max-w-40 truncate text-sm whitespace-nowrap text-rock/60 sm:inline"
                title={
                  triggerListing.subtitle
                    ? `${triggerListing.displayName} · ${triggerListing.subtitle}`
                    : triggerListing.displayName
                }
              >
                {triggerListing.displayName}
              </span>
            )}
            {selected && (
              <span className="border border-outline px-1 font-mono text-xs leading-4 text-rock/80">
                {selected.maxLeverage}×
              </span>
            )}
            {open ? (
              <CaretUp size={12} className="text-rock/60" />
            ) : (
              <CaretDown size={12} className="text-rock/60" />
            )}
          </>
        )}
      </DialogTrigger>

      <DialogBackdrop className={popupBackdrop} />
      <DialogContent
        ref={contentRef}
        initialFocus={() => inputRef.current}
        className={CONTENT_CLASS}
      >
        <DialogTitle className="sr-only">Select market</DialogTitle>

        <Command
          controller={list}
          filter={false}
          query={query}
          onQueryChange={setQuery}
          onAction={pick}
          className="min-h-0 flex-1"
        >
          {/* Search */}
          <div className="flex items-center gap-3 border-b border-outline px-4">
            <MagnifyingGlass size={16} className="shrink-0 text-rock/50" />
            <CommandInput
              ref={inputRef}
              onKeyDown={onSearchKeyDown}
              placeholder="Search markets"
              aria-label="Search markets"
              className="h-12 text-base"
            />
            <DialogClose
              aria-label="Close"
              className="border border-outline px-1.5 font-mono text-[10px] leading-4 text-rock/60 transition-colors hover:border-rock/40 hover:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
            >
              Esc
            </DialogClose>
          </div>

          <Tabs<Tab>
            value={tab}
            onValueChange={next => next && setTab(next)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TabsList
              aria-label="Market lists"
              className="flex items-end gap-1 border-b border-outline px-3 pt-2"
            >
              {(['all', 'favorites'] as const).map(t => (
                <TabsTab
                  key={t}
                  value={t}
                  className="-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 pb-2 text-sm leading-5 text-rock/50 capitalize transition-colors first:pl-0 hover:text-rock data-selected:border-rock data-selected:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
                >
                  {t}
                  {t === 'favorites' && favorites.length > 0 && (
                    <span className="font-mono text-[11px] text-rock/50">{favorites.length}</span>
                  )}
                </TabsTab>
              ))}
            </TabsList>

            {/* One panel, for whichever tab is selected: both tabs filter the same list. */}
            <TabsPanel
              value={tab}
              className="max-h-[min(30rem,60vh)] min-h-0 overflow-y-auto outline-none"
            >
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-background">
                  <tr className="text-xs text-rock/50">
                    {COLUMNS.map((col, i) => (
                      <th
                        key={col.key}
                        scope="col"
                        aria-sort={
                          sort.key === col.key
                            ? sort.desc
                              ? 'descending'
                              : 'ascending'
                            : undefined
                        }
                        className={cn(
                          'h-8 px-2 font-normal whitespace-nowrap sm:px-3',
                          col.className
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSort(col.key)}
                          className={cn(
                            'inline-flex items-center gap-1 transition-colors hover:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
                            i === 0 && 'pl-6',
                            sort.key === col.key && 'text-rock'
                          )}
                        >
                          {col.label}
                          {sort.key === col.key &&
                            (sort.desc ? <CaretDown size={10} /> : <CaretUp size={10} />)}
                        </button>
                      </th>
                    ))}
                    <th
                      scope="col"
                      className="hidden h-8 min-w-[6.5rem] px-3 text-right font-normal lg:table-cell"
                    >
                      24h trend
                    </th>
                  </tr>
                </thead>
                <CommandList aria-label="Markets" render={<tbody />}>
                  {/* Until the stats arrive the order is not known. Placeholders
                      hold the rows' space, so nothing jumps or reorders after. */}
                  {statsLoading
                    ? rows.map(row => <PlaceholderRow key={row.id} />)
                    : rows.map(row => (
                        <MarketRow
                          key={row.id}
                          row={row}
                          current={row.id === selectedMarketId}
                          openingSoon={isOpeningSoon(row.id)}
                          favorite={favorites.includes(row.id)}
                          onToggleFavorite={toggleFavorite}
                        />
                      ))}
                </CommandList>
              </table>

              {/* Always in the page as a live region; it holds text only while nothing matches. */}
              <CommandEmpty className="py-10 text-sm text-rock/50">
                {rows.length > 0
                  ? null
                  : tab === 'favorites' && !query
                    ? 'No favourites yet. Star a market to pin it here.'
                    : `No markets match “${query}”.`}
              </CommandEmpty>
            </TabsPanel>
          </Tabs>
        </Command>

        {/* Shortcuts */}
        <div className="hidden items-center gap-4 border-t border-outline px-3 py-2 text-[11px] text-rock/50 md:flex">
          <span className="flex items-center gap-1.5">
            <Kbd>{openHint.text}</Kbd> Open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↑↓</Kbd> Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Enter</Kbd> Select
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>{favoriteHint.text}</Kbd> Favourite
          </span>
          <span className="ml-auto font-mono">
            {rows.length} of {summaries.length} markets
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Stands in for a market while the first stats load. Same height as a row. */
function PlaceholderRow() {
  return (
    <tr aria-hidden className="h-12">
      <td colSpan={COLUMNS.length + 1} className="px-2 sm:px-3">
        <div className="flex animate-pulse items-center gap-2">
          <span className="ml-[22px] size-5 rounded-full bg-rock/10" />
          <span className="h-3 w-24 bg-rock/10" />
          <span className="ml-auto h-3 w-16 bg-rock/10" />
        </div>
      </td>
    </tr>
  );
}

interface MarketRowProps {
  row: MarketSummary;
  current: boolean;
  /** Listed, not launched: shown but not selectable. */
  openingSoon: boolean;
  favorite: boolean;
  onToggleFavorite: (id: string) => void;
}

/** One market. The Command draws the highlight (`data-highlighted`), so hover re-renders nothing. */
const MarketRow = memo(function MarketRow({
  row,
  current,
  openingSoon,
  favorite,
  onToggleFavorite,
}: MarketRowProps) {
  const change = row.change24h;
  const changeTone =
    change === null || change === 0 ? 'text-rock/70' : change > 0 ? 'text-success' : 'text-danger';

  return (
    <CommandItem
      value={row.id}
      label={row.base}
      onSelect={onRowSelect}
      disabled={openingSoon}
      render={<tr />}
      className="h-12 transition-colors data-highlighted:bg-rock/5"
    >
      <td className="px-2 sm:px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            {...{ [FAVORITE_STAR]: '' }}
            aria-label={
              favorite ? `Remove ${row.symbol} from favourites` : `Add ${row.symbol} to favourites`
            }
            aria-pressed={favorite}
            onClick={() => onToggleFavorite(row.id)}
            className={cn(
              'transition-colors focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
              favorite ? 'text-amber-200' : 'text-rock/30 hover:text-rock/70'
            )}
          >
            <Star size={14} weight={favorite ? 'fill' : 'regular'} />
          </button>
          <TokenLogo symbol={row.base} size={20} />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'font-medium whitespace-nowrap',
                  current ? 'text-amber-200' : 'text-rock'
                )}
              >
                {row.base}
              </span>
              <span className="hidden border border-outline px-1 font-mono text-[11px] leading-4 text-rock/70 sm:inline">
                {row.maxLeverage}×
              </span>
            </div>
            {/* Status and full name on their own line. `w-0 min-w-full` keeps the
                line out of the column's width: long text is cut short, it never
                widens the table. */}
            {(openingSoon || row.displayName) && (
              <div
                className="w-0 min-w-full truncate text-xs leading-4 text-rock/50"
                title={
                  [row.displayName, row.displaySubtitle].filter(Boolean).join(' · ') || undefined
                }
              >
                {openingSoon && <span className="text-amber-200">Opening soon</span>}
                {openingSoon && row.displayName && ' · '}
                {row.displayName}
                {row.displaySubtitle && (
                  <span className="text-rock/40"> · {row.displaySubtitle}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </td>
      <td className="px-2 text-right font-mono whitespace-nowrap sm:px-3">
        {fmtPrice(row.markPrice)}
      </td>
      <td className={cn('px-2 text-right font-mono whitespace-nowrap sm:px-3', changeTone)}>
        {change === null || row.change24hPct === null ? (
          '—'
        ) : (
          <>
            {/* "+24.40 (+0.91%)"; just the percent on narrow screens */}
            <span className="hidden lg:inline">
              {fmtSigned(change, fmtPrice(Math.abs(change)))} (
            </span>
            {fmtSigned(change, `${Math.abs(row.change24hPct).toFixed(2)}%`)}
            <span className="hidden lg:inline">)</span>
          </>
        )}
      </td>
      <td className="hidden px-3 text-right font-mono whitespace-nowrap text-rock/80 md:table-cell">
        {row.funding24h === null ? '—' : `${row.funding24h.toFixed(4)}%`}
      </td>
      <td className="hidden px-3 text-right font-mono whitespace-nowrap text-rock/80 sm:table-cell">
        {fmtUsd(row.volume24hUsd)}
      </td>
      <td className="hidden px-3 text-right font-mono whitespace-nowrap text-rock/80 md:table-cell">
        {fmtUsd(row.openInterestUsd)}
      </td>
      <td className="hidden px-3 lg:table-cell">
        <div className="flex justify-end">
          <Sparkline values={row.sparkline} positive={(change ?? 0) >= 0} />
        </div>
      </td>
    </CommandItem>
  );
});

export const MarketSelector = memo(MarketSelectorBase);
