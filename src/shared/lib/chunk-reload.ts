/**
 * chunk-reload.ts
 * What happens when a lazy chunk fails to load.
 *
 * That happens when a tab outlives a deploy (the chunk's hashed name is gone
 * and Cloudflare answers with index.html) or during a deploy's rollout. The
 * page reloads to pick up the current build. The timestamp guard allows one
 * reload per 10s, so a chunk that is genuinely broken can't loop; inside that
 * window the import fails like any other and the error boundary shows it.
 */
import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'chunk-reload-at';
const RELOAD_GUARD_MS = 10_000;

let reloading = false;

/**
 * True once a reload for a missing chunk is under way. Vite has by then
 * resolved the import with `undefined`, so whatever used it may throw in the
 * moment before the page goes away.
 */
export const isChunkReloading = (): boolean => reloading;

/** Starts reloading on missing chunks. `onReload` gets the loader's message, which names the chunk. */
export function reloadOnMissingChunk(onReload: (message: string) => void): void {
  window.addEventListener('vite:preloadError', event => {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY));
      if (last && Date.now() - last < RELOAD_GUARD_MS) return;
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
      // Storage blocked: without the guard a reload could loop, so let it surface
      return;
    }
    event.preventDefault();
    reloading = true;
    onReload(event.payload?.message ?? '');
    window.location.reload();
  });
}

/**
 * The loaded module, or a wait for the page to go away when there is none
 * because it is reloading. It gives up after a while, in case it never does.
 */
export async function moduleOrReload<M>(
  load: () => Promise<M | undefined>,
  giveUpMs = RELOAD_GUARD_MS
): Promise<M> {
  const module = await load();
  if (module !== undefined) return module;
  return new Promise<M>((_, reject) => {
    setTimeout(() => reject(new Error('Part of the page failed to load')), giveUpMs);
  });
}

/**
 * `React.lazy` that keeps showing its Suspense fallback while the page reloads
 * for a missing chunk. Plain `lazy` reads `.default` of the `undefined` import
 * and crashes to the error boundary first.
 */

export function lazyChunk<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => moduleOrReload(load));
}
