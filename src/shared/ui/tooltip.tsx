'use client';

import * as React from 'react';
import {
  Tooltip as TooltipRoot,
  TooltipContent as TooltipContentPart,
  TooltipTrigger as TooltipTriggerPart,
  type TooltipProps as TooltipRootProps,
} from '@ui-sdk/react/tooltip';

import { cn } from '@/lib/utils';

/** Hover delay for the tooltips below a provider, in milliseconds. */
const DelayContext = React.createContext(0);

/**
 * Sets the hover delay for the tooltips inside it. UI SDK tooltips need no
 * provider (they group on their own: once one is open the next opens at
 * once), so this only carries the delay.
 */
function TooltipProvider({
  delayDuration = 0,
  children,
}: {
  delayDuration?: number;
  children?: React.ReactNode;
}) {
  return <DelayContext.Provider value={delayDuration}>{children}</DelayContext.Provider>;
}

type TooltipProps = TooltipRootProps & {
  /** Milliseconds the pointer rests on the trigger before the tooltip opens. Same as `delay`. */
  delayDuration?: number;
};

function Tooltip({ delayDuration, delay, ...props }: TooltipProps) {
  const inherited = React.useContext(DelayContext);
  return <TooltipRoot delay={delay ?? delayDuration ?? inherited} {...props} />;
}

type TooltipTriggerProps = React.ComponentProps<typeof TooltipTriggerPart> & {
  /** Use the single child element as the trigger instead of rendering a button. */
  asChild?: boolean;
};

function TooltipTrigger({ asChild, children, render, ...props }: TooltipTriggerProps) {
  if (asChild && React.isValidElement(children)) {
    return <TooltipTriggerPart render={children} {...props} />;
  }
  return (
    <TooltipTriggerPart render={render} {...props}>
      {children}
    </TooltipTriggerPart>
  );
}

function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: Omit<React.ComponentProps<typeof TooltipContentPart>, 'className'> & { className?: string }) {
  return (
    <TooltipContentPart
      sideOffset={sideOffset}
      className={cn(
        'glass text-rock w-fit origin-(--transform-origin) px-3 py-1.5 text-xs text-balance',
        // Fade always; the zoom and the slide away from the trigger only when motion is welcome.
        'transition-[opacity,scale,translate] duration-150 ease-out data-instant:transition-none',
        'data-starting-style:opacity-0 data-ending-style:opacity-0',
        'motion-safe:data-starting-style:scale-95 motion-safe:data-ending-style:scale-95',
        'motion-safe:data-[side=bottom]:data-starting-style:-translate-y-2 motion-safe:data-[side=left]:data-starting-style:translate-x-2 motion-safe:data-[side=right]:data-starting-style:-translate-x-2 motion-safe:data-[side=top]:data-starting-style:translate-y-2',
        className
      )}
      {...props}
    />
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
