import { describe, expect, it } from 'vitest';
import { expiryToMs, formatExpiryRelative, formatExpiryUtc, isExpired } from './order-expiry';

// The grid bot's order: placed at 1796891718 with a 15-minute TTL.
const PLACED_S = 1796891718;
const EXPIRY_S = 1796892618;

describe('expiryToMs', () => {
  it('converts unix seconds to ms', () => {
    expect(expiryToMs(EXPIRY_S)).toBe(EXPIRY_S * 1000);
    expect(expiryToMs(String(EXPIRY_S))).toBe(EXPIRY_S * 1000);
  });

  it('treats 0, absent and junk as good-till-cancel', () => {
    for (const raw of [0, '0', undefined, null, '', 'abc', -5, NaN]) {
      expect(expiryToMs(raw)).toBe(0);
    }
  });

  it('leaves a value that is already ms alone', () => {
    expect(expiryToMs(EXPIRY_S * 1000)).toBe(EXPIRY_S * 1000);
  });
});

describe('isExpired', () => {
  it('never expires GTC orders', () => {
    expect(isExpired(0, Date.now())).toBe(false);
  });

  it('expires at the timestamp', () => {
    expect(isExpired(EXPIRY_S * 1000, EXPIRY_S * 1000 - 1)).toBe(false);
    expect(isExpired(EXPIRY_S * 1000, EXPIRY_S * 1000)).toBe(true);
  });
});

describe('formatExpiryRelative', () => {
  const exp = EXPIRY_S * 1000;
  it('counts down from the 15-minute TTL', () => {
    expect(formatExpiryRelative(exp, PLACED_S * 1000)).toBe('in 15m');
    expect(formatExpiryRelative(exp, exp - 12 * 60_000 - 30_000)).toBe('in 12m');
    expect(formatExpiryRelative(exp, exp - 45_000)).toBe('in 45s');
  });

  it('formats hours and days', () => {
    expect(formatExpiryRelative(exp, exp - (3600 + 5 * 60) * 1000)).toBe('in 1h 05m');
    expect(formatExpiryRelative(exp, exp - (3 * 86_400 + 4 * 3600) * 1000)).toBe('in 3d 4h');
  });

  it('says Expired once past', () => {
    expect(formatExpiryRelative(exp, exp)).toBe('Expired');
    expect(formatExpiryRelative(exp, exp + 60_000)).toBe('Expired');
  });
});

describe('formatExpiryUtc', () => {
  it('prints the absolute UTC time', () => {
    expect(formatExpiryUtc(EXPIRY_S * 1000)).toBe('2026-12-10 08:50:18 UTC');
  });
});
