import { describe, expect, it } from 'vitest';
import {
  isRwaMarket,
  nextTransition,
  rwaCalendarOf,
  sessionStateAt,
  transitions,
} from './rwa-sessions';

const GO_LIVE = Date.parse('2026-12-16T18:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString().replace(':00.000Z', 'Z');

describe('transitions', () => {
  // Client note §3, "Next transitions after go-live (UTC)".
  it('US names follow the note’s table', () => {
    expect(transitions('US', GO_LIVE, 6).map(t => `${t.state} ${iso(t.at)}`)).toEqual([
      'CLOSED 2026-12-19T01:00Z',
      'OPEN 2026-12-21T01:00Z',
      'CLOSED 2026-12-24T22:00Z',
      'OPEN 2026-12-28T01:00Z',
      'CLOSED 2027-01-01T01:00Z',
      'OPEN 2027-01-04T01:00Z',
    ]);
  });

  it('SK hynix follows the note’s table', () => {
    const days = ['17', '18', '21', '22', '23', '24', '28', '29', '30'];
    const expected = days.flatMap(d => [`OPEN 2026-12-${d}T00:00Z`, `CLOSED 2026-12-${d}T11:00Z`]);
    expected.push('OPEN 2027-01-04T01:00Z');
    expect(transitions('KR', GO_LIVE, expected.length).map(t => `${t.state} ${iso(t.at)}`)).toEqual(
      expected
    );
  });

  it('keeps 20:00 New York time across the March DST change', () => {
    // Sun 2027-03-14 is the first EDT day: Mon's session opens 00:00 UTC.
    const t = transitions('US', Date.parse('2027-03-13T00:00:00Z'), 2);
    expect(t.map(x => `${x.state} ${iso(x.at)}`)).toEqual([
      'CLOSED 2027-03-13T01:00Z',
      'OPEN 2027-03-15T00:00Z',
    ]);
  });

  it('returns nothing past the holiday data', () => {
    expect(nextTransition('KR', Date.parse('2027-02-01T12:00:00Z'))).toBeNull();
    expect(nextTransition('US', Date.parse('2027-04-02T12:00:00Z'))).toBeNull();
  });
});

describe('sessionStateAt', () => {
  it('reads the calendar at a moment', () => {
    expect(sessionStateAt('US', GO_LIVE)).toBe('OPEN');
    expect(sessionStateAt('KR', GO_LIVE)).toBe('CLOSED');
    expect(sessionStateAt('KR', Date.parse('2026-12-17T05:00:00Z'))).toBe('OPEN');
    expect(sessionStateAt('US', Date.parse('2026-12-20T12:00:00Z'))).toBe('CLOSED');
    expect(sessionStateAt('US', Date.parse('2027-06-01T12:00:00Z'))).toBeNull();
  });
});

describe('rwaCalendarOf', () => {
  it('maps the six listings and leaves crypto alone', () => {
    expect(rwaCalendarOf({ uuid: '3', name: 'NVDA-PERP' })).toBe('US');
    expect(rwaCalendarOf({ uuid: '5', name: 'SKHYNIX-PERP' })).toBe('KR');
    expect(rwaCalendarOf({ uuid: '8', name: 'Market 8' })).toBe('US');
    expect(rwaCalendarOf({ uuid: '5' })).toBe('KR');
    expect(rwaCalendarOf({ uuid: '0', name: 'SOL-PERP' })).toBeNull();
    expect(rwaCalendarOf({ uuid: '2', name: 'BTC/USDC Perps' })).toBeNull();
    expect(isRwaMarket({ uuid: '7', name: 'GOOGL-PERP' })).toBe(true);
    expect(isRwaMarket({ uuid: '1', name: 'ETH-PERP' })).toBe(false);
  });
});
