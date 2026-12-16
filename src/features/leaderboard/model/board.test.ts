import { describe, expect, it } from 'vitest';
import type { BoardMe, BoardRow } from '../api/leaderboardClient';
import {
  barPercent,
  chase,
  mixShares,
  neighbourRows,
  neighbourWindow,
  pageCount,
  pageOf,
  pinnedRows,
  rowDelta,
  standing,
  weekPoints,
} from './board';

const row = (rank: number, points: number, extra: Partial<BoardRow> = {}): BoardRow => ({
  rank,
  wallet: `w${rank}`,
  points,
  details: null,
  ...extra,
});
const me = (rank: number | null, points: number, extra: Partial<BoardMe> = {}): BoardMe => ({
  wallet: rank === null ? 'me' : `w${rank}`,
  rank,
  position: rank,
  points,
  ...extra,
});

describe('rowDelta', () => {
  it('shows nothing without a baseline', () => {
    expect(rowDelta({ change: 5, new: false }, false)).toBeNull();
    // An older gateway sends no fields at all.
    expect(rowDelta({}, false)).toBeNull();
  });
  it('reads the direction from the sign', () => {
    expect(rowDelta({ change: 5 }, true)).toEqual({ kind: 'up', places: 5 });
    expect(rowDelta({ change: -2 }, true)).toEqual({ kind: 'down', places: 2 });
    expect(rowDelta({ change: 0 }, true)).toEqual({ kind: 'same' });
  });
  it('marks new wallets, and leaves returning ones blank', () => {
    expect(rowDelta({ change: null, new: true }, true)).toEqual({ kind: 'new' });
    expect(rowDelta({ change: null, new: false }, true)).toBeNull();
  });
});

describe('weekPoints', () => {
  it('prefers the gateway field', () => {
    expect(weekPoints({ points: 100, week_points: 40 }, null)).toBe(40);
  });
  it("uses a week board's own points on an older gateway", () => {
    expect(weekPoints({ points: 100 }, 3)).toBe(100);
  });
  it("can't know the week on an older gateway's season board", () => {
    expect(weekPoints({ points: 100 }, null)).toBeNull();
    expect(weekPoints({ points: 100, week_points: null }, null)).toBeNull();
  });
});

describe('barPercent', () => {
  it('scales to the leader at 62', () => {
    expect(barPercent(100, 100)).toBe(62);
    expect(barPercent(50, 100)).toBe(31);
    expect(barPercent(200, 100)).toBe(62);
  });
  it('is zero without a leader', () => {
    expect(barPercent(50, undefined)).toBe(0);
    expect(barPercent(50, 0)).toBe(0);
  });
});

describe('chase', () => {
  it('is null off the board', () => {
    expect(chase(null)).toBeNull();
    expect(chase(me(null, 0))).toBeNull();
  });
  it('uses the gateway gaps', () => {
    const c = chase(
      me(42, 4310, {
        next: { rank: 41, wallet: 'w41', points: 4628, gap: 318 },
        top10: { points: 8836, gap: 4526 },
      })
    );
    expect(c).toEqual({
      next: { rank: 41, wallet: 'w41', gap: 318, percent: 93 },
      top10Gap: 4526,
    });
  });
  it('works them out from fetched rows on an older gateway', () => {
    const c = chase(me(42, 4310), {
      neighbours: [row(41, 4628), row(42, 4310), row(43, 4262)],
      tenth: row(10, 8836),
    });
    expect(c?.next).toEqual({ rank: 41, wallet: 'w41', gap: 318, percent: 93 });
    expect(c?.top10Gap).toBe(4526);
  });
  it('has no next rank in first place and no top-10 gap inside the top 10', () => {
    expect(chase(me(1, 500), { neighbours: [row(1, 500), row(2, 400)] })).toEqual({
      next: null,
      top10Gap: null,
    });
    expect(chase(me(7, 500, { top10: null }), { tenth: row(10, 300) })?.top10Gap).toBeNull();
  });
  it('reads a tie as a zero gap', () => {
    const c = chase(me(5, 100), { neighbours: [row(4, 100), row(5, 100)] });
    expect(c?.next?.gap).toBe(0);
    expect(c?.next?.percent).toBe(100);
  });
  it('leaves the top-10 gap out when rank 10 is unknown', () => {
    expect(chase(me(42, 10), { tenth: row(9, 50) })?.top10Gap).toBeNull();
    expect(chase(me(42, 10))?.top10Gap).toBeNull();
  });
});

describe('neighbours', () => {
  it('reads the three rows around a position', () => {
    expect(neighbourWindow(42)).toEqual({ offset: 40, limit: 3 });
    expect(neighbourWindow(1)).toEqual({ offset: 0, limit: 2 });
    expect(neighbourWindow(2)).toEqual({ offset: 0, limit: 3 });
  });
  it('keeps only the rows next to me, in rank order', () => {
    const rows = [row(43, 1), row(41, 3), row(42, 2), row(50, 0.5)];
    expect(neighbourRows(me(42, 2), rows).map(r => r.rank)).toEqual([41, 42, 43]);
    expect(neighbourRows(me(42, 2, { neighbours: [row(42, 2)] }), rows)).toHaveLength(1);
    expect(neighbourRows(me(null, 0), rows)).toEqual([]);
  });
});

describe('pinnedRows', () => {
  const page = [row(1, 9), row(2, 8), row(3, 7)];
  it('pins below the page with the ranks skipped', () => {
    const around = [row(41, 3), row(42, 2), row(43, 1)];
    expect(pinnedRows(page, around, 'w42')).toEqual({ where: 'below', rows: around, skipped: 37 });
  });
  it('pins above a later page', () => {
    const later = [row(51, 3), row(52, 2)];
    const around = [row(41, 5), row(42, 4), row(43, 3.5)];
    expect(pinnedRows(later, around, 'w42')).toEqual({ where: 'above', rows: around, skipped: 7 });
  });
  it('pins nothing when I am on the page or unknown', () => {
    expect(pinnedRows(page, [row(1, 9), row(2, 8), row(3, 7)], 'w2')).toBeNull();
    expect(pinnedRows(page, [], 'w42')).toBeNull();
    expect(pinnedRows([], [row(42, 1)], 'w42')).toBeNull();
  });
  it('drops a neighbour the page already shows', () => {
    const around = [row(3, 7), row(4, 6), row(5, 5)];
    expect(pinnedRows(page, around, 'w4')).toEqual({
      where: 'below',
      rows: [row(4, 6), row(5, 5)],
      skipped: 0,
    });
  });
});

describe('pages and standing', () => {
  it('counts pages', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
    expect(pageOf(25)).toBe(1);
    expect(pageOf(26)).toBe(2);
  });
  it('names the standing', () => {
    expect(standing(3, 5000)).toBe('Top 10');
    expect(standing(42, 5000)).toBe('Top 100');
    expect(standing(999, 5000)).toBe('Top 1,000');
    expect(standing(2500, 5000)).toBe('Top 50%');
    expect(standing(4999, 268_000)).toBe('Top 2%');
  });
});

describe('mixShares', () => {
  it('turns points into whole percents', () => {
    expect(
      mixShares([
        { category: 'resting_depth', points: 58 },
        { category: 'flp_vault', points: 24 },
        { category: 'volume', points: 18 },
      ])
    ).toEqual([
      { category: 'resting_depth', percent: 58 },
      { category: 'flp_vault', percent: 24 },
      { category: 'volume', percent: 18 },
    ]);
  });
  it('is empty with nothing earned', () => {
    expect(mixShares([])).toEqual([]);
    expect(mixShares([{ category: 'volume', points: 0 }])).toEqual([]);
  });
});
