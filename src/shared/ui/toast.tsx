/**
 * Toasts
 * `toast` is the app's one way to show a notification:
 *
 *   toast.success('Order placed', { description: '0.5 SOL-PERP' });
 *   toast.error(message, { id, duration: 15_000, action: { label: 'View', onClick } });
 *   const id = toast.loading('Sending…');  toast.success('Sent', { id });
 *   toast.promise(request, { loading: 'Minting…', success: data => …, error: err => … });
 *   toast.custom(id => <OrderToast toastId={id} />, { duration: 10_000 });
 *   toast.dismiss(id);
 *
 * It is built on UI SDK's toast queue. The regions (mounted once, by
 * `<ToastRegions />` in the app's ToastProvider) show in the browser's top
 * layer, so a toast stays visible and clickable over a modal dialog, which
 * makes the rest of the page inert. F6 moves focus into the newest toast and
 * back; Escape dismisses the focused one; a swipe down dismisses too.
 *
 * Two queues: the stack at the bottom centre, and the bottom-right corner
 * (`position: 'bottom-right'`), used by the "update available" card.
 */
import * as React from 'react';
import {
  Toast,
  ToastAction,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
  type ToastData,
  type ToastType,
} from '@ui-sdk/react/toast';
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from 'lucide-react';

import { cn } from '@/lib/utils';
import './toast.css';

/** What `toast()` returns and `toast.dismiss()` takes. */
export type ToastId = string | number;

export interface ToastAction {
  label: React.ReactNode;
  onClick: () => void;
}

export interface ToastOptions {
  /** Reuse a toast: one with this id that is still showing is updated in place. */
  id?: ToastId;
  /** Milliseconds on screen. `Infinity` keeps it until dismissed. Default 4000; loading toasts stay. */
  duration?: number;
  /** A second line under the message. */
  description?: React.ReactNode;
  /** A button on the toast, like View or Undo. Pressing it also dismisses the toast. */
  action?: ToastAction;
  /** Which queue shows it. */
  position?: 'bottom-center' | 'bottom-right';
}

type Message<Value> = React.ReactNode | ((value: Value) => React.ReactNode);

export interface PromiseMessages<Value> {
  loading: React.ReactNode;
  success?: Message<Value>;
  error?: Message<unknown>;
}

const DURATION_MS = 4000;

const stackToaster = createToaster<React.ReactNode>({ duration: DURATION_MS });
const cornerToaster = createToaster<React.ReactNode>({ duration: DURATION_MS });

/** What a custom toast keeps in its `data`: the function that draws it. */
interface CustomData {
  render: (id: string) => React.ReactNode;
}

function customRender(data: unknown): CustomData['render'] | null {
  return typeof data === 'object' && data !== null && 'render' in data
    ? (data as CustomData).render
    : null;
}

const toasterFor = (position: ToastOptions['position']) =>
  position === 'bottom-right' ? cornerToaster : stackToaster;

/** Drops undefined keys, so updating a toast by id keeps what the update does not mention. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

function show(
  type: ToastType | undefined,
  message: React.ReactNode,
  { id, duration, description, action, position }: ToastOptions = {}
): string {
  return toasterFor(position)(
    defined({
      id: id === undefined ? undefined : String(id),
      type,
      title: message,
      description,
      duration,
      action: action && { label: action.label, onAction: () => action.onClick() },
    })
  );
}

const typed =
  (type: ToastType) =>
  (message: React.ReactNode, options?: ToastOptions): string =>
    show(type, message, options);

export const toast = Object.assign(
  (message: React.ReactNode, options?: ToastOptions): string => show(undefined, message, options),
  {
    success: typed('success'),
    error: typed('error'),
    info: typed('info'),
    warning: typed('warning'),
    /** Stays until it is updated (pass its id to another call) or dismissed. */
    loading: typed('loading'),

    /** A loading toast that becomes the success or error message when the promise settles. */
    promise<Value>(
      promise: Promise<Value> | (() => Promise<Value>),
      messages: PromiseMessages<Value>,
      options: Pick<ToastOptions, 'id' | 'position'> = {}
    ): string {
      return toasterFor(options.position).promise(
        promise,
        messages,
        defined({ id: options.id === undefined ? undefined : String(options.id) })
      );
    },

    /**
     * A toast you draw yourself: `render(id)` returns the whole card, chrome
     * included. Use the id with `toast.dismiss` for a close button.
     */
    custom(
      render: (id: string) => React.ReactNode,
      { id, duration, position }: Pick<ToastOptions, 'id' | 'duration' | 'position'> = {}
    ): string {
      const data: CustomData = { render };
      return toasterFor(position)(
        defined({ id: id === undefined ? undefined : String(id), duration, data })
      );
    },

    /** Closes one toast, or every toast when called without an id. */
    dismiss(id?: ToastId): void {
      const key = id === undefined ? undefined : String(id);
      stackToaster.dismiss(key);
      cornerToaster.dismiss(key);
    },
  }
);

const ICONS: Partial<Record<ToastType, React.ReactNode>> = {
  success: <CircleCheck aria-hidden="true" className="size-4 shrink-0" />,
  error: <CircleAlert aria-hidden="true" className="size-4 shrink-0" />,
  info: <Info aria-hidden="true" className="size-4 shrink-0" />,
  warning: <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />,
  loading: <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />,
};

function renderToast(item: ToastData<React.ReactNode>) {
  const render = customRender(item.data);
  if (render) {
    return <Toast className="toast-item outline-none">{render(item.id)}</Toast>;
  }
  return (
    <Toast
      className={cn(
        'toast-item flex items-center gap-1.5 border border-white/20 bg-white/5 p-4 text-[13px] text-white backdrop-blur-2xl',
        'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200'
      )}
    >
      {ICONS[item.type]}
      <div className="flex min-w-0 flex-col gap-0.5">
        <ToastTitle className="leading-normal font-medium [overflow-wrap:anywhere]" />
        <ToastDescription className="leading-[1.4] [overflow-wrap:anywhere]" />
      </div>
      <ToastAction className="ml-auto flex h-6 shrink-0 cursor-pointer items-center bg-rock px-2 text-xs font-medium text-background transition-opacity hover:opacity-85 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200" />
    </Toast>
  );
}

const REGION = 'toast-stack text-left font-mono leading-normal font-normal tracking-normal';

/**
 * The two toast regions. Mount once, near the app's root. They render where
 * they are placed but show in the top layer, above any dialog.
 */
export function ToastRegions() {
  return (
    <>
      <ToastRegion toaster={stackToaster} side="bottom" align="center" className={REGION}>
        {renderToast}
      </ToastRegion>
      <ToastRegion
        toaster={cornerToaster}
        side="bottom"
        align="end"
        aria-label="Updates"
        // F6 is the stack's. The corner card is also in the tab order.
        shortcut="shift+F6"
        // One card at a time, at the card's own width.
        maxVisible={1}
        className={cn(REGION, '[--toast-width:22rem]')}
      >
        {renderToast}
      </ToastRegion>
    </>
  );
}
