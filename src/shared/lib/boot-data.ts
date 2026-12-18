/**
 * boot-data.ts
 * index.html starts the first gateway requests while the bundle is still
 * downloading and parks the promises on `window.__fermiBoot`, so the data is
 * usually waiting by the time the app asks for it. The first caller takes the
 * promise; every later call gets null and fetches as usual.
 */
import { config } from '@/shared/config/constants';

type BootKey = 'config' | 'markets';

interface BootData {
  /** Gateway the requests went to; a mismatch with the app's means don't use them. */
  gateway: string;
  /** `Date.now()` when the requests were started. */
  at: number;
  config?: Promise<unknown>;
  markets?: Promise<unknown>;
}

declare global {
  interface Window {
    __fermiBoot?: BootData;
  }
}

// A response this old is no better than a fresh request (the page sat on a
// route that never asked for it).
const MAX_AGE_MS = 30_000;

/**
 * The response body index.html fetched for `key`, or null when there is none,
 * it was already taken, it is stale or it failed. Null means: fetch it yourself.
 */
export async function takeBootData<T>(key: BootKey): Promise<T | null> {
  const boot = typeof window !== 'undefined' ? window.__fermiBoot : undefined;
  const pending = boot?.[key];
  if (!boot || !pending) return null;
  delete boot[key];
  if (boot.gateway !== config.devnet.gatewayUrl) return null;
  if (Date.now() - boot.at > MAX_AGE_MS) return null;
  try {
    return (await pending) as T;
  } catch {
    return null;
  }
}
