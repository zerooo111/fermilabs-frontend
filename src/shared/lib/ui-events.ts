/**
 * ui-events.ts
 * Our own analytics client: reports what users do and what breaks to the
 * gateway (`POST /v1/e`), where it sits next to the request logs and trades.
 * The queue and session rules are in `ui-events-core.ts`; this file is the
 * browser side: when to send, how, and what to listen for.
 *
 * Analytics must never be the reason something else fails. Every entry point
 * here swallows its own errors, nothing waits on a send, and the client turns
 * itself off for the page load after repeated failures.
 */
import { config } from '@/shared/config/constants';
import { isChunkReloading } from '@/shared/lib/chunk-reload';
import {
  Collector,
  RageClicks,
  isBrowserNoise,
  isExtensionError,
  safeStorage,
  visiblePaints,
  type Batch,
  type ErrorReport,
} from './ui-events-core';

/**
 * On in production builds. `VITE_UI_ANALYTICS=off` turns it off everywhere;
 * `VITE_UI_ANALYTICS=dev` turns it on for `pnpm dev` too (it reports to
 * whichever gateway `VITE_GATEWAY_URL` names, so leave that off by default).
 */
const MODE = import.meta.env.VITE_UI_ANALYTICS;
const ENABLED =
  typeof window !== 'undefined' && MODE !== 'off' && (import.meta.env.PROD || MODE === 'dev');

const ENDPOINT = `${config.devnet.gatewayUrl}/v1/e`;
const FLUSH_AFTER_MS = 5000;
const FLUSH_AT_EVENTS = 20;
/** Consecutive failed sends before giving up for this page load. */
const MAX_FAILURES = 3;

let failures = 0;
let disabled = !ENABLED;
/** True once the gateway has accepted a batch; see `sessionHeaders`. */
let accepted = false;
let timer: number | undefined;
let started = false;

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  }
}

/**
 * True in a browser driven by Playwright, Puppeteer, Selenium and the like.
 * Such visits are tests and scrapers, and the gateway keeps them out of the
 * numbers about people.
 */
function automated(): boolean {
  return navigator.webdriver === true;
}

/** What we know about a visit when it begins. No query strings: they can carry codes. */
function sessionInfo(): Record<string, unknown> {
  const info: Record<string, unknown> = {
    landing: window.location.pathname,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    language: navigator.language,
    touch: navigator.maxTouchPoints > 0,
  };
  if (automated()) info.webdriver = true;
  try {
    info.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (document.referrer) {
      const referrer = new URL(document.referrer);
      if (referrer.host !== window.location.host) info.referrer = referrer.host + referrer.pathname;
    }
    const params = new URLSearchParams(window.location.search);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'ref']) {
      const value = params.get(key);
      if (value) info[key] = value.slice(0, 100);
    }
  } catch {
    // A malformed referrer or URL: the rest of the info still goes.
  }
  return info;
}

/**
 * Built only where analytics is on, so importing this module does nothing in
 * unit tests, in `pnpm dev`, or anywhere else there is no page to report on.
 */
const collector: Collector | undefined = ENABLED
  ? new Collector({
      app: 'trade',
      release: __BUILD_ID__.split('-')[0],
      now: () => Date.now(),
      newId,
      tab: safeStorage(() => window.sessionStorage),
      browser: safeStorage(() => window.localStorage),
      sessionInfo,
      automated,
      onQueued: queued => {
        if (disabled) return;
        if (queued >= FLUSH_AT_EVENTS) flush();
        else if (timer === undefined) timer = window.setTimeout(flush, FLUSH_AFTER_MS);
      },
    })
  : undefined;

function noteFailure(): void {
  failures += 1;
  if (failures >= MAX_FAILURES) disabled = true;
}

async function post(batch: Batch): Promise<void> {
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      // text/plain keeps this a CORS "simple" request: no preflight.
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(batch),
      keepalive: true,
      credentials: 'omit',
    });
    if (response.status === 204) {
      accepted = true;
      failures = 0;
    } else if (response.status !== 429) {
      // 404 from a gateway that predates the route, 403, 5xx.
      noteFailure();
    }
  } catch {
    // Offline, or blocked by an extension.
    noteFailure();
  }
}

/** Sends what is queued. `beacon` is for a page that is going away. */
function flush(mode: 'fetch' | 'beacon' = 'fetch'): void {
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timer = undefined;
  }
  if (disabled || !collector) return;
  try {
    for (const batch of collector.drain()) {
      if (mode === 'beacon' && typeof navigator.sendBeacon === 'function') {
        const body = new Blob([JSON.stringify(batch)], { type: 'text/plain;charset=UTF-8' });
        navigator.sendBeacon(ENDPOINT, body);
      } else {
        void post(batch);
      }
    }
  } catch {
    // Never let a send take the page down with it.
  }
}

const CONTROLS =
  'button, a, input, select, textarea, label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"]';

/**
 * A short name for what was clicked: `button: Deposit`, `a: Docs`,
 * `div#chart`. Only a control's own label is read, never what a user typed
 * and never the text of ordinary content (balances, addresses).
 */
function describeTarget(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return undefined;
  const control = target.closest(CONTROLS);
  if (control) {
    const tag = control.getAttribute('role') ?? control.tagName.toLowerCase();
    const typed = control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement;
    const text = control.getAttribute('aria-label') ?? (typed ? control.name : control.textContent);
    const label = (text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return label ? `${tag}: ${label}` : tag;
  }
  const tag = target.tagName.toLowerCase();
  const id = target.id || target.getAttribute('data-testid');
  return id ? `${tag}#${id.slice(0, 40)}` : tag;
}

function stackOf(thrown: unknown): string | undefined {
  return thrown instanceof Error ? thrown.stack : undefined;
}

/** Page-load timings, reported once when the page is first hidden. */
function watchPerformance(): () => Record<string, number> {
  const timings: Record<string, number> = {};
  let shift = 0;
  let firstPaint: number | undefined;
  const largestPaints: number[] = [];
  // When the page was first hidden, ms since navigation start. Paints from
  // then on are not load time; see `visiblePaints`.
  let firstHidden = document.visibilityState === 'hidden' ? 0 : Infinity;
  const observe = (type: string, onEntry: (entry: PerformanceEntry) => void) => {
    try {
      if (PerformanceObserver.supportedEntryTypes?.includes(type) === false) return;
      new PerformanceObserver(list => list.getEntries().forEach(onEntry)).observe({
        type,
        buffered: true,
      });
    } catch {
      // Entry type not supported in this browser.
    }
  };
  observe('paint', entry => {
    if (entry.name === 'first-contentful-paint') firstPaint = entry.startTime;
  });
  observe('largest-contentful-paint', entry => {
    largestPaints.push(entry.startTime);
  });
  observe('layout-shift', entry => {
    const layoutShift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
    if (!layoutShift.hadRecentInput) shift += layoutShift.value;
  });
  // The page's visibility since navigation, including before this script ran
  // (Chromium only). Everywhere else the two checks around it have to do.
  observe('visibility-state', entry => {
    if (entry.name === 'hidden') firstHidden = Math.min(firstHidden, entry.startTime);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      firstHidden = Math.min(firstHidden, performance.now());
    }
  });
  return () => {
    const [navigation] = performance.getEntriesByType(
      'navigation'
    ) as PerformanceNavigationTiming[];
    if (navigation) {
      timings.ttfb_ms = Math.round(navigation.responseStart);
      timings.dom_ready_ms = Math.round(navigation.domContentLoadedEventEnd);
      if (navigation.loadEventEnd > 0) timings.load_ms = Math.round(navigation.loadEventEnd);
    }
    return {
      ...timings,
      ...visiblePaints(firstHidden, firstPaint, largestPaints),
      cls: Math.round(shift * 1000) / 1000,
    };
  };
}

/**
 * Starts listening for errors and page lifecycle. Call once, as early as the
 * entry module runs, so errors during boot are caught too.
 */
export function startUiEvents(): void {
  if (!ENABLED || started) return;
  started = true;
  try {
    window.addEventListener('error', event => {
      // Failed <img>/<script> loads also arrive here, with no `error`; and
      // "Script error." is a cross-origin script hiding its details.
      if (!(event instanceof ErrorEvent) || event.message === 'Script error.') return;
      if (isBrowserNoise(event.message) || isChunkReloading()) return;
      if (isExtensionError(stackOf(event.error), event.filename, window.location.origin)) return;
      uiEvents.trackError({
        kind: 'window',
        error: event.error ?? event.message,
        extra: {
          source: `${event.filename?.split('/').pop() ?? ''}:${event.lineno}:${event.colno}`,
        },
      });
    });
    window.addEventListener('unhandledrejection', event => {
      // A chunk that is missing is reported once, as `chunk_reload`
      if (isChunkReloading()) return;
      if (isExtensionError(stackOf(event.reason), undefined, window.location.origin)) return;
      uiEvents.trackError({ kind: 'promise', error: event.reason });
    });

    const rage = new RageClicks();
    document.addEventListener(
      'click',
      event => {
        try {
          const target = describeTarget(event.target);
          if (!target) return;
          const clicks = rage.click(target, event.clientX, event.clientY, Date.now());
          if (clicks) uiEvents.track('rage_click', { target, clicks });
        } catch {
          // Never let this get in the way of the click itself.
        }
      },
      { capture: true, passive: true }
    );

    const readPerformance = watchPerformance();
    let reportedPerformance = false;
    const onHidden = () => {
      if (!reportedPerformance) {
        reportedPerformance = true;
        // `landing`: the page these timings are for, which is not the page
        // the tab happens to be on when it is hidden.
        uiEvents.track('page_performance', { ...readPerformance(), landing: landingRoute });
      }
      flush('beacon');
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') onHidden();
    });
    // Safari doesn't always fire visibilitychange on tab close.
    window.addEventListener('pagehide', onHidden);
  } catch {
    disabled = true;
  }
}

/** The route of this page load's first pageview. */
let landingRoute: string | undefined;
let currentRoute: string | undefined;

export const uiEvents = {
  track(name: string, props?: unknown): void {
    if (disabled) return;
    if (name === 'pageview') landingRoute ??= currentRoute;
    try {
      collector?.track(name, props);
    } catch {
      // Swallowed on purpose; see the file header.
    }
  },
  trackError(report: ErrorReport): void {
    if (disabled) return;
    try {
      collector?.trackError(report);
    } catch {
      // Swallowed on purpose.
    }
  },
  /** The route pattern attached to events from now on. */
  setRoute(pattern: string): void {
    currentRoute = pattern;
    collector?.setRoute(pattern);
  },
  setWallet(wallet: string | null | undefined): void {
    collector?.setWallet(wallet);
  },
  /** How to find a wallet's session token, which lets the gateway trust the wallet. */
  setAuthSource(source: (wallet: string) => string | null | undefined): void {
    collector?.setAuthSource(source);
  },
};

/**
 * Headers that tie a gateway request to this session in the gateway's request
 * log. Add them only to requests that already send custom headers (they
 * preflight anyway). Empty until the gateway has accepted a batch: a gateway
 * that old doesn't allow the header in CORS either, and sending it would fail
 * the request it rides on.
 */
export function sessionHeaders(): Record<string, string> {
  const id = accepted && !disabled ? collector?.sessionId : undefined;
  return id ? { 'x-fermi-session': id } : {};
}
