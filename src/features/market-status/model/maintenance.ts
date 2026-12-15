import { useEffect, useState } from 'react';

/**
 * The announced maintenance window, shown as a bar above every page (except
 * the points pages) until it ends. Edit this one constant for the next one,
 * or set `end` in the past to hide the bar.
 *
 * 2026-12-16: markets 3–8 (RWA perps) are created and the relayer restarts;
 * order intake pauses on SOL/ETH/BTC meanwhile. The pause itself is read from
 * chain (trading-state.ts), so the ticket locks on its own; this bar only
 * warns ahead of it.
 */
export const MAINTENANCE_WINDOW = {
  id: '2026-12-16-rwa-cutover',
  /** Shown from deploy until `end`. */
  end: Date.parse('2026-12-16T17:00:00Z'),
  message: 'Trading pauses about 16:00–17:00 UTC for a market upgrade.',
} as const;

export function isMaintenanceAnnounced(nowMs: number): boolean {
  return nowMs < MAINTENANCE_WINDOW.end;
}

/** True until the window ends; flips on its own at `end`. */
export function useMaintenanceAnnounced(): boolean {
  const [active, setActive] = useState(() => isMaintenanceAnnounced(Date.now()));
  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(
      () => setActive(false),
      Math.max(0, MAINTENANCE_WINDOW.end - Date.now())
    );
    return () => window.clearTimeout(id);
  }, [active]);
  return active;
}
