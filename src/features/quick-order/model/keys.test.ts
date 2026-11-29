import { describe, expect, it } from 'vitest';
import { isDeliberateEnter, isTextEntry, SEND_ARM_MS } from './keys';

describe('isTextEntry', () => {
  it('is true for anything that takes typed text', () => {
    expect(isTextEntry({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isTextEntry({ tagName: 'INPUT', type: 'search' })).toBe(true);
    expect(isTextEntry({ tagName: 'INPUT', type: 'number' })).toBe(true);
    expect(isTextEntry({ tagName: 'INPUT' })).toBe(true);
    expect(isTextEntry({ tagName: 'input', type: 'TEXT' })).toBe(true);
    expect(isTextEntry({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTextEntry({ tagName: 'SELECT' })).toBe(true);
    expect(isTextEntry({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });

  it('is false for the range input a slider thumb leaves focused', () => {
    expect(isTextEntry({ tagName: 'INPUT', type: 'range' })).toBe(false);
  });

  it('is false for inputs that take no text, and for everything else', () => {
    for (const type of ['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file']) {
      expect(isTextEntry({ tagName: 'INPUT', type })).toBe(false);
    }
    expect(isTextEntry({ tagName: 'BUTTON' })).toBe(false);
    expect(isTextEntry({ tagName: 'SPAN', isContentEditable: false })).toBe(false);
    expect(isTextEntry({ tagName: 'BODY' })).toBe(false);
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(undefined)).toBe(false);
  });
});

describe('isDeliberateEnter', () => {
  it('accepts a fresh press once the ticket has been open long enough', () => {
    expect(isDeliberateEnter({ repeat: false }, SEND_ARM_MS)).toBe(true);
    expect(isDeliberateEnter({}, 1_000)).toBe(true);
  });

  it('never accepts a held key, however long it is held', () => {
    expect(isDeliberateEnter({ repeat: true }, 500)).toBe(false);
    expect(isDeliberateEnter({ repeat: true }, 60_000)).toBe(false);
  });

  it('ignores an Enter that lands right behind the one that opened the ticket', () => {
    expect(isDeliberateEnter({ repeat: false }, 0)).toBe(false);
    expect(isDeliberateEnter({ repeat: false }, 27)).toBe(false);
    expect(isDeliberateEnter({ repeat: false }, SEND_ARM_MS - 1)).toBe(false);
  });
});
