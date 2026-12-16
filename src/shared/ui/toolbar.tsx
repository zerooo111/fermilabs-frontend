import * as React from 'react';
import {
  Toolbar as ToolbarRoot,
  ToolbarButton as ToolbarButtonPart,
  ToolbarGroup as ToolbarGroupPart,
  ToolbarSeparator as ToolbarSeparatorPart,
} from '@ui-sdk/react/toolbar';

import { cn } from '@/lib/utils';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

/**
 * A row (or, with `orientation="vertical"`, a column) of controls that is one
 * tab stop: arrow keys move between the items, Home and End jump to the ends.
 * Give it an `aria-label`. Layout and colours are the caller's.
 *
 * A menu, popover or tooltip trigger joins the toolbar by rendering through a
 * button: `<DropdownMenuTrigger render={<ToolbarButton />}>`.
 */
function Toolbar({ className, ...props }: WithClassName<React.ComponentProps<typeof ToolbarRoot>>) {
  return <ToolbarRoot className={cn('flex items-center', className)} {...props} />;
}

/** A button in the toolbar. A disabled one stays reachable with the arrows (`data-disabled`). */
function ToolbarButton({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof ToolbarButtonPart>>) {
  return (
    <ToolbarButtonPart
      className={cn(
        'cursor-pointer focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-amber-200 data-disabled:pointer-events-none data-disabled:opacity-30',
        className
      )}
      {...props}
    />
  );
}

function ToolbarGroup({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof ToolbarGroupPart>>) {
  return <ToolbarGroupPart className={cn('flex items-center', className)} {...props} />;
}

/** A hairline between groups: vertical in a row, horizontal in a column. */
function ToolbarSeparator({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof ToolbarSeparatorPart>>) {
  return (
    <ToolbarSeparatorPart
      className={cn(
        'shrink-0 bg-outline data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-4 data-[orientation=vertical]:h-4 data-[orientation=vertical]:w-px',
        className
      )}
      {...props}
    />
  );
}

export { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator };
