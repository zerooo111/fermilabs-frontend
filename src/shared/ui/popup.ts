/**
 * Class recipes shared by every floating surface (menus, selects, popovers,
 * tooltips, dialogs) so they look and move alike.
 *
 * UI SDK popups render in place, as a sibling of their trigger, and show in
 * the browser's top layer. Two things follow: no z-index is needed, and the
 * content inherits text styles from wherever the trigger sits, so each content
 * part starts from `popupReset`.
 */

/** Undo what a popup inherits from the trigger's parent (a table cell, a label, a mono strip). */
export const popupReset =
  'font-sans text-sm font-normal normal-case tracking-normal leading-normal text-left whitespace-normal select-text cursor-default';

/** Frosted sheet for menus, selects, popovers and tooltips. `.glass` supplies border, background and shadow. */
export const popupSurface = 'glass text-rock';

/** Opaque sheet for dialogs. */
export const dialogSurface =
  'border border-rock/25 bg-background text-rock shadow-2xl shadow-black/60';

/**
 * Enter and exit for anchored popups: always a fade; the zoom from the anchor
 * and the short slide away from it only when motion is welcome.
 */
export const popupMotion = [
  'origin-(--transform-origin) transition-[opacity,scale,translate] duration-150 ease-out',
  'data-starting-style:opacity-0 data-ending-style:opacity-0',
  'motion-safe:data-starting-style:scale-95 motion-safe:data-ending-style:scale-95',
  'motion-safe:data-[side=bottom]:data-starting-style:-translate-y-2 motion-safe:data-[side=left]:data-starting-style:translate-x-2 motion-safe:data-[side=right]:data-starting-style:-translate-x-2 motion-safe:data-[side=top]:data-starting-style:translate-y-2',
].join(' ');

/** Enter and exit for centred dialogs. No translate: it does the centring. */
export const dialogMotion =
  'transition-[opacity,scale] duration-150 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 motion-safe:data-starting-style:scale-[0.98] motion-safe:data-ending-style:scale-[0.98]';

/** The dim behind a modal dialog. */
export const popupBackdrop =
  'fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0';
