'use client';

import * as React from 'react';
import {
  Select as SelectRoot,
  SelectContent as SelectContentPart,
  SelectGroup as SelectGroupPart,
  SelectGroupLabel,
  SelectItem as SelectItemPart,
  SelectItemIndicator,
  SelectSeparator as SelectSeparatorPart,
  SelectTrigger as SelectTriggerPart,
  SelectValue as SelectValuePart,
  type ListData,
  type SelectProps as SelectRootProps,
} from '@ui-sdk/react/select';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { popupMotion, popupReset, popupSurface } from './popup';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

/** The options of a `Select`: `{ value, label, disabled? }` each, plus groups and separators. */
type SelectItems = ReadonlyArray<ListData<string>[number]>;

type SelectProps = Omit<
  SelectRootProps<string>,
  'items' | 'value' | 'defaultValue' | 'onValueChange' | 'multiple'
> & {
  /**
   * The options as data, `{ value, label }` each. The list unmounts while
   * closed, so this is how the trigger knows the selected label before the
   * list has ever opened. Still render a `SelectItem` per option to style it.
   */
  items: SelectItems;
  /** The selected value. An empty string selects nothing and shows the placeholder. */
  value?: string;
  defaultValue?: string;
  /** Runs with the chosen value. Never called with `null`. */
  onValueChange?: (value: string) => void;
};

/** Picks one string value from a list. */
function Select({ items, value, defaultValue, onValueChange, ...props }: SelectProps) {
  return (
    <SelectRoot<string>
      // Read, never changed; the library's type is a mutable array.
      items={items as ListData<string>}
      // Left out entirely when undefined, so the select stays uncontrolled.
      {...(value === undefined ? null : { value: value === '' ? null : value })}
      {...(defaultValue === undefined || defaultValue === '' ? null : { defaultValue })}
      onValueChange={next => {
        if (typeof next === 'string') onValueChange?.(next);
      }}
      {...props}
    />
  );
}

function SelectGroup(props: React.ComponentProps<typeof SelectGroupPart>) {
  return <SelectGroupPart {...props} />;
}

function SelectValue(props: React.ComponentProps<typeof SelectValuePart>) {
  return <SelectValuePart {...props} />;
}

function SelectTrigger({
  className,
  size = 'default',
  children,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof SelectTriggerPart>, 'children'>> & {
  size?: 'sm' | 'default';
  children?: React.ReactNode;
}) {
  return (
    <SelectTriggerPart
      data-size={size}
      className={cn(
        "cursor-pointer border border-outline data-placeholder:text-rock/40 [&_svg:not([class*='text-'])]:text-rock/40 flex w-fit items-center justify-between gap-2 bg-card px-3 py-2 text-sm whitespace-nowrap transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon className="size-4 opacity-50 text-rock" aria-hidden="true" />
    </SelectTriggerPart>
  );
}

/** The list. Renders in place, next to the trigger, and shows in the top layer. */
function SelectContent({
  className,
  sideOffset = 4,
  ...props
}: WithClassName<React.ComponentProps<typeof SelectContentPart>>) {
  return (
    <SelectContentPart
      sideOffset={sideOffset}
      className={cn(
        popupReset,
        popupSurface,
        popupMotion,
        // Select content keeps the browser's popover padding unless told otherwise.
        'max-h-(--available-height) min-w-[max(8rem,var(--anchor-width))] overflow-x-hidden overflow-y-auto p-1 outline-hidden',
        className
      )}
      {...props}
    />
  );
}

/** A heading for a `SelectGroup`. */
function SelectLabel({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof SelectGroupLabel>>) {
  return (
    <SelectGroupLabel className={cn('text-rock/60 px-2 py-1.5 text-xs', className)} {...props} />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof SelectItemPart<string>>, 'children'>> & {
  children?: React.ReactNode;
}) {
  return (
    <SelectItemPart<string>
      className={cn(
        "data-highlighted:bg-rock/8 relative flex w-full cursor-pointer items-center gap-2 py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectItemIndicator>
          <CheckIcon className="size-4 text-rock" aria-hidden="true" />
        </SelectItemIndicator>
      </span>
      <span className="flex items-center gap-2">{children}</span>
    </SelectItemPart>
  );
}

function SelectSeparator({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof SelectSeparatorPart>>) {
  return (
    <SelectSeparatorPart
      className={cn('bg-outline pointer-events-none mx-2 my-1.5 h-px', className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
export type { SelectItems };
