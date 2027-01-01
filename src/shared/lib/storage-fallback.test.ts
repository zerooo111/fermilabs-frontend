import { describe, expect, it } from 'vitest';
import { replaceBlockedStorage } from './storage-fallback';

describe('replaceBlockedStorage', () => {
  it('swaps a storage that throws for one in memory, and leaves a working one', () => {
    const working = {} as Storage;
    const win = Object.defineProperties({} as Window, {
      localStorage: {
        configurable: true,
        get() {
          throw new Error('denied');
        },
      },
      sessionStorage: { configurable: true, value: working },
    });
    replaceBlockedStorage(win);
    win.localStorage.setItem('a', '1');
    expect(win.localStorage.getItem('a')).toBe('1');
    expect(win.localStorage.getItem('b')).toBeNull();
    expect(win.sessionStorage).toBe(working);
  });
});
