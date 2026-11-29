import * as React from 'react';
import { Checkbox as CheckboxRoot, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import { Check } from '@phosphor-icons/react';

import { cn } from '@/lib/utils';

type CheckboxProps = Omit<
  React.ComponentProps<typeof CheckboxRoot>,
  'className' | 'children' | 'checked' | 'defaultChecked' | 'onCheckedChange'
> & {
  className?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  /** Runs with the new state. Always a boolean. */
  onCheckedChange?: (checked: boolean) => void;
  /**
   * Also toggle on Enter. Only for a checkbox outside any form, where Enter
   * has nothing to submit: the trade ticket's options have always answered it.
   */
  toggleOnEnter?: boolean;
};

/**
 * A checkbox: a 14px ruled box that fills with cream when checked. Space
 * toggles it. Wrap it and its text in a `<label>` so the text is clickable
 * and names it, or pass `aria-label`.
 *
 *   <label className="flex items-center gap-2 text-xs">
 *     <Checkbox checked={reduceOnly} onCheckedChange={setReduceOnly} />
 *     Reduce only
 *   </label>
 *
 * Keep popups (tooltips, popovers) outside that label: popup content renders
 * in place, and anything inside a label belongs to the label.
 */
function Checkbox({
  className,
  onCheckedChange,
  toggleOnEnter = false,
  onKeyDown,
  ...props
}: CheckboxProps) {
  return (
    <CheckboxRoot
      onCheckedChange={next => onCheckedChange?.(next === true)}
      onKeyDown={event => {
        onKeyDown?.(event);
        // The checkbox itself keeps Enter for its form and never toggles on it;
        // a click goes through its own press, so disabled and read-only hold
        if (toggleOnEnter && event.key === 'Enter' && !event.repeat) event.currentTarget.click();
      }}
      className={cn(
        'grid size-3.5 shrink-0 cursor-pointer place-items-center border border-rock/40 text-background transition-colors',
        'hover:border-rock/70 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200',
        'data-checked:border-rock data-checked:bg-rock data-disabled:pointer-events-none data-disabled:opacity-50',
        className
      )}
      {...props}
    >
      <CheckboxIndicator className="grid place-items-center">
        <Check size={10} weight="bold" aria-hidden="true" />
      </CheckboxIndicator>
    </CheckboxRoot>
  );
}

export { Checkbox };
