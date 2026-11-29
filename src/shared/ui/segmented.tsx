/**
 * Segmented control
 * A single choice from a few options, drawn as ruled cells: a 1px rock/15
 * frame with 1px rules between cells. The chosen cell is lifted with a rock
 * tint and full-strength ink; no accent colour, so it stays quiet.
 *
 * Keyboard: it is one tab stop (radiogroup); arrow keys move and select,
 * wrapping at the ends.
 */
import { type ReactNode } from 'react';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Accessible name and tooltip; needed when the label is an icon. */
  title?: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<SegmentedOption<T>>;
  'aria-label': string;
  /** Mono for data (timeframes, sizes); sans for words. */
  mono?: boolean;
  /** `md`: full-width cells at a touch-friendly height, for forms. */
  size?: 'sm' | 'md';
  className?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  mono,
  size = 'sm',
  className,
  ...aria
}: SegmentedProps<T>) {
  return (
    <SegmentedControl<T>
      value={value}
      onValueChange={next => {
        if (next != null) onChange(next);
      }}
      loop
      aria-label={aria['aria-label']}
      className={cn('flex gap-px border border-rock/15 bg-rock/15', className)}
    >
      {options.map(option => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          aria-label={option.title}
          title={option.title}
          className={cn(
            'flex min-w-7 cursor-pointer items-center justify-center bg-background px-2 transition-colors',
            size === 'md' ? 'h-10 flex-1 text-sm' : 'h-6 text-xs',
            'focus-visible:z-10 focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-amber-200',
            mono && 'font-mono',
            'data-checked:bg-[color-mix(in_srgb,var(--color-rock)_14%,var(--color-background))] data-checked:text-rock',
            size === 'md'
              ? 'data-unchecked:text-rock/65 data-unchecked:hover:text-rock'
              : 'data-unchecked:text-rock/45 data-unchecked:hover:text-rock/80'
          )}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
