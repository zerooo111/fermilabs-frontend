import * as React from 'react';
import {
  Command as CommandRoot,
  CommandEmpty as CommandEmptyPart,
  CommandInput as CommandInputPart,
  CommandItem as CommandItemPart,
  CommandList as CommandListPart,
} from '@ui-sdk/react/command';

import { cn } from '@/lib/utils';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

/**
 * A search field over an always-open list. Focus stays in the input; arrow
 * keys, Home and End move one highlight (`data-highlighted`) that the pointer
 * shares, and Enter runs the highlighted item.
 *
 * The built-in filter is fuzzy. Pass `filter={false}` to keep your own filter
 * and order, and render only the rows you want. Every part takes `render`, so
 * a table keeps its markup: `<CommandList render={<tbody />}>` with
 * `<CommandItem render={<tr />}>`.
 *
 * Escape first clears the query. For one-press close inside a dialog, handle
 * Escape in the input's `onKeyDown` and call `event.preventDefault()`.
 */
function Command({ className, ...props }: WithClassName<React.ComponentProps<typeof CommandRoot>>) {
  return <CommandRoot className={cn('flex min-h-0 flex-col', className)} {...props} />;
}

/** The search field. Name it with `aria-label`. */
function CommandInput({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof CommandInputPart>>) {
  return (
    <CommandInputPart
      className={cn(
        'w-full min-w-0 bg-transparent text-sm text-rock outline-none placeholder:text-rock/40',
        className
      )}
      {...props}
    />
  );
}

/** The listbox. Give it a height limit; the highlighted item scrolls into view. */
function CommandList({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof CommandListPart>>) {
  return <CommandListPart className={cn('outline-none', className)} {...props} />;
}

/**
 * One row. `onSelect(event)` runs on Enter or a press; `event.preventDefault()`
 * skips the command's `onAction` (use it when the press landed on a control
 * inside the row, like a favourite star).
 */
function CommandItem({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof CommandItemPart>>) {
  return (
    <CommandItemPart
      className={cn(
        'cursor-pointer outline-none data-highlighted:bg-rock/8 data-disabled:pointer-events-none data-disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}

/**
 * Shown while nothing matches. Place it outside the list. It is a live region
 * that stays in the page, so its padding comes off while it is empty.
 */
function CommandEmpty({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof CommandEmptyPart>>) {
  return (
    <CommandEmptyPart
      className={cn('px-3 py-8 text-center text-xs text-rock/45 empty:p-0', className)}
      {...props}
    />
  );
}

export { Command, CommandInput, CommandList, CommandItem, CommandEmpty };
