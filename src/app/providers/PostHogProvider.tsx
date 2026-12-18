/**
 * PostHogProvider.tsx
 * PostHog analytics provider for application-wide analytics tracking
 */
import { useEffect } from 'react';
import { initAnalytics, posthog } from '@/shared/lib/analytics';

// Pull the library in once the browser is idle so it never competes with first
// paint or the route chunks.
const whenIdle = (fn: () => void) =>
  typeof window.requestIdleCallback === 'function'
    ? window.requestIdleCallback(fn, { timeout: 2000 })
    : window.setTimeout(fn, 200);

interface PostHogProviderProps {
  children: React.ReactNode;
}

export const PostHogProvider = ({ children }: PostHogProviderProps) => {
  useEffect(() => {
    whenIdle(() => void initAnalytics());

    return () => {
      posthog.reset();
    };
  }, []);

  return <>{children}</>;
};
