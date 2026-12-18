import { useEffect, useState } from 'react';
import { config, API_ROUTES_V2 } from '@/shared/config/constants';

const INTERVAL_MS = 15_000;
const TIMEOUT_MS = 5_000;
// The first sample is taken while the page is still opening its connection and
// pulling its initial data, so it reads high. These follow-ups replace it within
// seconds instead of leaving it on screen until the next regular probe.
const WARMUP_DELAYS_MS = [2_000, 5_000];

/**
 * Round-trip time to the gateway's health endpoint, sampled every 15s while the
 * tab is visible, with two extra samples just after load. The SSE feed is
 * one-way, so it can't report latency itself.
 * Returns null until the first sample lands and after a failed probe.
 */
export function useGatewayLatency(): number | null {
  const [latency, setLatency] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Only the most recently started probe may report, so a slow early sample
    // can't land after, and overwrite, a newer one.
    let latest = 0;
    const url = `${config.devnet.gatewayUrl}${API_ROUTES_V2.healthz}`;

    const probe = async () => {
      if (document.visibilityState !== 'visible') return;
      const id = ++latest;
      const start = performance.now();
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(String(res.status));
        if (!cancelled && id === latest) setLatency(performance.now() - start);
      } catch {
        if (!cancelled && id === latest) setLatency(null);
      }
    };

    probe();
    const warmups = WARMUP_DELAYS_MS.map(delay => window.setTimeout(probe, delay));
    const interval = window.setInterval(probe, INTERVAL_MS);
    document.addEventListener('visibilitychange', probe);
    return () => {
      cancelled = true;
      warmups.forEach(timer => window.clearTimeout(timer));
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', probe);
    };
  }, []);

  return latency;
}
