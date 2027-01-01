import { describe, expect, it } from 'vitest';
import { dateTimeUtc, groupAmount } from './format';

describe('groupAmount', () => {
  it('groups thousands and keeps every decimal', () => {
    expect(groupAmount('1699.108839')).toBe('1,699.108839');
    expect(groupAmount('1234567.50')).toBe('1,234,567.50');
    expect(groupAmount('0.003928')).toBe('0.003928');
    expect(groupAmount('12')).toBe('12');
  });
});

describe('dateTimeUtc', () => {
  it('shows the snapshot time in UTC', () => {
    expect(dateTimeUtc('2026-12-27T18:06:09Z')).toBe('27 Dec 2026, 18:06 UTC');
  });
});
