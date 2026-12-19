import * as React from 'react';
import { Tabs as TabsRoot, TabsList as TabsListPart, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';

import { cn } from '@/lib/utils';
import {
  TabActive,
  TabHover,
  TabLabel,
  TabStrip,
  useTabStripItem,
  useTabStripReset,
} from './tab-strip';

type WithClassName<P> = Omit<P, 'className'> & { className?: string };

type TabsProps = WithClassName<
  Omit<React.ComponentProps<typeof TabsRoot<string>>, 'value' | 'defaultValue' | 'onValueChange'>
> & {
  value?: string;
  defaultValue?: string;
  /** Runs with the selected tab. Never called with `null`. */
  onValueChange?: (value: string) => void;
};

/**
 * Tabs mirror the selected value into a TabStrip context so triggers can
 * draw the shared hover pill and the sliding active line.
 */
function Tabs({ className, value, defaultValue, onValueChange, ...props }: TabsProps) {
  const [inner, setInner] = React.useState(defaultValue ?? '');
  const current = value ?? inner;
  return (
    <TabStrip active={current} className={cn('flex flex-col', className)}>
      <TabsRoot<string>
        className="contents"
        value={current}
        onValueChange={next => {
          if (next == null) return;
          setInner(next);
          onValueChange?.(next);
        }}
        {...props}
      />
    </TabStrip>
  );
}

function TabsList({
  className,
  onMouseLeave,
  ...props
}: WithClassName<React.ComponentProps<typeof TabsListPart>>) {
  const reset = useTabStripReset();
  return (
    <TabsListPart
      className={cn('text-rock inline-flex h-8 w-fit items-center justify-start', className)}
      onMouseLeave={e => {
        reset();
        onMouseLeave?.(e);
      }}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  value,
  children,
  ...props
}: WithClassName<Omit<React.ComponentProps<typeof TabsTab>, 'children'>> & {
  children?: React.ReactNode;
}) {
  const item = useTabStripItem(value);
  return (
    <TabsTab
      value={value}
      className={cn(
        "relative isolate h-full -mb-px text-rock/50 hover:text-rock/85 data-selected:text-rock inline-flex items-center justify-center gap-1.5 px-3 text-xs tracking-[0.01em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-amber-200 focus-visible:-outline-offset-2 data-disabled:cursor-not-allowed data-disabled:bg-transparent data-disabled:opacity-25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 cursor-pointer",
        className
      )}
      {...item.bind}
      {...props}
    >
      <TabHover show={item.isHovered} stripId={item.stripId} />
      <TabActive show={item.isActive} stripId={item.stripId} />
      <TabLabel>{children}</TabLabel>
    </TabsTab>
  );
}

function TabsContent({
  className,
  ...props
}: WithClassName<React.ComponentProps<typeof TabsPanel>>) {
  return <TabsPanel className={cn('flex-1 outline-none ', className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
