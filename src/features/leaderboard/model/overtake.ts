/**
 * The overtake moment: the page remembers the rank it last showed a wallet
 * on each board (in localStorage) and, when it comes back higher, says so
 * once. Nothing is shown on a first visit or when the rank fell.
 */
export interface Overtake {
  from: number;
  to: number;
  /** The move took the wallet into the top 10. */
  reachedTop10: boolean;
}

export function overtake(seen: number | null, rank: number | null): Overtake | null {
  if (seen === null || rank === null || rank >= seen) return null;
  return { from: seen, to: rank, reachedTop10: seen > 10 && rank <= 10 };
}

const key = (wallet: string, board: string) => `fermi:leaderboard:rank:${wallet}:${board}`;

export function readSeenRank(wallet: string, board: string): number | null {
  try {
    const n = Number.parseInt(localStorage.getItem(key(wallet, board)) ?? '', 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function writeSeenRank(wallet: string, board: string, rank: number | null) {
  try {
    if (rank === null) localStorage.removeItem(key(wallet, board));
    else localStorage.setItem(key(wallet, board), String(rank));
  } catch {
    // Storage is blocked: the moment just never shows.
  }
}
