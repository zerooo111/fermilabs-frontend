/**
 * Trade ticket: the compact order form used on /perps.
 *
 * Laid out the way traders expect: pick a side, pick market or limit, enter
 * size (or drag the margin slider), one button. Details that matter only sometimes (slippage, TP/SL) stay folded
 * until asked for, and the summary is a short list under the button.
 */
import { useId, useMemo, useState } from 'react';
import { NumericFormat } from 'react-number-format';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import { CaretDown, CircleNotch, Warning, XCircle } from '@phosphor-icons/react';

import { cn } from '@/lib/utils';
import { Checkbox } from '@/shared/ui/checkbox';
import { TabActive, TabHover, TabLabel, TabStrip, useTabStripItem } from '@/shared/ui/tab-strip';
import { calculatePerpMargin } from '@/shared/lib/margin-calculator';
import { typeInto } from '@/shared/ui/number-input/step';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { HealthBar } from '@/shared/ui/health-bar';
import { OneClickToggle, useOneClick } from '@/features/one-click';
import { TriggerFacts } from '@/features/trigger-orders/ui/TriggerFacts';
import { useTriggerOrdersEnabled } from '@/features/trigger-orders/model/useTriggerOrders';
import { usePositions } from '@/shared/hooks/usePositions';
import { accountHealthPct, healthTone } from '@/shared/lib/account-health';
import { IntakeBlockedNotice } from '@/features/market-status';
import type { OrderSide } from '@/features/order-placement/lib/PerpLimitOrderIntent';
import {
  marketBaseDecimals,
  marketQuoteDecimals,
  safeParseFloat,
  useOrderForm,
} from '@/features/order-placement/lib/useOrderForm';
import { maxOrderSize } from '@/features/order-placement/lib/maxOrderSize';
import {
  priceTick,
  sizeTick,
  sliderStep,
  stepFieldValue,
} from '@/features/order-placement/lib/ticks';
import { useOrderEntryRules } from '@/features/order-placement/lib/useOrderEntryRules';

const FEE_RATE = '0.01%';
const SLIPPAGE_PRESETS = ['0.1', '0.25', '0.5', '1'];
// The slippage setting is a worst case; a fill rarely costs more than this, and
// taking a 1% setting at face value would cut the largest order at 20x by 18%.
const TYPICAL_SLIPPAGE = 0.0025;
const MARGIN_TICKS = [0, 25, 50, 75, 100];
const MARGIN_PRESETS = [25, 50, 75, 100];

// One cell of a strip is one tab stop, so its focus mark is a hairline inside the cell.
const CELL_FOCUS =
  'focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-amber-200';

const fmt = (n: number, digits = 2) =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Simulator reason codes → what the trader should do about them. Both margin
// codes mean the same thing to a trader, so they share a message.
const SIM_REASON_MESSAGES: Record<string, string> = {
  insufficient_init_margin: 'Not enough margin for this size. Lower the size or add funds.',
  insufficient_maint_margin: 'Not enough margin for this size. Lower the size or add funds.',
};

// Unknown codes still read as a sentence: "some_code" → "Some code"
const describeSimReason = (code: string) =>
  SIM_REASON_MESSAGES[code] ?? code.charAt(0).toUpperCase() + code.slice(1).replace(/_/g, ' ');

const describeSimReasons = (codes: string[]) => [...new Set(codes.map(describeSimReason))];

function Field({
  label,
  value,
  onChange,
  unit,
  decimals,
  action,
  id,
  invalid = false,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  decimals: number;
  action?: React.ReactNode;
  id: string;
  invalid?: boolean;
  /** One tick. ArrowUp / ArrowDown move a value already in the field by it, Shift by ten; without it the arrows do nothing special. */
  step?: string | null;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex h-9 items-center gap-2 border bg-card px-3 transition-colors',
        invalid
          ? 'border-danger/70 focus-within:border-danger hover:border-danger'
          : 'border-outline focus-within:border-rock/60 hover:border-rock/40'
      )}
    >
      <span className="shrink-0 text-xs text-rock/50">{label}</span>
      <NumericFormat
        id={id}
        value={value}
        onValueChange={v => onChange(v.value || '')}
        onKeyDown={event => {
          // Stepped on the text, as integers, then written as typed text is,
          // which leaves the caret after the new number, not inside it
          const next = stepFieldValue(value, event, step, decimals);
          if (next === null) return;
          event.preventDefault();
          typeInto(event.currentTarget, next);
        }}
        decimalScale={decimals}
        allowNegative={false}
        thousandSeparator=","
        allowedDecimalSeparators={['.']}
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        aria-invalid={invalid || undefined}
        className="min-w-0 flex-1 bg-transparent text-right font-mono text-sm tabular-nums text-rock outline-none placeholder:text-rock/30"
      />
      {unit && <span className="shrink-0 text-xs text-rock/70">{unit}</span>}
      {action}
    </label>
  );
}

function Row({
  label,
  children,
  className,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-rock/50">{label}</span>
      <span className={cn('font-mono tabular-nums text-rock', className)}>{children}</span>
    </div>
  );
}

function TickSlider({
  label,
  valueText,
  value,
  min,
  max,
  ticks,
  onChange,
  disabled = false,
  ariaLabel,
  ariaValueText,
}: {
  label: string;
  valueText: React.ReactNode;
  value: number;
  min: number;
  max: number;
  ticks: number[];
  onChange: (value: number) => void;
  disabled?: boolean;
  ariaLabel: string;
  ariaValueText?: string;
}) {
  const at = (v: number) => (max > min ? (v - min) / (max - min) : 0);
  // The slider moves in whole steps; `value` follows the typed size and rarely is one
  const stepped = sliderStep(value, min, max);
  // The 14px thumb stays inside the rail: the control is padded by half a
  // thumb, so the thumb's centre runs from 7px to width - 7px, and the rail is
  // drawn behind at full width. Middle ticks sit on that path, end ticks flush
  // with the rail ends (inside the thumb when it rests there).
  const tickStyle = (v: number): React.CSSProperties =>
    v <= min
      ? { left: 0 }
      : v >= max
        ? { right: 0 }
        : { left: `calc(7px + (100% - 14px) * ${at(v)})`, transform: 'translateX(-50%)' };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-rock/50">{label}</span>
        <span className="font-mono tabular-nums text-rock/70">{valueText}</span>
      </div>
      <Slider<number>
        value={stepped}
        onValueChange={next => onChange(next)}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        format={ariaValueText === undefined ? undefined : () => ariaValueText}
        className="relative flex h-5 touch-none select-none items-center data-disabled:opacity-40"
      >
        <SliderControl className="relative flex h-5 grow items-center px-[7px]">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-outline"
          />
          <span aria-hidden className="pointer-events-none absolute inset-0">
            {ticks.map(t => (
              <span
                key={t}
                className={cn(
                  'absolute top-1/2 -mt-[3px] size-1.5 border',
                  stepped >= t ? 'border-rock bg-rock' : 'border-rock/40 bg-background'
                )}
                style={tickStyle(t)}
              />
            ))}
          </span>
          {/* The fill starts at the rail's edge, half a thumb before the track does */}
          <SliderTrack className="h-0.5 grow before:absolute before:inset-y-0 before:right-full before:w-[7px] before:bg-rock">
            <SliderIndicator className="bg-rock" />
            {/* Focus lands on the range input inside the thumb */}
            <SliderThumb
              aria-label={ariaLabel}
              className="block size-3.5 border-2 border-rock bg-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-rock/40"
            />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </div>
  );
}

/** Buy/Sell cell: hover pill plus a shared tinted fill that slides and recolours between sides. */
function SideItem({ value, active }: { value: OrderSide; active: boolean }) {
  const item = useTabStripItem(value);
  const buy = value === 'Buy';
  return (
    <SegmentedControlItem
      value={value}
      className={cn(
        'relative isolate h-8 text-sm transition-colors duration-200',
        'data-unchecked:text-rock/50 data-unchecked:hover:text-rock',
        buy ? 'data-checked:text-success' : 'data-checked:text-danger',
        CELL_FOCUS
      )}
      {...item.bind}
    >
      <TabHover show={item.isHovered && !active} stripId={item.stripId} />
      <TabActive
        show={active}
        stripId={item.stripId}
        className={cn(
          'inset-0 h-auto -z-10',
          buy
            ? 'bg-success/15 shadow-[inset_0_-2px_0_0_var(--color-success)]'
            : 'bg-danger/15 shadow-[inset_0_-2px_0_0_var(--color-danger)]'
        )}
      />
      <TabLabel>{buy ? 'Buy / Long' : 'Sell / Short'}</TabLabel>
    </SegmentedControlItem>
  );
}

function OrderTypeItem({ value }: { value: OrderType }) {
  const item = useTabStripItem(value);
  return (
    <SegmentedControlItem
      value={value}
      className={cn(
        'relative isolate -mb-px flex h-8 items-center px-3 text-xs tracking-[0.01em] capitalize transition-colors first:pl-0',
        'data-checked:text-rock data-unchecked:text-rock/50 data-unchecked:hover:text-rock',
        CELL_FOCUS
      )}
      {...item.bind}
    >
      <TabHover show={item.isHovered} stripId={item.stripId} />
      <TabActive show={item.isActive} stripId={item.stripId} />
      <TabLabel>{value}</TabLabel>
    </SegmentedControlItem>
  );
}

const SIDES = ['Buy', 'Sell'] as const satisfies readonly OrderSide[];
const ORDER_TYPES = ['market', 'limit'] as const;
type OrderType = (typeof ORDER_TYPES)[number];

/** `fluid`: let the parent (a dock pane) own the width instead of the fixed desktop column. */
export function TradeTicket({ fluid = false }: { fluid?: boolean } = {}) {
  const f = useOrderForm();
  const [side, setSide] = useState<OrderSide>('Buy');
  const isBuy = side === 'Buy';

  const market = f.selectedMarket;
  const baseDecimals = marketBaseDecimals(market);
  const quoteDecimals = marketQuoteDecimals(market);
  const base = market?.baseTokenName ?? '';
  const quote = market?.quoteTokenName ?? '';
  // Arrow-key steps for the fields: one price tick, one lot. Null (no stepping) if the market does not say
  const lotSizes = {
    baseDecimals,
    quoteDecimals,
    baseLotSize: market?.base_lot_size,
    quoteLotSize: market?.quote_lot_size,
  };
  const priceStep = priceTick(lotSizes);
  const sizeStep = sizeTick(lotSizes);
  const sltpId = useId();

  // Market orders price at mark; limit orders at the typed price. The backend
  // charges margin at the market max leverage, so the margin slider is the
  // share of free collateral committed at that leverage (100% is the largest
  // order the account can take, see maxOrderSize), and the leverage shown is
  // what results: order value / available.
  const maxLeverage = f.maxLeverage;
  const refPrice = f.isMarketOrder ? (f.markPrice ?? 0) : f.priceValue;
  const available = f.accountMetrics?.free_collateral_snapshot ?? 0;
  const { data: positions } = usePositions();
  const slippageRate = f.isMarketOrder ? safeParseFloat(f.formState.slippage, 0) / 100 : 0;
  const maxSize = maxOrderSize({
    marketId: market?.uuid ?? '',
    side,
    price: refPrice,
    freeCollateral: available,
    marketMaxLeverage: maxLeverage,
    equity: f.accountMetrics?.equity_snapshot ?? 0,
    accountMaxLeverage: f.accountMaxLeverage,
    positions: positions.map(p => ({
      marketId: p.market_id,
      base: Number(p.base_position) / 10 ** (p.base_decimals ?? 0),
      markPrice: Number(p.mark_price) / 10 ** (p.quote_decimals ?? 0),
    })),
    costRate: f.takerFeeRate + Math.min(slippageRate, TYPICAL_SLIPPAGE),
  });
  const percent = maxSize > 0 ? Math.min(100, (f.sizeValue / maxSize) * 100) : 0;
  const marginUsed = (available * percent) / 100;
  const orderValue = refPrice * f.sizeValue;
  const leverage = available > 0 && orderValue > 0 ? orderValue / available : null;
  const fmtLeverage = (l: number) => `${l < 10 ? l.toFixed(1) : Math.round(l)}×`;

  const setPercent = (p: number) => {
    const size = (maxSize * p) / 100;
    f.setFormState(prev => ({ ...prev, size: size > 0 ? size.toFixed(baseDecimals) : '' }));
  };

  const margin = useMemo(() => {
    if (!(refPrice > 0 && f.sizeValue > 0)) return null;
    try {
      const result = calculatePerpMargin({
        price: Math.floor(refPrice * 10 ** quoteDecimals),
        quantity: Math.floor(f.sizeValue * 10 ** baseDecimals),
        leverage: maxLeverage,
        marketInitialMarginBps: market?.perp_config?.initial_margin || 0,
      });
      return Number(result.requiredMargin) / 10 ** (baseDecimals + quoteDecimals);
    } catch {
      return null;
    }
  }, [
    refPrice,
    f.sizeValue,
    maxLeverage,
    quoteDecimals,
    baseDecimals,
    market?.perp_config?.initial_margin,
  ]);

  // Where this position alone would hit zero maintenance health, backed by
  // the available margin. Ignores the rest of the cross-margin account, so it
  // is only an estimate; a long at 1× or less has no liquidation price.
  const liqRaw =
    refPrice > 0 && leverage !== null
      ? isBuy
        ? (refPrice * (1 - 1 / leverage)) / f.maintAssetWeight
        : (refPrice * (1 + 1 / leverage)) / f.maintLiabWeight
      : null;
  const liqPrice = liqRaw !== null && liqRaw > 0 ? liqRaw : null;

  const sim = isBuy ? f.buySimulate.data : f.sellSimulate.data;
  const rejects = describeSimReasons(sim?.reject_reasons ?? []);
  const warnings = describeSimReasons(sim?.warnings ?? []);
  // Same measure as the account card: maintenance health over equity
  const healthNow = f.accountMetrics
    ? accountHealthPct(
        f.accountMetrics.equity_snapshot - f.accountMetrics.maintenance_margin_snapshot,
        f.accountMetrics.equity_snapshot
      )
    : null;
  const healthAfter = sim
    ? accountHealthPct(sim.after.maint_health_ui_quote, sim.after.equity_ui_quote)
    : null;
  const healthShown = healthAfter ?? healthNow;
  const wouldReject = isBuy ? f.buyWouldReject : f.sellWouldReject;
  const rules = useOrderEntryRules({
    side,
    sizeValue: f.sizeValue,
    priceValue: f.priceValue,
    isMarketOrder: f.isMarketOrder,
    orderReduceOnly: f.formState.reduceOnly,
  });

  const canSubmit =
    !!f.publicKey &&
    f.sizeValue > 0 &&
    (f.isMarketOrder || f.priceValue > 0) &&
    !f.isSubmitting &&
    !f.feeInsufficient &&
    !wouldReject &&
    !f.tradingState.intakeBlocked &&
    !rules.blocked;

  const oneClickOn = !!useOneClick().intentSigner;
  const sltpAvailable = useTriggerOrdersEnabled();
  // Inline, only a price on the wrong side of entry; "set a price" waits for submit
  const sltpCheck = f.sltpError(side, f.isMarketOrder ? f.markPrice : f.priceValue);
  const sltpProblem = sltpCheck?.field ? sltpCheck : null;

  const toggleSLTP = (on: boolean) => {
    f.setEnableSLTP(on);
    if (!on) {
      f.setFormState(prev => ({ ...prev, stopLoss: '', takeProfit: '' }));
      f.setSLTPValues({ stopLoss: null, takeProfit: null });
    }
  };

  return (
    <div
      className={cn(
        'flex w-full flex-col gap-4 overflow-y-auto p-3 text-rock [&>*]:shrink-0',
        !fluid && 'lg:w-xs'
      )}
    >
      {/* Side */}
      {/* One tab stop each for side and order type; the arrow keys move and choose */}
      <SegmentedControl<OrderSide>
        value={side}
        onValueChange={next => {
          if (next !== null) setSide(next);
        }}
        aria-label="Side"
        render={<TabStrip id="ticket-side" />}
        className="grid grid-cols-2 border border-outline"
      >
        {SIDES.map(s => (
          <SideItem key={s} value={s} active={side === s} />
        ))}
      </SegmentedControl>

      {/* Order type, margin mode */}
      {/* Sits 8px under the side toggle (-mt-2 off the 16px section gap), as one
          group with it. Tab labels sit 8px above the underline; the badge
          centres on the labels (8px clear + 12px half-height = 20px) */}
      <div className="-mt-2 flex items-end justify-between border-b border-outline/60">
        <SegmentedControl<string>
          value={f.formState.orderType}
          onValueChange={next => {
            if (next !== null) f.handleInputChange('orderType', next);
          }}
          aria-label="Order type"
          render={<TabStrip id="ticket-order-type" active={f.formState.orderType} />}
          className="flex"
        >
          {ORDER_TYPES.map(t => (
            <OrderTypeItem key={t} value={t} />
          ))}
        </SegmentedControl>
        {/* Margin mode is set-and-forget, so it lives behind the badge. Leverage
            is shown, not chosen: it follows from the margin committed */}
        <Popover>
          <PopoverTrigger className="mb-2 flex h-6 items-center gap-1 border border-outline px-2 text-[11px] text-rock/70 transition-colors hover:border-rock/40 hover:text-rock">
            Cross ·{' '}
            <span className="font-mono">
              {leverage !== null ? fmtLeverage(leverage) : `${maxLeverage}×`}
            </span>
            {leverage === null && <span>max</span>}
            <CaretDown size={10} />
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-64 flex-col gap-3 p-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-rock/50">Margin mode</span>
              <SegmentedControl
                value="cross"
                aria-label="Margin mode"
                className="grid grid-cols-2 bg-card p-0.5"
              >
                <SegmentedControlItem
                  value="cross"
                  className={cn(
                    'h-7 text-xs data-checked:bg-rock/10 data-checked:text-rock',
                    CELL_FOCUS
                  )}
                >
                  Cross
                </SegmentedControlItem>
                <SegmentedControlItem
                  value="isolated"
                  disabled
                  className="flex h-7 items-center justify-center gap-1.5 text-xs text-rock/40"
                >
                  Isolated
                  <span className="border border-outline px-1 text-[10px] leading-4">Soon</span>
                </SegmentedControlItem>
              </SegmentedControl>
            </div>
            <p className="text-[11px] text-rock/50">
              Leverage follows the margin you commit: using all of it is{' '}
              <span className="font-mono">{maxLeverage}×</span>, the most this market allows.
            </p>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex flex-col gap-1.5">
        <Row label="Available margin">{f.publicKey ? `${fmt(available)} ${quote}` : '—'}</Row>
      </div>

      {/* Inputs */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          {!f.isMarketOrder && (
            <Field
              id="ticket-price"
              label="Price"
              value={f.formState.price}
              onChange={price => f.setFormState(prev => ({ ...prev, price }))}
              unit={quote}
              decimals={quoteDecimals}
              step={priceStep}
              action={
                f.markPrice !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      f.setFormState(prev => ({
                        ...prev,
                        price: f.markPrice!.toFixed(quoteDecimals),
                      }))
                    }
                    className="-mr-1 shrink-0 bg-rock/10 px-1.5 py-0.5 text-[11px] text-rock/70 hover:bg-rock/15 hover:text-rock"
                  >
                    Mark
                  </button>
                )
              }
            />
          )}
          <Field
            id="ticket-size"
            label="Size"
            value={f.formState.size}
            onChange={size => f.setFormState(prev => ({ ...prev, size }))}
            unit={base}
            decimals={baseDecimals}
            step={sizeStep}
            invalid={rejects.length > 0}
          />
        </div>
        <div className="flex flex-col gap-2">
          <TickSlider
            label="Margin"
            valueText={
              <>
                {Math.round(percent)}%
                {marginUsed > 0 && (
                  <span className="text-rock/50">
                    {' '}
                    · {fmt(marginUsed)} {quote}
                  </span>
                )}
              </>
            }
            value={percent}
            min={0}
            max={100}
            ticks={MARGIN_TICKS}
            onChange={setPercent}
            disabled={maxSize <= 0}
            ariaLabel="Margin as a share of available collateral"
            ariaValueText={`${Math.round(percent)}%`}
          />
          <div className="grid grid-cols-4 gap-1">
            {MARGIN_PRESETS.map(p => (
              <button
                key={p}
                type="button"
                disabled={maxSize <= 0}
                onClick={() => setPercent(p)}
                className={cn(
                  'h-6 border font-mono text-[11px] transition-colors hover:border-rock/40 hover:text-rock disabled:pointer-events-none disabled:opacity-40',
                  Math.round(percent) === p
                    ? 'border-rock text-rock'
                    : 'border-outline text-rock/50'
                )}
              >
                {p === 100 ? 'Max' : `${p}%`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Options */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-rock/70 transition-colors hover:text-rock">
            <Checkbox
              toggleOnEnter
              checked={f.formState.reduceOnly}
              onCheckedChange={reduceOnly => f.setFormState(prev => ({ ...prev, reduceOnly }))}
            />
            Reduce only
          </label>
          {f.isMarketOrder ? (
            <Popover>
              <PopoverTrigger className="text-xs text-rock/50 hover:text-rock">
                Slippage{' '}
                <span className="font-mono text-rock/70 underline decoration-rock/40 decoration-dotted underline-offset-4">
                  {f.formState.slippage}%
                </span>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-3">
                <p className="mb-2 text-xs text-rock/50">
                  Cancel the order if it would fill further than this from the mark price.
                </p>
                <SegmentedControl<string>
                  value={f.formState.slippage}
                  onValueChange={slippage => {
                    if (slippage !== null) f.setFormState(prev => ({ ...prev, slippage }));
                  }}
                  aria-label="Max slippage"
                  className="grid grid-cols-4"
                >
                  {SLIPPAGE_PRESETS.map(p => (
                    <SegmentedControlItem
                      key={p}
                      value={p}
                      className={cn(
                        '-ml-px h-7 border text-xs first:ml-0',
                        'data-checked:relative data-checked:border-rock data-checked:bg-rock data-checked:text-background',
                        'data-unchecked:border-outline data-unchecked:text-rock/70 data-unchecked:hover:bg-rock/10',
                        'focus-visible:relative focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200'
                      )}
                    >
                      {p}%
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
        {/* SL/TP are trigger legs; a reduce-only order has nothing to protect */}
        {sltpAvailable && !f.formState.reduceOnly && (
          // The tooltip renders next to its trigger, so the label is the
          // trigger and sits beside the checkbox it names, not around it
          <div className="flex items-center gap-2 self-start text-xs text-rock/70 transition-colors hover:text-rock">
            <Checkbox
              id={sltpId}
              toggleOnEnter
              checked={f.enableSLTP}
              onCheckedChange={toggleSLTP}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <label
                  htmlFor={sltpId}
                  className="cursor-help underline decoration-rock/25 decoration-dotted underline-offset-2"
                >
                  Take profit / stop loss
                </label>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">
                <TriggerFacts walletSigns={!oneClickOn} />
              </TooltipContent>
            </Tooltip>
          </div>
        )}
        {sltpAvailable && !f.formState.reduceOnly && f.enableSLTP && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <Field
                id="ticket-tp"
                label="TP"
                value={f.formState.takeProfit}
                onChange={v => f.handleInputChange('takeProfit', v)}
                decimals={quoteDecimals}
                step={priceStep}
                invalid={sltpProblem?.field === 'takeProfit'}
              />
              <Field
                id="ticket-sl"
                label="SL"
                value={f.formState.stopLoss}
                onChange={v => f.handleInputChange('stopLoss', v)}
                decimals={quoteDecimals}
                step={priceStep}
                invalid={sltpProblem?.field === 'stopLoss'}
              />
            </div>
            {sltpProblem && f.sizeValue > 0 && (
              <p className="text-[11px] text-danger">{sltpProblem.message}</p>
            )}
          </div>
        )}
      </div>

      {/* Problems the simulator found, right above the button they affect */}
      {(rejects.length > 0 ||
        warnings.length > 0 ||
        rules.bandWarning ||
        (f.publicKey && rules.slotProblem) ||
        rules.reduceOnlyProblem ||
        f.feeInsufficient ||
        f.feeHealth === 'warn') && (
        <div className="flex flex-col gap-1.5 text-xs">
          {rejects.map((r, i) => (
            <p key={`r${i}`} className="flex items-start gap-1.5 text-danger">
              <XCircle size={14} className="mt-px shrink-0" />
              {r}
            </p>
          ))}
          {warnings.map((w, i) => (
            <p key={`w${i}`} className="flex items-start gap-1.5 text-amber-200">
              <Warning size={14} className="mt-px shrink-0" />
              {w}
            </p>
          ))}
          {rules.reduceOnlyProblem && (
            <p className="flex items-start gap-1.5 text-danger">
              <XCircle size={14} className="mt-px shrink-0" />
              {rules.reduceOnlyProblem}
            </p>
          )}
          {f.publicKey && rules.slotProblem && (
            <div className="flex flex-col gap-1.5 text-danger">
              <p className="flex items-start gap-1.5">
                <XCircle size={14} className="mt-px shrink-0" />
                {rules.slotProblem}
              </p>
              {rules.canExpand && (
                <button
                  type="button"
                  disabled={rules.expanding}
                  onClick={rules.expand}
                  className="flex h-8 items-center justify-center gap-2 border border-outline text-xs font-semibold text-rock transition-colors hover:border-rock/40 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {rules.expanding && <CircleNotch size={12} className="animate-spin" />}
                  {rules.expanding ? 'Expanding account…' : 'Expand account'}
                </button>
              )}
            </div>
          )}
          {rules.bandWarning && (
            <p className="flex items-start gap-1.5 text-amber-200">
              <Warning size={14} className="mt-px shrink-0" />
              {rules.bandWarning}
            </p>
          )}
          {f.publicKey && (f.feeInsufficient || f.feeHealth === 'warn') && (
            <p
              className={cn(
                'flex items-center justify-between',
                f.feeInsufficient ? 'text-danger' : 'text-amber-200'
              )}
            >
              {f.feeInsufficient ? 'Not enough fee credit' : 'Fee credit running low'}
              <button
                type="button"
                onClick={() => f.setFeeCreditOpen(true)}
                className="underline underline-offset-4 hover:text-rock"
              >
                Top up
              </button>
            </p>
          )}
        </div>
      )}

      {/* Action */}
      {!f.publicKey ? (
        <button
          type="button"
          onClick={f.openConnect}
          className="h-10 bg-rock text-sm font-semibold text-dark-forest transition-colors hover:bg-rock/90"
        >
          Connect wallet
        </button>
      ) : (
        <>
          <OneClickToggle />
          <IntakeBlockedNotice marketId={market?.uuid} />
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => f.handleOpenPosition(side)}
            className={cn(
              'flex h-10 items-center justify-center gap-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              isBuy
                ? 'bg-success text-background hover:brightness-110'
                : 'bg-danger text-background hover:brightness-110'
            )}
          >
            {f.submittingSide === side && <CircleNotch size={16} className="animate-spin" />}
            {f.submittingSide === side
              ? 'Placing order…'
              : `${isBuy ? 'Buy / Long' : 'Sell / Short'}${f.sizeValue > 0 ? ` ${f.formState.size} ${base}` : ''}`}
          </button>
        </>
      )}

      {/* Summary */}
      <div className="flex flex-col gap-1.5 border-t border-outline/60 pt-3">
        {/* Current health, or where this order would leave it once simulated */}
        {f.publicKey && (
          <div className="flex flex-col gap-2 pb-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-rock/50">
                {healthAfter !== null ? 'Health after trade' : 'Account health'}
                {f.simLoading && <CircleNotch size={11} className="animate-spin" />}
              </span>
              <span className="font-mono tabular-nums">
                {healthAfter !== null && healthNow !== null && (
                  <span className="text-rock/50">{healthNow.toFixed(0)}% → </span>
                )}
                {healthShown === null ? (
                  <span className="text-rock/50">—</span>
                ) : (
                  <span className={healthTone(healthShown).text}>{healthShown.toFixed(0)}%</span>
                )}
              </span>
            </div>
            <HealthBar value={healthShown} />
          </div>
        )}
        <Row label="Order value">{orderValue > 0 ? `${fmt(orderValue)} ${quote}` : '—'}</Row>
        <Row label="Margin required">{margin !== null ? `${fmt(margin)} ${quote}` : '—'}</Row>
        <Row label="Est. liq. price">{liqPrice !== null ? fmt(liqPrice, quoteDecimals) : '—'}</Row>
        <Row label="Fee">{FEE_RATE}</Row>
      </div>
    </div>
  );
}
