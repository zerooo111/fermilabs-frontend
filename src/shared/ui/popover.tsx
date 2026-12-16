import * as React from 'react';
import {
  Popover as PopoverRoot,
  PopoverContent as PopoverContentPart,
  PopoverTrigger as PopoverTriggerPart,
  type PopoverProps,
} from '@ui-sdk/react/popover';

import { cn } from '@/lib/utils';
import { popupMotion, popupReset, popupSurface } from './popup';

function Popover(props: PopoverProps) {
  return <PopoverRoot {...props} />;
}

type PopoverTriggerProps = React.ComponentProps<typeof PopoverTriggerPart> & {
  /** Use the single child element as the trigger instead of rendering a button. */
  asChild?: boolean;
};

function PopoverTrigger({ asChild, children, render, ...props }: PopoverTriggerProps) {
  if (asChild && React.isValidElement(children)) {
    return <PopoverTriggerPart render={children} {...props} />;
  }
  return (
    <PopoverTriggerPart render={render} {...props}>
      {children}
    </PopoverTriggerPart>
  );
}

/**
 * The floating panel. It renders in place, next to its trigger, and shows in
 * the top layer. To position it against something other than the trigger,
 * pass `anchor` (an element, a selector or a point); there is no anchor part.
 */
function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  ...props
}: Omit<React.ComponentProps<typeof PopoverContentPart>, 'className'> & { className?: string }) {
  return (
    <PopoverContentPart
      align={align}
      sideOffset={sideOffset}
      className={cn(popupReset, popupSurface, popupMotion, 'w-72 p-4 outline-hidden', className)}
      {...props}
    />
  );
}

export { Popover, PopoverTrigger, PopoverContent };
