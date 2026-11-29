/**
 * Arrow-key stepping for a formatted decimal field, done on the text.
 *
 * The value never passes through a float: both the field's text and the step
 * are read as integers at a fixed number of decimals, added, and written
 * back. So 0.1 + 0.2 is 0.3, and a price keeps every digit it had.
 *
 * `NumberInput` uses it for its `step` prop. Fields that are not a
 * `NumberInput` import `stepDecimal` from this file (`number-input/step`),
 * which has no React in it, so it also loads in plain unit tests.
 */

/** Digits after the point in a plain decimal string ("0.050" -> 3). */
function decimalsOf(text: string): number {
  const point = text.indexOf('.');
  return point === -1 ? 0 : text.length - point - 1;
}

/** "12.5" at scale 3 -> 12500n. Returns null for anything that is not a plain decimal. */
function toScaled(text: string, scale: number): bigint | null {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (match[2] === '' && (match[3] ?? '') === '')) return null;
  const [, sign, whole, fraction = ''] = match;
  if (fraction.length > scale) return null;
  const digits = BigInt(`${whole || '0'}${fraction.padEnd(scale, '0')}`);
  return sign ? -digits : digits;
}

function fromScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = scale > 0 ? `.${digits.slice(digits.length - scale)}` : '';
  return `${negative ? '-' : ''}${whole}${fraction}`;
}

/** A step given as a number or a string, as a plain decimal string. Null if it is not a positive decimal. */
function stepText(step: number | string): string | null {
  const text = typeof step === 'number' ? decimalText(step) : step.trim();
  const scaled = text === null ? null : toScaled(text, decimalsOf(text));
  return text !== null && scaled !== null && scaled > 0n ? text : null;
}

/** A number as a plain decimal string, without exponent notation. */
function decimalText(value: number): string | null {
  if (!Number.isFinite(value)) return null;
  const text = String(value);
  if (!/e/i.test(text)) return text;
  // 1e-7 and smaller print with an exponent; 20 fixed digits cover every tick in use.
  return value.toFixed(20).replace(/\.?0+$/, '');
}

export interface StepOptions {
  /** How far one press moves. */
  step: number | string;
  /** +1 for ArrowUp, -1 for ArrowDown. */
  direction: 1 | -1;
  /** Multiplies the step, 10 with Shift held. */
  multiplier?: number;
  /** The field's `decimalScale`, if it has one. The result never has more decimals than this. */
  decimalScale?: number;
  /** Whether the field may go below zero. */
  allowNegative?: boolean;
}

/**
 * The field's next text after one arrow press, or null when it should be left
 * alone: the step or the current text is not a plain decimal, or the step is
 * finer than the field's `decimalScale` allows.
 *
 * `current` is the unformatted value: digits, an optional minus and point, no
 * grouping separators. An empty field counts as zero.
 */
export function stepDecimal(current: string, options: StepOptions): string | null {
  const { direction, multiplier = 1, decimalScale, allowNegative = false } = options;
  const step = stepText(options.step);
  if (step === null) return null;

  const text = current.trim() === '' ? '0' : current.trim();
  const scale = Math.max(decimalsOf(step), decimalsOf(text));
  if (decimalScale !== undefined && scale > decimalScale) return null;

  const value = toScaled(text, scale);
  const delta = toScaled(step, scale);
  if (value === null || delta === null) return null;

  let next = value + BigInt(direction) * delta * BigInt(Math.max(1, Math.trunc(multiplier)));
  if (!allowNegative && next < 0n) next = 0n;
  return fromScaled(next, scale);
}
