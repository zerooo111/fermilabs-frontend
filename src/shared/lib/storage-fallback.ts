/**
 * storage-fallback.ts
 * Some browsers throw on any touch of localStorage or sessionStorage (all
 * cookies blocked, some in-app browsers). That used to crash the first render
 * and leave the boot splash up for good. Where a storage is blocked, this puts
 * an in-memory one in its place: the app works, and forgets on reload.
 *
 * Runs on import, so main.tsx imports it before anything that reads storage.
 */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: key => items.get(String(key)) ?? null,
    key: index => [...items.keys()][index] ?? null,
    removeItem: key => void items.delete(String(key)),
    setItem: (key, value) => void items.set(String(key), String(value)),
  };
}

export function replaceBlockedStorage(win: Window): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      // Throws where storage is blocked; null in some Android webviews.
      if (win[name]) continue;
    } catch {
      // Blocked: replaced below.
    }
    try {
      Object.defineProperty(win, name, { value: memoryStorage(), configurable: true });
    } catch {
      // Not replaceable here; nothing more to do.
    }
  }
}

if (typeof window !== 'undefined') replaceBlockedStorage(window);
