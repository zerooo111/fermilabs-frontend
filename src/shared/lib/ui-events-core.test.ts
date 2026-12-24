import { describe, expect, it } from 'vitest';
import {
  Collector,
  MAX_BATCH_EVENTS,
  RAGE_CLICKS,
  RAGE_WINDOW_MS,
  RageClicks,
  SESSION_IDLE_MS,
  cleanProps,
  compilePatterns,
  describeError,
  isBrowserNoise,
  isExtensionError,
  routePattern,
  safeStorage,
  visiblePaints,
  type KV,
} from './ui-events-core';

function memory(): KV {
  const map = new Map<string, string>();
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

// Shared by every Collector in this file, like a real random id source.
let ids = 0;

function setup(overrides: { tab?: KV; browser?: KV; automated?: () => boolean } = {}) {
  const clock = { now: 1_000_000 };
  const queuedCounts: number[] = [];
  const collector = new Collector({
    app: 'trade',
    release: 'f8ceee3',
    now: () => clock.now,
    newId: () => `id-${String(++ids).padStart(8, '0')}`,
    tab: overrides.tab ?? memory(),
    browser: overrides.browser ?? memory(),
    sessionInfo: () => ({ landing: '/perps' }),
    automated: overrides.automated,
    onQueued: count => queuedCounts.push(count),
  });
  return { collector, clock, queuedCounts };
}

describe('Collector', () => {
  it('opens a session with session_start, then numbers events in order', () => {
    const { collector, queuedCounts } = setup();
    collector.setRoute('/perps/:id');
    collector.track('pageview', { market: 'SOL-PERP' });
    collector.track('wallet_connected');

    const [batch] = collector.drain();
    expect(batch.events.map(event => [event.name, event.seq])).toEqual([
      ['session_start', 0],
      ['pageview', 1],
      ['wallet_connected', 2],
    ]);
    expect(batch.events[0].props).toEqual({ landing: '/perps' });
    expect(batch.events[1]).toMatchObject({ route: '/perps/:id', props: { market: 'SOL-PERP' } });
    expect(batch.events[2].props).toBeUndefined();
    expect(batch).toMatchObject({ app: 'trade', release: 'f8ceee3', sent_at: 1_000_000 });
    expect(batch.session).not.toEqual(batch.anon);
    expect(queuedCounts).toEqual([2, 3]);
    expect(collector.drain()).toEqual([]);
  });

  it('keeps the session across a reload in the same tab, and the visitor across tabs', () => {
    const tab = memory();
    const browser = memory();
    const first = setup({ tab, browser });
    first.collector.track('a');
    const before = first.collector.drain()[0];

    // Same tab after a reload: a new Collector over the same storage.
    const reloaded = setup({ tab, browser });
    reloaded.collector.track('b');
    const after = reloaded.collector.drain()[0];
    expect(after.session).toBe(before.session);
    expect(after.anon).toBe(before.anon);
    expect(after.events.map(event => [event.name, event.seq])).toEqual([['b', 2]]);

    // Another tab: same visitor, its own session.
    const otherTab = setup({ browser });
    otherTab.collector.track('c');
    const other = otherTab.collector.drain()[0];
    expect(other.anon).toBe(before.anon);
    expect(other.session).not.toBe(before.session);
    expect(other.events[0].name).toBe('session_start');
  });

  it('starts a new session after 30 idle minutes', () => {
    const { collector, clock } = setup();
    collector.track('a');
    clock.now += SESSION_IDLE_MS - 1;
    collector.track('still_same');
    const first = collector.drain()[0];
    expect(first.events.map(event => event.name)).toEqual(['session_start', 'a', 'still_same']);

    clock.now += SESSION_IDLE_MS + 1;
    collector.track('back');
    const second = collector.drain()[0];
    expect(second.session).not.toBe(first.session);
    expect(second.events.map(event => [event.name, event.seq])).toEqual([
      ['session_start', 0],
      ['back', 1],
    ]);
  });

  it('sends the wallet, and its token only when there is one', () => {
    const { collector } = setup();
    collector.setAuthSource(wallet => (wallet === 'walletA' ? 'token-a' : null));

    collector.track('anonymous');
    expect(collector.drain()[0]).not.toHaveProperty('wallet');

    collector.setWallet('walletA');
    collector.track('x');
    expect(collector.drain()[0]).toMatchObject({ wallet: 'walletA', auth: 'token-a' });

    collector.setWallet('walletB');
    collector.track('x');
    const claimed = collector.drain()[0];
    expect(claimed.wallet).toBe('walletB');
    expect(claimed).not.toHaveProperty('auth');

    collector.setWallet(null);
    collector.track('x');
    expect(collector.drain()[0]).not.toHaveProperty('wallet');
  });

  it('survives a token source that throws', () => {
    const { collector } = setup();
    collector.setAuthSource(() => {
      throw new Error('storage blocked');
    });
    collector.setWallet('walletA');
    collector.track('x');
    const batch = collector.drain()[0];
    expect(batch.wallet).toBe('walletA');
    expect(batch).not.toHaveProperty('auth');
  });

  it('flags every batch from a scripted browser, and none from a person', () => {
    const person = setup();
    person.collector.track('x');
    expect(person.collector.drain()[0]).not.toHaveProperty('automated');

    const scripted = setup({ automated: () => true });
    for (let i = 0; i < MAX_BATCH_EVENTS + 1; i++) scripted.collector.track('x');
    const batches = scripted.collector.drain();
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.every(batch => batch.automated === true)).toBe(true);

    const broken = setup({
      automated: () => {
        throw new Error('navigator blocked');
      },
    });
    broken.collector.track('x');
    expect(broken.collector.drain()[0]).not.toHaveProperty('automated');
  });

  it('splits a long queue into batches the gateway accepts', () => {
    const { collector } = setup();
    for (let i = 0; i < MAX_BATCH_EVENTS + 10; i += 1) collector.track('tick');
    const batches = collector.drain();
    // +1 for session_start
    expect(batches.map(batch => batch.events.length)).toEqual([MAX_BATCH_EVENTS, 11]);
    expect(batches[0].session).toBe(batches[1].session);
  });

  it('drops the oldest events when nothing is draining the queue', () => {
    const { collector } = setup();
    for (let i = 0; i < 700; i += 1) collector.track('tick', { i });
    expect(collector.queued).toBe(500);
    const events = collector.drain().flatMap(batch => batch.events);
    expect(events[events.length - 1].props).toEqual({ i: 699 });
  });

  it('reports one looping error a few times, not thousands', () => {
    const { collector } = setup();
    for (let i = 0; i < 100; i += 1) {
      collector.trackError({ kind: 'window', error: new TypeError('x is undefined') });
    }
    collector.trackError({ kind: 'promise', error: new TypeError('x is undefined') });
    const errors = collector
      .drain()
      .flatMap(batch => batch.events)
      .filter(event => event.name === 'error');
    expect(errors).toHaveLength(6);
    expect(errors[0].props).toMatchObject({
      kind: 'window',
      type: 'TypeError',
      message: 'x is undefined',
    });
    expect(String(errors[0].props?.stack)).toContain('TypeError');
  });

  it('caps the total errors reported from one page load', () => {
    const { collector } = setup();
    for (let i = 0; i < 200; i += 1) {
      collector.trackError({ kind: 'window', error: new Error(`distinct failure ${i}`) });
    }
    const events = collector.drain().flatMap(batch => batch.events);
    expect(events.filter(event => event.name === 'error')).toHaveLength(50);
  });

  it('exposes the session id only once a session exists', () => {
    const { collector } = setup();
    expect(collector.sessionId).toBeUndefined();
    collector.track('a');
    expect(collector.sessionId).toBe(collector.drain()[0].session);
  });
});

describe('cleanProps', () => {
  it('passes plain props through and drops empties', () => {
    expect(cleanProps({ market: 'SOL-PERP', size: 1.5, ok: true, gone: undefined })).toEqual({
      market: 'SOL-PERP',
      size: 1.5,
      ok: true,
    });
    expect(cleanProps(undefined)).toBeUndefined();
    expect(cleanProps(null)).toBeUndefined();
    expect(cleanProps({})).toBeUndefined();
    expect(cleanProps('text')).toBeUndefined();
    expect(cleanProps([1, 2])).toBeUndefined();
  });

  it('makes bigints and errors serializable', () => {
    expect(cleanProps({ lots: 12n, cause: new Error('boom') })).toEqual({
      lots: '12',
      cause: 'boom',
    });
  });

  it('cuts long strings and replaces props that are still too large', () => {
    const cut = cleanProps({ stack: 'x'.repeat(10_000) });
    expect((cut?.stack as string).length).toBe(4000);
    expect(cleanProps({ a: 'x'.repeat(4000), b: 'y'.repeat(4000) })).toEqual({
      dropped_props: 'too_large',
    });
    // Counted in bytes, not characters: 3000 three-byte characters don't fit.
    expect(cleanProps({ a: '€'.repeat(3000) })).toEqual({ dropped_props: 'too_large' });
  });

  it('does not throw on a circular structure', () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(cleanProps(loop)).toEqual({ dropped_props: 'unserializable' });
  });
});

describe('describeError', () => {
  it('handles whatever was thrown', () => {
    expect(describeError({ kind: 'promise', error: 'plain string' })).toEqual({
      kind: 'promise',
      type: 'String',
      message: 'plain string',
    });
    expect(
      describeError({ kind: 'api', error: { status: 502 }, extra: { endpoint: '/x' } })
    ).toEqual({ endpoint: '/x', kind: 'api', type: 'object', message: '{"status":502}' });
    expect(describeError({ kind: 'promise', error: undefined })).toMatchObject({
      type: 'undefined',
      message: 'undefined',
    });
  });

  it('never lets extra override the kind, and bounds the message', () => {
    const props = describeError({
      kind: 'tx',
      error: new Error('m'.repeat(2000)),
      extra: { kind: 'spoofed' },
    });
    expect(props.kind).toBe('tx');
    expect((props.message as string).length).toBe(500);
  });
});

describe('RageClicks', () => {
  it('reports a burst of clicks on one thing, once', () => {
    const rage = new RageClicks();
    expect(rage.click('button: Deposit', 100, 100, 0)).toBeNull();
    expect(rage.click('button: Deposit', 102, 99, 200)).toBeNull();
    expect(rage.click('button: Deposit', 101, 101, 400)).toBe(RAGE_CLICKS);
    // Still hammering: the same burst, not a new report per click.
    expect(rage.click('button: Deposit', 101, 101, 600)).toBeNull();
    expect(rage.click('button: Deposit', 101, 101, 800)).toBeNull();
  });

  it('starts over after a pause, on another target, or somewhere else', () => {
    const rage = new RageClicks();
    rage.click('button: Deposit', 100, 100, 0);
    rage.click('button: Deposit', 100, 100, 200);
    expect(rage.click('button: Deposit', 100, 100, 200 + RAGE_WINDOW_MS + 1)).toBeNull();

    rage.click('button: Deposit', 100, 100, 5000);
    rage.click('button: Deposit', 100, 100, 5100);
    expect(rage.click('button: Withdraw', 100, 100, 5200)).toBeNull();

    // A stepper clicked three times quickly in three places is not rage.
    rage.click('td', 10, 10, 9000);
    rage.click('td', 200, 10, 9100);
    expect(rage.click('td', 400, 10, 9200)).toBeNull();
  });

  it('reports again for a new burst', () => {
    const rage = new RageClicks();
    for (const t of [0, 100, 200]) rage.click('a: Docs', 5, 5, t);
    const later = 60_000;
    expect(rage.click('a: Docs', 5, 5, later)).toBeNull();
    expect(rage.click('a: Docs', 5, 5, later + 100)).toBeNull();
    expect(rage.click('a: Docs', 5, 5, later + 200)).toBe(RAGE_CLICKS);
  });

  it('ignores slow, deliberate clicking', () => {
    const rage = new RageClicks();
    for (const t of [0, 700, 1400, 2100, 2800]) {
      expect(rage.click('button: +', 5, 5, t)).toBeNull();
    }
  });
});

describe('isBrowserNoise', () => {
  it('drops the ResizeObserver loop notices', () => {
    // The real report: Chrome 159 on Android, vault page, no stack.
    expect(isBrowserNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(
      true
    );
    expect(isBrowserNoise('ResizeObserver loop limit exceeded')).toBe(true);
  });

  it('keeps everything else', () => {
    expect(isBrowserNoise(undefined)).toBe(false);
    expect(isBrowserNoise('')).toBe(false);
    expect(isBrowserNoise('TypeError: Cannot read properties of undefined')).toBe(false);
    // Only the browser's own notice, not an app error that mentions it.
    expect(
      isBrowserNoise('Error: ResizeObserver loop completed with undelivered notifications.')
    ).toBe(false);
  });
});

describe('isExtensionError', () => {
  const origin = 'https://app.fermi.trade';

  it('drops an error raised inside an extension script', () => {
    // The real report this rule was written for: a wallet extension injecting itself.
    const stack = [
      'TypeError: Cannot redefine property: ethereum',
      '    at Object.defineProperty (<anonymous>)',
      '    at t.inject (chrome-extension://bfnaelmomeimhlpmgjnjophhpkkoljpa/evmAsk.js:76:5259)',
    ].join('\n');
    expect(
      isExtensionError(
        stack,
        'chrome-extension://bfnaelmomeimhlpmgjnjophhpkkoljpa/evmAsk.js',
        origin
      )
    ).toBe(true);
    // The browser names the script even when the thrown value has no stack.
    expect(isExtensionError(undefined, 'moz-extension://2f1c/content.js', origin)).toBe(true);
    expect(
      isExtensionError('Error: x\n    at webkit-masked-url://hidden/:1:2', undefined, origin)
    ).toBe(true);
  });

  it('keeps our own errors', () => {
    const ours = `Error: No markets found!\n    at loadMarkets (${origin}/assets/index-DXtX8DW6.js:50:17359)`;
    expect(isExtensionError(ours, `${origin}/assets/index-DXtX8DW6.js`, origin)).toBe(false);
    expect(isExtensionError(undefined, undefined, origin)).toBe(false);
    expect(isExtensionError('Error: plain, no frames', '', origin)).toBe(false);
  });

  it('keeps an extension error that came through a call we made', () => {
    const stack = [
      'Error: User rejected the request.',
      '    at sign (chrome-extension://bfnaelmomeimhlpmgjnjophhpkkoljpa/contentScript.js:2:100)',
      `    at placeOrder (${origin}/assets/perps-B81x.js:12:3391)`,
    ].join('\n');
    expect(isExtensionError(stack, undefined, origin)).toBe(false);
  });
});

describe('isExtensionError on fetch', () => {
  const origin = 'https://app.fermi.trade';
  const wrapper =
    '    at s.fetch (chrome-extension://pphgdbgldlmicfdkhondlafkiomnelnk/requests.js:1:3633)';
  const ours = `    at retriableRequest (${origin}/assets/module-BreoFqpV.js:4:39037)`;

  it("drops the rejection an extension's fetch wrapper leaves behind", () => {
    const stack = ['TypeError: Failed to fetch', wrapper, ours].join('\n');
    expect(isExtensionError(stack, undefined, origin)).toBe(true);
  });

  it('keeps a failed request of ours, and other errors from the wrapper', () => {
    const direct = ['TypeError: Failed to fetch', ours, wrapper].join('\n');
    expect(isExtensionError(direct, undefined, origin)).toBe(false);
    const other = ['TypeError: x is not a function', wrapper, ours].join('\n');
    expect(isExtensionError(other, undefined, origin)).toBe(false);
  });
});

describe('routePattern', () => {
  const routes = compilePatterns([
    '/',
    '/perps',
    '/perps/:id',
    '/vaults/:network/:address',
    '/points/docs',
    '/points/:wallet',
  ]);

  it('maps a path to its pattern', () => {
    expect(routePattern('/', routes)).toBe('/');
    expect(routePattern('/perps', routes)).toBe('/perps');
    expect(routePattern('/perps/', routes)).toBe('/perps');
    expect(routePattern('/perps/SOL-PERP', routes)).toBe('/perps/:id');
    expect(
      routePattern('/vaults/mainnet/9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin', routes)
    ).toBe('/vaults/:network/:address');
  });

  it('prefers a literal route listed before a parameter one', () => {
    expect(routePattern('/points/docs', routes)).toBe('/points/docs');
    expect(routePattern('/points/9xQeWvG8', routes)).toBe('/points/:wallet');
  });

  it('keeps unknown paths out of the route column', () => {
    expect(routePattern('/wp-admin/setup.php', routes)).toBe('(other)');
    expect(routePattern('/perps/a/b', routes)).toBe('(other)');
  });
});

describe('safeStorage', () => {
  it('falls back to memory when the real storage throws', () => {
    const blocked = safeStorage(() => {
      throw new Error('SecurityError');
    });
    blocked.setItem('k', 'v');
    expect(blocked.getItem('k')).toBe('v');

    const throwing = safeStorage(() => ({
      getItem: () => {
        throw new Error('nope');
      },
      setItem: () => {
        throw new Error('quota');
      },
    }));
    throwing.setItem('k', 'v');
    expect(throwing.getItem('k')).toBe('v');
    expect(throwing.getItem('missing')).toBeNull();
  });
});

describe('visiblePaints', () => {
  it('reports both timings for a page that was never hidden', () => {
    expect(visiblePaints(Infinity, 812.4, [900, 1620.6])).toEqual({ fcp_ms: 812, lcp_ms: 1621 });
  });

  it('reports no paint for a tab opened in the background', () => {
    // Started hidden; painted eight minutes later when the user came to it.
    expect(visiblePaints(0, 481576, [481576])).toEqual({});
  });

  it('keeps what was painted before the page was hidden mid-load', () => {
    // Hidden at 2 s: the first paint and the first candidate count, the
    // candidate painted after coming back does not.
    expect(visiblePaints(2000, 900, [1100, 47044])).toEqual({ fcp_ms: 900, lcp_ms: 1100 });
  });

  it('reports nothing when the browser gave no paint entries', () => {
    expect(visiblePaints(Infinity, undefined, [])).toEqual({});
  });
});
