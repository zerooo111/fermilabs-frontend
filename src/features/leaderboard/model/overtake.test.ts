import { describe, expect, it } from 'vitest';
import { overtake } from './overtake';

describe('overtake', () => {
  it('stays quiet on a first visit, a fall or no move', () => {
    expect(overtake(null, 41)).toBeNull();
    expect(overtake(41, 42)).toBeNull();
    expect(overtake(41, 41)).toBeNull();
    expect(overtake(41, null)).toBeNull();
  });
  it('reports a climb', () => {
    expect(overtake(42, 41)).toEqual({ from: 42, to: 41, reachedTop10: false });
  });
  it('flags entering the top 10 once', () => {
    expect(overtake(12, 9)?.reachedTop10).toBe(true);
    expect(overtake(9, 8)?.reachedTop10).toBe(false);
  });
});
