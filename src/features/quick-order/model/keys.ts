/**
 * Two keyboard rules for quick orders, kept free of React and the DOM so they
 * can be tested as plain functions: when ⌘K has to stay out of the way, and
 * which Enter may send a basket.
 */

/** Inputs that take no text: a slider's hidden range input, a checkbox, a button. */
const NON_TEXT_INPUT_TYPES = new Set([
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'color',
  'file',
  'image',
]);

/** The part of an element the typing check reads. */
export interface FocusTarget {
  tagName: string;
  type?: string;
  isContentEditable?: boolean;
}

/**
 * True when keystrokes belong to whatever has focus: a text field, a textarea,
 * a select or editable text. A slider keeps focus on a hidden range input
 * after it is dragged, and that is not typing.
 */
export function isTextEntry(el: FocusTarget | null | undefined): boolean {
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT') return !NON_TEXT_INPUT_TYPES.has((el.type ?? '').toLowerCase());
  return tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/**
 * How long the quick ticket must have been open before Enter counts. The
 * ticket opens on Enter with focus on Send; a second Enter inside this window
 * is the first one bouncing or doubled, not someone who has seen the basket.
 */
export const SEND_ARM_MS = 250;

/**
 * Whether an Enter press in the quick ticket is a fresh, deliberate one. A
 * held key repeats, and the Enter that opened the ticket is often still down:
 * neither may send market orders.
 */
export function isDeliberateEnter(press: { repeat?: boolean }, openForMs: number): boolean {
  return !press.repeat && openForMs >= SEND_ARM_MS;
}
