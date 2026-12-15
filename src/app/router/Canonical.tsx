/**
 * Canonical.tsx
 * One canonical URL per page, so search engines don't index fermi.trade,
 * www.fermi.trade and app.fermi.trade copies of the same page separately.
 * index.html is served for every route, so the tag is set here per path.
 * Staging, previews and localhost get none.
 */
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_ORIGIN, LANDING_ORIGIN, isAppHost, isLandingHost } from '@/shared/lib/domains';

const origin = isAppHost ? APP_ORIGIN : isLandingHost ? LANDING_ORIGIN : null;

export const Canonical = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!origin) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = `${origin}${pathname}`;
  }, [pathname]);

  return null;
};
