/**
 * ui-events-core.ts
 * The part of our own analytics client that needs no browser: sessions, the
 * event queue, and the shape of a batch for the gateway's `POST /v1/e`
 * (documented in fermi-api-gateway/docs/ui-analytics.md). `ui-events.ts` wires
 * it to the page. Everything the outside world provides (clock, storage, ids)
 * comes in through `CollectorDeps`, so this file runs under vitest in node.
 */

/** The slice of `Storage` used here. */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface WireEvent {
  name: string;
  /** Client clock, ms. */
  ts: number;
  /** Position in the session. */
  seq: number;
  /** Route pattern, e.g. `/perps/:id`. */
  route?: string;
  props?: Record<string, unknown>;
}

export interface Batch {
  app: string;
  session: string;
  anon: string;
  wallet?: string;
  /** The wallet's session token; makes `wallet` verified on the gateway. */
  auth?: string;
  release: string;
  sent_at: number;
  /** A script is driving this browser; the gateway files the batch under bots. */
  automated?: true;
  events: WireEvent[];
}

export interface ErrorReport {
  /** Where it was caught: boundary | window | promise | api | tx. */
  kind: string;
  error: unknown;
  extra?: Record<string, unknown>;
}

export interface CollectorDeps {
  app: string;
  release: string;
  now: () => number;
  newId: () => string;
  /** Per-tab storage (sessionStorage): the session id and its counter. */
  tab: KV;
  /** Per-browser storage (localStorage): the visitor id. */
  browser: KV;
  /** Extra props for `session_start` (referrer, viewport, ...). */
  sessionInfo?: () => Record<string, unknown>;
  /** Whether a script is driving the browser (`navigator.webdriver`). */
  automated?: () => boolean;
  /** Called when an event is queued, so the page can schedule a flush. */
  onQueued?: (queued: number) => void;
}

/** The gateway takes at most this many events in one batch. */
export const MAX_BATCH_EVENTS = 50;
/** Gateway limit is 8192 bytes of serialized props; stay under it. */
export const MAX_PROPS_BYTES = 7000;
/** A tab idle this long starts a new session on its next event. */
export const SESSION_IDLE_MS = 30 * 60 * 1000;
/** Events waiting to be sent. Past this the oldest are dropped. */
const MAX_QUEUED = 500;
const MAX_STRING = 4000;
/** One broken render loop must not turn into thousands of reports. */
const MAX_REPORTS_PER_ERROR = 5;
const MAX_ERROR_REPORTS = 50;

const SESSION_KEY = 'fermi.ui.session';
const ANON_KEY = 'fermi.ui.anon';

/** A storage that never throws: falls back to memory when the real one is blocked. */
export function safeStorage(pick: () => KV | undefined): KV {
  const memory = new Map<string, string>();
  let real: KV | undefined;
  try {
    real = pick();
  } catch {
    real = undefined;
  }
  return {
    getItem(key) {
      try {
        return real?.getItem(key) ?? memory.get(key) ?? null;
      } catch {
        return memory.get(key) ?? null;
      }
    },
    setItem(key, value) {
      memory.set(key, value);
      try {
        real?.setItem(key, value);
      } catch {
        // Private mode or quota: memory still has it for this page load.
      }
    },
  };
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Makes props safe to send: plain JSON, long strings cut, and small enough for
 * the gateway. Props that still don't fit are replaced, not sent broken.
 */
export function cleanProps(props: unknown): Record<string, unknown> | undefined {
  if (!props || typeof props !== 'object' || Array.isArray(props)) return undefined;
  let json: string;
  try {
    json = JSON.stringify(props, (_key, value: unknown) => {
      if (typeof value === 'string')
        return value.length > MAX_STRING ? value.slice(0, MAX_STRING) : value;
      if (typeof value === 'bigint') return value.toString();
      if (value instanceof Error) return value.message;
      return value;
    });
  } catch {
    // Circular structure.
    return { dropped_props: 'unserializable' };
  }
  if (json === '{}') return undefined;
  if (byteLength(json) > MAX_PROPS_BYTES) return { dropped_props: 'too_large' };
  return JSON.parse(json) as Record<string, unknown>;
}

/** Turns anything thrown into the props of an `error` event. */
export function describeError(report: ErrorReport): Record<string, unknown> {
  const { error, kind, extra } = report;
  let type = 'Error';
  let message: string;
  let stack: string | undefined;
  if (error instanceof Error) {
    type = error.name || 'Error';
    message = error.message;
    stack = error.stack;
  } else if (typeof error === 'string') {
    type = 'String';
    message = error;
  } else {
    type = typeof error;
    try {
      message = JSON.stringify(error) ?? String(error);
    } catch {
      message = String(error);
    }
  }
  return {
    ...extra,
    kind,
    type,
    message: message.slice(0, 500),
    ...(stack ? { stack: stack.slice(0, MAX_STRING) } : {}),
  };
}

/** Script URLs that belong to a browser extension (Safari hides its own behind the last one). */
const EXTENSION_URL =
  /\b(?:chrome|moz|safari-web|safari|ms-browser)-extension:\/\/|webkit-masked-url:\/\//i;

/**
 * Whether an uncaught error came from a browser extension's own script and
 * never passed through our code: a wallet extension failing to inject itself,
 * a password manager tripping over the page. Those say nothing about the app.
 * An extension error that surfaces through a call we made has our frames in
 * its stack and is kept, with one exception: some extensions replace
 * `window.fetch`, and when a request fails their wrapper leaves a rejection of
 * its own unhandled, on top of the one our code gets and deals with.
 *
 * `source` is the script the browser blames (`ErrorEvent.filename`), `origin`
 * is the page's own origin.
 */
export function isExtensionError(
  stack: string | undefined,
  source: string | undefined,
  origin: string
): boolean {
  const where = `${source ?? ''}\n${stack ?? ''}`;
  if (!EXTENSION_URL.test(where)) return false;
  return !(origin && where.includes(origin)) || EXTENSION_FETCH.test(stack ?? '');
}

/** A failed request whose innermost frame is an extension's script (Chrome's wording and stack format). */
const EXTENSION_FETCH = /^TypeError: Failed to fetch\n\s+at [^\n]*\b[a-z-]+-extension:\/\//;

/**
 * Whether an uncaught error is the browser talking about itself rather than
 * the app failing. "ResizeObserver loop completed with undelivered
 * notifications" (Chrome, Firefox; "ResizeObserver loop limit exceeded" in
 * older Chrome) means an observer's callback resized something and the
 * browser held the follow-up notifications for the next frame. Nothing
 * breaks, it carries no stack, and charts and resizable panels set it off
 * on ordinary layout changes.
 */
export function isBrowserNoise(message: string | undefined): boolean {
  return BROWSER_NOISE.test(message ?? '');
}

const BROWSER_NOISE =
  /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/;

/** Clicks on one spot this close together in time and space are one burst. */
export const RAGE_WINDOW_MS = 1000;
const RAGE_RADIUS_PX = 40;
/** This many clicks in a burst is someone hammering on something. */
export const RAGE_CLICKS = 3;

/**
 * Spots repeated clicking on the same thing: a control that looks broken, or
 * slow, or not a control at all. Feed it every click; it answers once per
 * burst, on the click that makes it one, with how many clicks there were.
 */
export class RageClicks {
  private target: string | undefined;
  private times: number[] = [];
  private x = 0;
  private y = 0;
  private reported = false;

  click(target: string, x: number, y: number, now: number): number | null {
    const sameSpot =
      target === this.target &&
      Math.abs(x - this.x) <= RAGE_RADIUS_PX &&
      Math.abs(y - this.y) <= RAGE_RADIUS_PX;
    const last = this.times[this.times.length - 1];
    if (!sameSpot || last === undefined || now - last > RAGE_WINDOW_MS) {
      this.target = target;
      this.times = [];
      this.reported = false;
    }
    this.x = x;
    this.y = y;
    this.times.push(now);
    this.times = this.times.filter(t => now - t <= RAGE_WINDOW_MS);
    if (this.reported || this.times.length < RAGE_CLICKS) return null;
    this.reported = true;
    return this.times.length;
  }
}

interface StoredSession {
  id: string;
  seq: number;
  last: number;
}

export class Collector {
  private queue: WireEvent[] = [];
  private route: string | undefined;
  private wallet: string | undefined;
  private authSource: ((wallet: string) => string | null | undefined) | undefined;
  private errorCounts = new Map<string, number>();
  private errorTotal = 0;
  private anon: string | undefined;
  private current: StoredSession | undefined;

  constructor(private readonly deps: CollectorDeps) {}

  /** The current session id, without starting or extending a session. */
  get sessionId(): string | undefined {
    return (this.current ?? this.readSession())?.id;
  }

  get queued(): number {
    return this.queue.length;
  }

  setRoute(pattern: string | undefined): void {
    this.route = pattern;
  }

  setWallet(wallet: string | null | undefined): void {
    this.wallet = wallet || undefined;
  }

  /** Where to find a wallet's session token at send time. */
  setAuthSource(source: (wallet: string) => string | null | undefined): void {
    this.authSource = source;
  }

  track(name: string, props?: unknown): void {
    const now = this.deps.now();
    const session = this.touch(now);
    if (session.started) {
      this.push({
        name: 'session_start',
        ts: now,
        seq: session.seq - 1,
        route: this.route,
        props: cleanProps(this.deps.sessionInfo?.()),
      });
    }
    this.push({ name, ts: now, seq: session.seq, route: this.route, props: cleanProps(props) });
    this.deps.onQueued?.(this.queue.length);
  }

  trackError(report: ErrorReport): void {
    const props = describeError(report);
    const key = `${props.kind}|${props.type}|${props.message}`;
    const seen = this.errorCounts.get(key) ?? 0;
    if (seen >= MAX_REPORTS_PER_ERROR || this.errorTotal >= MAX_ERROR_REPORTS) return;
    this.errorCounts.set(key, seen + 1);
    this.errorTotal += 1;
    this.track('error', props);
  }

  /** Empties the queue into batches ready to send. */
  drain(): Batch[] {
    if (this.queue.length === 0) return [];
    const session = this.current ?? this.readSession();
    if (!session) return [];
    const events = this.queue;
    this.queue = [];

    let auth: string | undefined;
    if (this.wallet) {
      try {
        auth = this.authSource?.(this.wallet) || undefined;
      } catch {
        auth = undefined;
      }
    }

    let automated = false;
    try {
      automated = this.deps.automated?.() === true;
    } catch {
      automated = false;
    }

    const batches: Batch[] = [];
    for (let i = 0; i < events.length; i += MAX_BATCH_EVENTS) {
      batches.push({
        app: this.deps.app,
        session: session.id,
        anon: this.anonId(),
        ...(this.wallet ? { wallet: this.wallet } : {}),
        ...(auth ? { auth } : {}),
        release: this.deps.release,
        sent_at: this.deps.now(),
        ...(automated ? { automated: true as const } : {}),
        events: events.slice(i, i + MAX_BATCH_EVENTS),
      });
    }
    return batches;
  }

  private push(event: WireEvent): void {
    this.queue.push(event);
    if (this.queue.length > MAX_QUEUED) this.queue.splice(0, this.queue.length - MAX_QUEUED);
  }

  private anonId(): string {
    if (!this.anon) {
      this.anon = this.deps.browser.getItem(ANON_KEY) ?? undefined;
      if (!this.anon) {
        this.anon = this.deps.newId();
        this.deps.browser.setItem(ANON_KEY, this.anon);
      }
    }
    return this.anon;
  }

  private readSession(): StoredSession | undefined {
    try {
      const raw = this.deps.tab.getItem(SESSION_KEY);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (
        typeof parsed.id === 'string' &&
        typeof parsed.seq === 'number' &&
        typeof parsed.last === 'number'
      ) {
        return parsed as StoredSession;
      }
    } catch {
      // Corrupt entry: start over.
    }
    return undefined;
  }

  /**
   * Takes the next sequence number, starting a new session when there is none
   * or the last one went idle. A new session reserves the number before the
   * caller's for its `session_start`.
   */
  private touch(now: number): { id: string; seq: number; started: boolean } {
    let session = this.current ?? this.readSession();
    const started = !session || now - session.last > SESSION_IDLE_MS;
    if (!session || started) session = { id: this.deps.newId(), seq: 0, last: now };
    const seq = started ? 1 : session.seq;
    this.current = { id: session.id, seq: seq + 1, last: now };
    this.deps.tab.setItem(SESSION_KEY, JSON.stringify(this.current));
    return { id: session.id, seq, started };
  }
}

/** Route patterns with a parameter. Anything else is its own pattern. */
export interface RoutePattern {
  pattern: string;
  test: RegExp;
}

export function compilePatterns(patterns: readonly string[]): RoutePattern[] {
  return patterns.map(pattern => ({
    pattern,
    test: new RegExp(
      `^${pattern
        .split('/')
        .map(part => (part.startsWith(':') ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
        .join('/')}/?$`
    ),
  }));
}

/**
 * The pattern a pathname belongs to: `/perps/SOL-PERP` → `/perps/:id`. Paths
 * that match nothing known are reported as `(other)`, so a mistyped or probing
 * URL can't put arbitrary text in the route column.
 */
export function routePattern(pathname: string, known: readonly RoutePattern[]): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return known.find(route => route.test.test(path))?.pattern ?? '(other)';
}

/**
 * The paint timings that say how long a page took to show: those from before
 * it was first hidden. A browser paints nothing in a hidden tab, so a page
 * opened in a background tab reports its first paint when someone finally
 * looks at it, minutes later, and a page hidden mid-load reports the rest of
 * its paints after the wait. Neither is load time.
 *
 * `firstHiddenMs` is on the same clock as the paints (ms since navigation
 * start): 0 for a page that started hidden, `Infinity` for one never hidden.
 * The largest paint is the last candidate the browser reported while visible.
 */
export function visiblePaints(
  firstHiddenMs: number,
  firstPaintMs: number | undefined,
  largestPaintCandidatesMs: readonly number[]
): { fcp_ms?: number; lcp_ms?: number } {
  const timings: { fcp_ms?: number; lcp_ms?: number } = {};
  if (firstPaintMs !== undefined && firstPaintMs < firstHiddenMs) {
    timings.fcp_ms = Math.round(firstPaintMs);
  }
  const largest = largestPaintCandidatesMs.filter(time => time < firstHiddenMs).pop();
  if (largest !== undefined) timings.lcp_ms = Math.round(largest);
  return timings;
}
