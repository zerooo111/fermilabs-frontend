import * as React from 'react';
import { NumericFormat, NumericFormatProps } from 'react-number-format';
import { Input } from '../input';
import { Label } from '../label';
import { cn } from '@/lib/utils';
import { stepDecimal } from './step';

export interface NumberInputProps extends Omit<NumericFormatProps, 'customInput' | 'step'> {
  name?: string;
  label?: string;
  unit?: string;
  error?: string;
  /** Classes for the wrapper around the label, field, unit and error. */
  className?: string;
  /** Classes for the field itself. */
  inputClassName?: string;
  /**
   * Turns on ArrowUp / ArrowDown stepping by this much (a tick, a lot size);
   * Shift steps ten at a time. The arithmetic is done on the field's text as
   * integers, so no digit is lost to a float, and the new text goes through
   * the same change path as typing: `onValueChange` and `onChange` both run.
   * Without `step` the arrows do what they do in any text field.
   */
  step?: number | string;
}

const setNativeValue = Object.getOwnPropertyDescriptor(
  typeof HTMLInputElement === 'undefined' ? {} : HTMLInputElement.prototype,
  'value'
)?.set;

const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  ({ label, unit, error, className, inputClassName, name, step, onKeyDown, ...props }, ref) => {
    const { decimalScale, allowNegative = false, thousandSeparator = ',' } = props;

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || step === undefined) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const input = event.currentTarget;
      if (input.disabled || input.readOnly || !setNativeValue) return;

      const separator = thousandSeparator === true ? ',' : thousandSeparator;
      const plain = separator ? input.value.split(separator).join('') : input.value;
      const next = stepDecimal(plain, {
        step,
        direction: event.key === 'ArrowUp' ? 1 : -1,
        multiplier: event.shiftKey ? 10 : 1,
        decimalScale,
        allowNegative,
      });
      if (next === null) return;

      // Keep the caret from jumping to the start or end, then hand the new
      // text to the field as if it had been typed.
      event.preventDefault();
      setNativeValue.call(input, next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    return (
      <div className={cn('relative', className)}>
        {label && (
          <Label className="text-sm text-zinc-300" htmlFor={name}>
            {label}
          </Label>
        )}
        <NumericFormat
          id={name}
          name={name}
          customInput={Input}
          className={cn('tabular-nums', inputClassName)}
          allowedDecimalSeparators={['.']}
          thousandSeparator=","
          allowNegative={false}
          {...props}
          onKeyDown={handleKeyDown}
          getInputRef={ref}
        />
        {unit && (
          <span className="absolute text-zinc-300 right-2.5 text-xs font-medium bottom-2.5">
            {' '}
            {unit}{' '}
          </span>
        )}
        {error && <span className="text-red-500 text-xs mt-1">{error}</span>}
      </div>
    );
  }
);

NumberInput.displayName = 'NumberInput';

export { NumberInput };
