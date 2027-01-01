/**
 * RouteTracker.tsx
 * Reports a `pageview` to our analytics on every route change, and labels the
 * events that follow with the route's pattern (`/perps/:id`, not the full URL).
 */
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { uiEvents } from '@/shared/lib/ui-events';
import { compilePatterns, routePattern } from '@/shared/lib/ui-events-core';

/** Every path the router serves (keep in step with the routes in ./index.tsx). */
const ROUTES = compilePatterns([
  '/',
  '/points',
  '/points/docs',
  '/points/:wallet',
  '/s/:token',
  '/t/:token',
  '/perps',
  '/perps/:id',
  '/vault',
  '/referrals',
  '/dashboard/points',
  '/leaderboard',
  '/claims',
  '/vaults',
  '/vaults/:network/:address',
]);

/**
 * Several routes only redirect (`/` on the app host, share links, unknown
 * paths). Waiting a moment before reporting lets the redirect land, so one
 * navigation is one pageview.
 */
const SETTLE_MS = 150;

export const RouteTracker = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const pattern = routePattern(pathname, ROUTES);
    uiEvents.setRoute(pattern);
    const timer = window.setTimeout(() => {
      // The market in /perps/:id is worth keeping; other parameters are
      // addresses and tokens the pattern is there to leave out.
      const market = pattern === '/perps/:id' ? pathname.split('/')[2] : undefined;
      uiEvents.track('pageview', market ? { market } : undefined);
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
};
