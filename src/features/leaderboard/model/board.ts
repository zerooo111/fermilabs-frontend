/**
 * What the page works out from a board response: each row's rank change,
 * the chase toward the next rank and the top 10, and where the pinned "you"
 * rows go. Everything here copes with a gateway that doesn't send the newer
 * fields yet: a value it can't know comes back null and the UI leaves it out.
 */
import type { PointsCategory } from '@/features/points';
import type { Board, BoardMe, BoardRow } from '../api/leaderboardClient';

export const PAGE_SIZE = 25;
export const TOP_N = 10;

/** The source pills, in the order shown. Quests have no points yet. */
export const SOURCES: PointsCategory[] = [
  'resting_depth',
  'volume',
  'open_interest',
  'flp_vault',
  'referral',
  'bonus',
];

export type Delta = { kind: 'up' | 'down'; places: number } | { kind: 'same' } | { kind: 'new' };

/** A row's move against the baseline; null when there's nothing to compare. */
export function rowDelta(
  row: Pick<BoardRow, 'change' | 'new'>,
  hasBaseline: boolean
): Delta | null {
  if (!hasBaseline) return null;
  if (row.new) return { kind: 'new' };
  if (row.change === null || row.change === undefined) return null;
  if (row.change > 0) return { kind: 'up', places: row.change };
  if (row.change < 0) return { kind: 'down', places: -row.change };
  return { kind: 'same' };
}

export const hasBaseline = (board: Pick<Board, 'baseline'> | undefined): boolean =>
  !!board?.baseline;

/**
 * A row's points this week. A week board's points are the week's, so that
 * works on any gateway; the season board needs the newer field.
 */
export function weekPoints(
  row: Pick<BoardRow, 'points' | 'week_points'>,
  boardEpoch: number | null
): number | null {
  if (typeof row.week_points === 'number') return row.week_points;
  return boardEpoch !== null ? row.points : null;
}

/** Width of the faint bar behind a row, in percent: the leader's is 62. */
export function barPercent(points: number, leaderPoints: number | undefined): number {
  if (!leaderPoints || leaderPoints <= 0 || points <= 0) return 0;
  return Math.round(Math.min(1, points / leaderPoints) * 62);
}

export interface Chase {
  /** The rank above, and the points still missing to match it. */
  next: { rank: number; wallet: string; gap: number; percent: number } | null;
  /** Points missing to match rank 10; null inside the top 10. */
  top10Gap: number | null;
}

/**
 * How far `me` is from the next rank and from the top 10. The gateway sends
 * both; without them they come from `neighbours` (the rows around me) and
 * `tenth` (the row at rank 10), fetched the old way.
 */
export function chase(
  me: BoardMe | null | undefined,
  fallback: { neighbours?: BoardRow[]; tenth?: BoardRow } = {}
): Chase | null {
  if (!me || me.rank === null) return null;
  const rank = me.rank;
  let next: Chase['next'] = null;
  const above =
    me.next ?? (me.neighbours ?? fallback.neighbours ?? []).find(r => r.rank === rank - 1) ?? null;
  if (above && rank > 1) {
    const gap = Math.max(0, above.points - me.points);
    const percent = above.points > 0 ? Math.min(100, (me.points / above.points) * 100) : 100;
    next = { rank: above.rank, wallet: above.wallet, gap, percent: Math.floor(percent) };
  }
  let top10Gap: number | null = null;
  if (rank > TOP_N) {
    if (me.top10) top10Gap = Math.max(0, me.top10.gap);
    else if (fallback.tenth?.rank === TOP_N)
      top10Gap = Math.max(0, fallback.tenth.points - me.points);
  }
  return { next, top10Gap };
}

/** The rows around `me`, in rank order, from the gateway or the fallback read. */
export function neighbourRows(me: BoardMe | null | undefined, fallback?: BoardRow[]): BoardRow[] {
  if (!me || me.rank === null) return [];
  const rank = me.rank;
  return (me.neighbours ?? fallback ?? [])
    .filter(r => Math.abs(r.rank - rank) <= 1)
    .sort((a, b) => a.rank - b.rank);
}

/** The offset and limit that read the rows at rank - 1, rank and rank + 1. */
export function neighbourWindow(position: number): { offset: number; limit: number } {
  const offset = Math.max(0, position - 2);
  return { offset, limit: position - offset + 1 };
}

export interface Pinned {
  /** Above the page's rows or below them. */
  where: 'above' | 'below';
  rows: BoardRow[];
  /** Ranks skipped between the page and the pinned rows. */
  skipped: number;
}

/**
 * The pinned rows for a wallet that isn't on the page being shown: itself
 * with the rank either side, minus any row the page already has.
 */
export function pinnedRows(
  pageRows: BoardRow[],
  around: BoardRow[],
  wallet: string
): Pinned | null {
  if (!pageRows.length || !around.some(r => r.wallet === wallet)) return null;
  if (pageRows.some(r => r.wallet === wallet)) return null;
  const first = pageRows[0].rank;
  const last = pageRows[pageRows.length - 1].rank;
  const rows = around.filter(r => r.rank < first || r.rank > last);
  if (!rows.length) return null;
  if (rows[0].rank > last) return { where: 'below', rows, skipped: rows[0].rank - last - 1 };
  return { where: 'above', rows, skipped: first - rows[rows.length - 1].rank - 1 };
}

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));
export const pageOf = (position: number): number => Math.ceil(position / PAGE_SIZE);

/** "Top 10", "Top 100", "Top 1,000", else the top percent ("Top 12%"). */
export function standing(rank: number, total: number): string {
  for (const n of [10, 100, 1000]) if (rank <= n) return `Top ${n.toLocaleString('en-US')}`;
  return `Top ${Math.max(1, Math.ceil((rank / Math.max(total, rank)) * 100))}%`;
}

/** Each category's share of the week's points, in whole percent. */
export function mixShares(
  mix: { category: PointsCategory; points: number }[]
): { category: PointsCategory; percent: number }[] {
  const total = mix.reduce((s, m) => s + Math.max(0, m.points), 0);
  if (total <= 0) return [];
  return mix
    .filter(m => m.points > 0)
    .map(m => ({ category: m.category, percent: Math.round((m.points / total) * 100) }));
}
