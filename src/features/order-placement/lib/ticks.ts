/**
 * Arrow-key steps for the order fields: one price tick, one lot of size.
 *
 * Display only. A step writes the same kind of text a trader would type, and
 * what is submitted still goes through the intents' own rounding. Everything
 * here is integer maths on lots and on the field's text; when a tick cannot be
 * written exactly at the field's decimals the answer is null and the arrows
 * are left alone.
 */
import { stepDecimal } from '@/shared/ui/number-input/step';

export interface TickMarket {
  baseDecimals: number;
  quoteDecimals: number;
  baseLotSize: unknown;
  quoteLotSize: unknown;
}

const MAX_DECIMALS = 30;

const validDecimals = (decimals: number) =>
  Number.isInteger(decimals) && decimals >= 0 && decimals <= MAX_DECIMALS;

/** A lot size as a positive bigint, or null for anything that is not a whole positive number. */
function lots(value: unknown): bigint | null {
  if (typeof value === 'bigint') return value > 0n ? value : null;
  if (typeof value === 'number')
    return Number.isSafeInteger(value) && value > 0 ? BigInt(value) : null;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = BigInt(value);
    return parsed > 0n ? parsed : null;
  }
  return null;
}

/** Native units at `decimals` as a plain decimal, without trailing zeros: (500000n, 6) -> "0.5". */
function plain(units: bigint, decimals: number): string {
  const digits = units.toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/** The smallest size step: one base lot, in base units. */
export function sizeTick(market: Pick<TickMarket, 'baseDecimals' | 'baseLotSize'>): string | null {
  const baseLot = lots(market.baseLotSize);
  if (baseLot === null || !validDecimals(market.baseDecimals)) return null;
  return plain(baseLot, market.baseDecimals);
}

/**
 * The smallest price step: one price lot, in quote units per whole base unit.
 * A price lot is worth quoteLotSize × 10^baseDecimals ÷ baseLotSize native
 * quote units (the inverse of `uiPriceToLots`); null when that is not a whole
 * number, since the field could not show it.
 */
export function priceTick(market: TickMarket): string | null {
  const baseLot = lots(market.baseLotSize);
  const quoteLot = lots(market.quoteLotSize);
  if (baseLot === null || quoteLot === null) return null;
  if (!validDecimals(market.baseDecimals) || !validDecimals(market.quoteDecimals)) return null;
  const native = quoteLot * 10n ** BigInt(market.baseDecimals);
  if (native % baseLot !== 0n) return null;
  return plain(native / baseLot, market.quoteDecimals);
}

export interface StepKey {
  key: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

/**
 * The field's next text for a key press, or null when the press is not a step:
 * any key but ArrowUp / ArrowDown, a modifier other than Shift, no tick, an
 * empty field (the arrows never write a price nobody typed), or a value or
 * tick that does not fit the field's decimals. Shift steps ten ticks.
 * `value` is the unformatted text (no grouping commas); never goes below zero.
 */
export function stepFieldValue(
  value: string,
  press: StepKey,
  tick: string | null | undefined,
  decimals: number
): string | null {
  if (!tick) return null;
  if (press.key !== 'ArrowUp' && press.key !== 'ArrowDown') return null;
  if (press.altKey || press.ctrlKey || press.metaKey) return null;
  return stepDecimal(value, {
    step: tick,
    direction: press.key === 'ArrowUp' ? 1 : -1,
    multiplier: press.shiftKey ? 10 : 1,
    decimalScale: decimals,
    allowNegative: false,
  });
}

/**
 * A fractional value as the whole step a step-1 slider should hold. The
 * margin share is derived from the typed size, so it is rarely whole; a
 * slider left between steps moves to the nearest one on an arrow key, which
 * can be the size already entered, and the key would then do nothing.
 */
export function sliderStep(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
