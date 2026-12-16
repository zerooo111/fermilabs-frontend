import * as React from 'react';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  type MenuProps,
  type MenuSubProps,
} from '@ui-sdk/react/menu';
import { CheckIcon, ChevronRightIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { popupMotion, popupReset, popupSurface } from './popup';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

type AsChild = {
  /** Use the single child element as this part instead of rendering the default one. */
  asChild?: boolean;
};

/**
 * A menu of actions. Content renders in place, next to the trigger, and shows
 * in the top layer. The highlighted item carries `data-highlighted` (pointer
 * and keyboard alike), checked items `data-checked`, the open trigger
 * `data-open`.
 */
function DropdownMenu(props: MenuProps) {
  return <Menu {...props} />;
}

/** Kept for call sites written against a portal; content is not portalled. */
function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function DropdownMenuTrigger({
  asChild,
  children,
  render,
  ...props
}: React.ComponentProps<typeof MenuTrigger> & AsChild) {
  if (asChild && React.isValidElement(children)) {
    return <MenuTrigger render={children} {...props} />;
  }
  return (
    <MenuTrigger render={render} {...props}>
      {children}
    </MenuTrigger>
  );
}

const CONTENT = cn(
  popupReset,
  popupSurface,
  popupMotion,
  // Menu content keeps the browser's popover padding unless told otherwise.
  'min-w-[8rem] p-1 outline-hidden'
);

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: WithClassName<React.ComponentProps<typeof MenuContent>>) {
  return (
    <MenuContent
      sideOffset={sideOffset}
      className={cn(
        CONTENT,
        'max-h-(--available-height) overflow-x-hidden overflow-y-auto',
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuGroup(props: React.ComponentProps<typeof MenuGroup>) {
  return <MenuGroup {...props} />;
}

/**
 * An action. Use `onSelect`: it runs for pointer and keyboard alike, and
 * `event.preventDefault()` in it keeps the menu open.
 *
 * `onClick` is kept for older call sites. Enter and Space select an item
 * without clicking it, so the wrapper also runs `onClick` for those, with the
 * key event in place of a click.
 */
function DropdownMenuItem({
  className,
  inset,
  variant = 'default',
  asChild,
  children,
  render,
  onClick,
  onSelect,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof MenuItem>, 'onClick'>> & {
  inset?: boolean;
  variant?: 'default' | 'destructive';
  onClick?: (event: React.MouseEvent<HTMLElement> | Event) => void;
} & AsChild) {
  const shared = {
    onClick,
    onSelect: (event: Event) => {
      // A pointer press is a click, which `onClick` has already seen.
      if (!(event instanceof MouseEvent)) onClick?.(event);
      return onSelect?.(event);
    },
    'data-inset': inset,
    'data-variant': variant,
    className: cn(
      "data-highlighted:bg-rock/8 data-[variant=destructive]:text-danger data-[variant=destructive]:data-highlighted:bg-danger/10 data-[variant=destructive]:data-highlighted:text-danger data-[variant=destructive]:*:[svg]:!text-danger [&_svg:not([class*='text-'])]:text-rock relative flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-[inset]:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
      className
    ),
    ...props,
  };
  if (asChild && React.isValidElement(children)) {
    return <MenuItem render={children} {...shared} />;
  }
  return (
    <MenuItem render={render} {...shared}>
      {children}
    </MenuItem>
  );
}

const CHOICE_ITEM =
  "data-highlighted:bg-accent data-highlighted:text-accent-foreground relative flex cursor-pointer items-center gap-2 py-1.5 pl-2 pr-8 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function ChoiceIndicator() {
  return (
    <span className="pointer-events-none absolute right-2 flex size-3.5 items-center justify-center">
      <MenuItemIndicator>
        <CheckIcon className="size-3.5 text-rock" aria-hidden="true" />
      </MenuItemIndicator>
    </span>
  );
}

/** A toggle. Closes the menu when chosen; pass `closeOnSelect={false}` to keep it open. */
function DropdownMenuCheckboxItem({
  className,
  children,
  value,
  closeOnSelect = true,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof MenuCheckboxItem>, 'value' | 'children'>> & {
  /** Identifies the item in the menu's own `onCheckedChange`. Generated when left out. */
  value?: string;
  children?: React.ReactNode;
}) {
  const generated = React.useId();
  return (
    <MenuCheckboxItem
      value={value ?? generated}
      closeOnSelect={closeOnSelect}
      className={cn(CHOICE_ITEM, className)}
      {...props}
    >
      <ChoiceIndicator />
      {children}
    </MenuCheckboxItem>
  );
}

function DropdownMenuRadioGroup<T extends string = string>(
  props: React.ComponentProps<typeof MenuRadioGroup<T>>
) {
  return <MenuRadioGroup {...props} />;
}

/** One choice of a radio group. Closes the menu when chosen; pass `closeOnSelect={false}` to keep it open. */
function DropdownMenuRadioItem({
  className,
  children,
  closeOnSelect = true,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof MenuRadioItem>, 'children'>> & {
  children?: React.ReactNode;
}) {
  return (
    <MenuRadioItem closeOnSelect={closeOnSelect} className={cn(CHOICE_ITEM, className)} {...props}>
      <ChoiceIndicator />
      {children}
    </MenuRadioItem>
  );
}

/** A heading inside the menu. Plain text: it is not a focus stop. */
function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<'div'> & {
  inset?: boolean;
}) {
  return (
    <div
      data-inset={inset}
      className={cn(
        'px-2 pt-1.5 pb-1 text-[10px] uppercase tracking-[0.12em] text-rock/45 data-[inset]:pl-8',
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof MenuSeparator>>) {
  return <MenuSeparator className={cn('bg-outline mx-2 my-1.5 h-px', className)} {...props} />;
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn('text-rock/40 ml-auto text-xs tracking-widest', className)}
      {...props}
    />
  );
}

function DropdownMenuSub(props: MenuSubProps) {
  return <MenuSub {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof MenuSubTrigger>, 'children'>> & {
  inset?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <MenuSubTrigger
      data-inset={inset}
      className={cn(
        'data-highlighted:bg-rock/8 data-open:bg-card flex cursor-pointer items-center px-2 py-1.5 text-sm outline-hidden select-none data-[inset]:pl-8',
        className
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4 text-rock" aria-hidden="true" />
    </MenuSubTrigger>
  );
}

function DropdownMenuSubContent({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof MenuSubContent>>) {
  return <MenuSubContent className={cn(CONTENT, 'overflow-hidden', className)} {...props} />;
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
