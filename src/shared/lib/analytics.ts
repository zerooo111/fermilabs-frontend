/**
 * analytics.ts
 * PostHog, loaded off the critical path. Importing `posthog-js` directly pinned
 * the whole library into the entry chunk (the app providers and the error
 * boundary both reach it from `main.tsx`), so this module owns the only
 * `import('posthog-js')` and hands out a `posthog` stand-in with the same call
 * style. Calls made before the library lands are queued and replayed, so call
 * sites stay plain `posthog.capture(...)` statements.
 *
 * Every call also goes to our own analytics (`ui-events.ts`), which is taking
 * over from PostHog. Both run side by side until their counts agree; after
 * that the PostHog half of this file goes away and the call sites stay.
 */
import type { PostHog } from 'posthog-js';
import { uiEvents } from './ui-events';

const POSTHOG_API_KEY: string | undefined = import.meta.env.VITE_POSTHOG_API_KEY;
const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST || 'https://app.posthog.com';

// Enough to cover the handful of events a user can fire while the library is in
// flight; bounded so a load that never resolves can't grow it forever.
const MAX_QUEUED = 50;

let client: PostHog | null = null;
let queued: Array<(ph: PostHog) => void> = [];
let loading: Promise<void> | null = null;

function enqueue(call: (ph: PostHog) => void): void {
  if (client) {
    call(client);
    return;
  }
  if (queued.length < MAX_QUEUED) queued.push(call);
}

async function load(apiKey: string): Promise<void> {
  try {
    const { default: posthogLib } = await import('posthog-js');
    posthogLib.init(apiKey, {
      api_host: POSTHOG_HOST,
      autocapture: true,
      capture_pageview: true,
      capture_pageleave: true,
      loaded: ph => {
        if (import.meta.env.DEV) {
          ph.debug();
        }
      },
    });

    // Register environment as a super property on all events
    const environment =
      import.meta.env.VITE_ENVIRONMENT || (import.meta.env.DEV ? 'development' : 'production');
    posthogLib.register({ environment });

    client = posthogLib;
    const replay = queued;
    queued = [];
    for (const call of replay) call(posthogLib);
  } catch (error) {
    // Analytics is never worth breaking the app for (an ad blocker is the usual
    // cause); drop whatever was queued so it can't pile up.
    console.warn('[analytics] posthog failed to load', error);
    queued = [];
  }
}

/**
 * Loads and initialises posthog-js. A no-op without `VITE_POSTHOG_API_KEY`, and
 * safe to call more than once — the first call wins.
 */
export function initAnalytics(): Promise<void> {
  if (!POSTHOG_API_KEY) return Promise.resolve();
  if (!loading) loading = load(POSTHOG_API_KEY);
  return loading;
}

/** The subset of the posthog API this app calls. */
export const posthog = {
  capture: (...args: Parameters<PostHog['capture']>) => {
    uiEvents.track(args[0], args[1]);
    enqueue(ph => ph.capture(...args));
  },
  /** The id is the connected wallet's address (see ConnectWallet). */
  identify: (...args: Parameters<PostHog['identify']>) => {
    uiEvents.setWallet(args[0]);
    enqueue(ph => ph.identify(...args));
  },
  register: (...args: Parameters<PostHog['register']>) => enqueue(ph => ph.register(...args)),
  reset: (...args: Parameters<PostHog['reset']>) => {
    uiEvents.setWallet(null);
    enqueue(ph => ph.reset(...args));
  },
};

/**
 * Reports a caught error with its stack. `kind` says where it was caught:
 * `boundary` (React), `api` (a failed gateway call), `tx` (a failed
 * transaction). Uncaught errors and rejections are picked up on their own.
 */
export function captureError(
  kind: 'boundary' | 'api' | 'tx',
  error: unknown,
  extra?: Record<string, unknown>
): void {
  uiEvents.trackError({ kind, error, extra });
}
