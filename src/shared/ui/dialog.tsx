import * as React from 'react';
import {
  Dialog as DialogRoot,
  DialogBackdrop,
  DialogClose as DialogClosePart,
  DialogContent as DialogContentPart,
  DialogDescription as DialogDescriptionPart,
  DialogTitle as DialogTitlePart,
  DialogTrigger as DialogTriggerPart,
  type DialogProps,
} from '@ui-sdk/react/dialog';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  dialogCentre,
  dialogMotion,
  dialogSurface,
  popupBackdrop,
  popupReset,
  sheetLayout,
} from './popup';

/** The dialog's `modal` setting, so the content knows whether to dim the page. */
const ModalContext = React.createContext<NonNullable<DialogProps['modal']>>(true);

/**
 * A modal dialog shows in the browser's top layer and makes the rest of the
 * page inert, so anything opened from under it (a wallet modal, say) must wait
 * until it has closed. `onOpenChange` is `(open, details)`: `details.reason`
 * says why ("outside-press", "escape-key", ...) and `details.cancel()` refuses.
 *
 * `modal={false}` puts the dialog beside the page: no backdrop, the page stays
 * usable, and an outside press closes it only with `closeOnOutsidePress`.
 *
 * `presentation="auto"` shows the same content as a bottom sheet on small
 * touch screens; `DialogContent` is styled for both.
 */
function Dialog(props: DialogProps) {
  return (
    <ModalContext.Provider value={props.modal ?? true}>
      <DialogRoot {...props} />
    </ModalContext.Provider>
  );
}

type AsChild = {
  /** Use the single child element as this part instead of rendering the default one. */
  asChild?: boolean;
};

function DialogTrigger({
  asChild,
  children,
  render,
  ...props
}: React.ComponentProps<typeof DialogTriggerPart> & AsChild) {
  if (asChild && React.isValidElement(children)) {
    return <DialogTriggerPart render={children} {...props} />;
  }
  return (
    <DialogTriggerPart render={render} {...props}>
      {children}
    </DialogTriggerPart>
  );
}

function DialogClose({
  asChild,
  children,
  render,
  ...props
}: React.ComponentProps<typeof DialogClosePart> & AsChild) {
  if (asChild && React.isValidElement(children)) {
    return <DialogClosePart render={children} {...props} />;
  }
  return (
    <DialogClosePart render={render} {...props}>
      {children}
    </DialogClosePart>
  );
}

/**
 * The dialog sheet. Draws the close button in the corner and, for a modal
 * dialog, the backdrop that dims the page.
 */
function DialogContent({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof DialogContentPart>, 'className' | 'children'> & {
  className?: string;
  children?: React.ReactNode;
}) {
  const modal = React.useContext(ModalContext);
  return (
    <>
      {modal === true && <DialogBackdrop className={popupBackdrop} />}
      <DialogContentPart
        className={cn(
          popupReset,
          dialogSurface,
          dialogCentre,
          dialogMotion,
          sheetLayout,
          'grid w-full max-w-md gap-4 p-5 outline-none',
          className
        )}
        {...props}
      >
        {children}
        <DialogClosePart
          aria-label="Close"
          className="absolute top-3 right-3 text-rock/60 transition-colors hover:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
        >
          <X className="size-4" aria-hidden="true" />
        </DialogClosePart>
      </DialogContentPart>
    </>
  );
}

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5', className)} {...props} />;
}

function DialogTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DialogTitlePart>, 'className'> & { className?: string }) {
  return (
    <DialogTitlePart className={cn('text-base font-semibold leading-none', className)} {...props} />
  );
}

function DialogDescription({
  className,
  asChild,
  children,
  render,
  ...props
}: Omit<React.ComponentProps<typeof DialogDescriptionPart>, 'className'> & {
  className?: string;
} & AsChild) {
  const classes = cn('text-xs text-rock/60', className);
  if (asChild && React.isValidElement(children)) {
    return <DialogDescriptionPart render={children} className={classes} {...props} />;
  }
  return (
    <DialogDescriptionPart render={render} className={classes} {...props}>
      {children}
    </DialogDescriptionPart>
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
};
