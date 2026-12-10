/**
 * Order expiry: the gateway sends `expiry_timestamp` in unix SECONDS, with 0 /
 * absent meaning good-till-cancel. `Order.expiry` holds it in ms (0 = GTC).
 */

// Past this a timestamp can only be ms (1e12 s is the year 33658).
const MS_THRESHOLD = 1e12;

/** `expiry_timestamp` (unix seconds, number or numeric string) → ms; 0 = GTC. */
export function expiryToMs(raw: unknown): number {
  const n = typeof raw === 'string' ? Number(raw) : typeof raw === 'number' ? raw : NaN;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n >= MS_THRESHOLD ? n : n * 1000;
}

/** True once a timed order's expiry has passed; GTC orders never expire. */
export function isExpired(expiryMs: number, nowMs: number): boolean {
  return expiryMs > 0 && expiryMs <= nowMs;
}

/** "in 45s", "in 12m", "in 1h 05m", "in 3d 4h", or "Expired". */
export function formatExpiryRelative(expiryMs: number, nowMs: number): string {
  const s = Math.floor((expiryMs - nowMs) / 1000);
  if (s <= 0) return 'Expired';
  if (s < 60) return `in ${s}s`;
  if (s < 3600) return `in ${Math.floor(s / 60)}m`;
  if (s < 86_400) {
    return `in ${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
  }
  return `in ${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
}

/** "2026-12-10 08:50:18 UTC". */
export function formatExpiryUtc(expiryMs: number): string {
  return `${new Date(expiryMs).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}
