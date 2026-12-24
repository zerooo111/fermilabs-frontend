import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A page with just what the reload touches. Each test gets a fresh module, so no reload is under way. */
async function page() {
  vi.resetModules();
  const store = new Map<string, string>();
  const win = Object.assign(new EventTarget(), { location: { reload: vi.fn() } });
  vi.stubGlobal('window', win);
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  const chunks = await import('./chunk-reload');
  const onReload = vi.fn();
  chunks.reloadOnMissingChunk(onReload);
  const fail = () => {
    const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
      payload: new Error('Failed to fetch dynamically imported module: /assets/index-a1.js'),
    });
    win.dispatchEvent(event);
    return event;
  };
  return { ...chunks, onReload, fail, reload: win.location.reload };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('reloadOnMissingChunk', () => {
  it('reloads once and says which chunk was missing', async () => {
    const { fail, reload, onReload, isChunkReloading } = await page();
    expect(isChunkReloading()).toBe(false);
    expect(fail().defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(onReload).toHaveBeenCalledWith(expect.stringContaining('/assets/index-a1.js'));
    expect(isChunkReloading()).toBe(true);
  });

  it('lets the import fail when it already reloaded moments ago', async () => {
    const { fail, reload } = await page();
    fail();
    expect(fail().defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('moduleOrReload', () => {
  it('passes a loaded module and a failed import through', async () => {
    const { moduleOrReload } = await page();
    await expect(moduleOrReload(async () => 'module')).resolves.toBe('module');
    await expect(moduleOrReload(() => Promise.reject(new Error('gone')))).rejects.toThrow('gone');
  });

  it('waits out the reload when the import came back empty, then gives up', async () => {
    const { moduleOrReload } = await page();
    const settled = vi.fn();
    const result = moduleOrReload(async () => undefined, 5_000).catch(settled);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(settled).toHaveBeenCalledTimes(1);
  });
});
