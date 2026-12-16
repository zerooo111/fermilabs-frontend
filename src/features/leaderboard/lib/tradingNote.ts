/**
 * The words of the note under a trading board's controls: what the ranked
 * number means, and which accounts are left off the board and why.
 */
import type { Board } from '../api/leaderboardClient';
import type { MetricId } from '../model/metric';

type Trading = NonNullable<Board['trading']>;

/** What the board's number counts, in one or two plain sentences. */
export function metricDefinition(metric: MetricId, sides: Trading['sides']): string | null {
  const taker = sides === 'taker';
  switch (metric) {
    case 'volume':
      return taker
        ? "Volume is the USD value of trades each wallet took (market orders and limit orders that filled on arrival). Fills of resting orders aren't counted yet."
        : 'Volume is the USD value of every trade the wallet was part of.';
    case 'trades':
      return taker
        ? "A trade is one order that filled as taker, however many resting orders it matched. Fills of resting orders aren't counted yet."
        : 'A trade is one fill the wallet was part of, as taker or as a resting order.';
    case 'pnl':
      return 'PnL is realised profit and loss in USD.';
    default:
      return null;
  }
}

/** "a", "a and b", "a, b and c". */
function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const REASON_LABELS: Record<string, string> = {
  vault: 'FLP vault',
  configured: 'Run by Fermi',
  synthetic: 'Synthetic liquidity',
};

/** A short name for why an account is left off: "FLP vault", "Run by Fermi". */
export const reasonLabel = (reason: string): string => REASON_LABELS[reason] ?? 'Other';

/**
 * "Not ranked: the FLP vault's own account, 2 accounts run by Fermi and
 * synthetic liquidity." Counts, never addresses. Null when nothing is left off.
 */
export function excludedSummary(excluded: Trading['excluded']): string | null {
  if (!excluded.length) return null;
  const n = (reason: string) => excluded.filter(e => e.reason === reason).length;
  const vaults = n('vault');
  const configured = n('configured');
  const other = excluded.length - vaults - configured - n('synthetic');
  const parts = [
    vaults === 1 ? "the FLP vault's own account" : vaults > 1 ? `${vaults} vault accounts` : null,
    configured === 1
      ? '1 account run by Fermi'
      : configured > 1
        ? `${configured} accounts run by Fermi`
        : null,
    n('synthetic') > 0 ? 'synthetic liquidity' : null,
    other === 1 ? '1 other account' : other > 1 ? `${other} other accounts` : null,
  ].filter((p): p is string => p !== null);
  return `Not ranked: ${list(parts)}.`;
}
