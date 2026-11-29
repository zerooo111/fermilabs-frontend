import * as React from 'react';
import { flushSync } from 'react-dom';
import {
  Slider as SliderRoot,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';

import { cn } from '@/lib/utils';

type SliderProps<Value extends number | number[]> = Omit<
  React.ComponentProps<typeof SliderRoot<Value>>,
  'className' | 'children'
> & { className?: string };

/**
 * A slider with one thumb per value: pass a number, or an array for a range.
 * `onValueChange` and `onValueCommit` report the same shape they were given.
 *
 * The thumb stays inside the rail at both ends: the part that positions it is
 * inset by half a thumb, and the rail is drawn behind at full width. For a
 * thumb of another size set `--slider-thumb` in `className`, as in
 * `[--slider-thumb:0.75rem]`; the inset follows it.
 */
function Slider<Value extends number | number[] = number[]>({
  className,
  defaultValue,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  ...props
}: SliderProps<Value>) {
  const shape = value ?? defaultValue;
  const thumbs = Array.isArray(shape) ? shape.length : 1;

  return (
    <SliderRoot<Value>
      defaultValue={defaultValue}
      value={value}
      onValueChange={
        onValueChange &&
        ((next, details) => {
          // A controlled slider reads its value back from the next render, and
          // commits what it holds when the pointer lifts. Render now, or a
          // release right after a move commits the value from before it.
          flushSync(() => onValueChange(next, details));
        })
      }
      // One thumb takes the name itself; a range names the group and leaves the thumbs to the caller's order.
      aria-label={thumbs > 1 ? ariaLabel : undefined}
      className={cn(
        'relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
        className
      )}
      {...props}
    >
      <SliderControl className="relative flex grow items-center data-[orientation=horizontal]:h-4 data-[orientation=horizontal]:w-full data-[orientation=horizontal]:px-[calc(var(--slider-thumb,1rem)/2)] data-[orientation=vertical]:h-full data-[orientation=vertical]:w-4 data-[orientation=vertical]:flex-col data-[orientation=vertical]:py-[calc(var(--slider-thumb,1rem)/2)]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute border border-outline bg-white/20 in-data-[orientation=horizontal]:inset-x-0 in-data-[orientation=horizontal]:h-1.5 in-data-[orientation=vertical]:inset-y-0 in-data-[orientation=vertical]:w-1.5"
        />
        <SliderTrack
          className={cn(
            'grow data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5',
            // The fill starts at the rail's edge, half a thumb before the track does.
            thumbs === 1 &&
              'before:absolute before:bg-white data-[orientation=horizontal]:before:inset-y-0 data-[orientation=horizontal]:before:right-full data-[orientation=horizontal]:before:w-[calc(var(--slider-thumb,1rem)/2)] data-[orientation=vertical]:before:inset-x-0 data-[orientation=vertical]:before:top-full data-[orientation=vertical]:before:h-[calc(var(--slider-thumb,1rem)/2)]'
          )}
        >
          <SliderIndicator className="bg-white" />
          {Array.from({ length: thumbs }, (_, index) => (
            <SliderThumb
              key={index}
              index={index}
              aria-label={thumbs === 1 ? ariaLabel : undefined}
              className="block size-(--slider-thumb,1rem) shrink-0 bg-white shadow-sm ring-white/30 transition-[color,box-shadow] hover:ring-4 has-[:focus-visible]:ring-4 data-disabled:pointer-events-none data-disabled:opacity-50"
            />
          ))}
        </SliderTrack>
      </SliderControl>
    </SliderRoot>
  );
}

export { Slider };
