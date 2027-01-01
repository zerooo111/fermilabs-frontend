/**
 * The maintenance notice (shared/config/maintenance.ts): a bar above the
 * header while maintenance mode is on. It takes the announcement slot, so it
 * sets `--announce-h` like the points bar does, and full-height layouts shrink
 * by its height. Not dismissable: trading is off for as long as it shows.
 */
import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Warning } from '@phosphor-icons/react';
import { MAINTENANCE_BANNER } from '@/shared/config/maintenance';
import { appHref } from '@/shared/lib/domains';

export function MaintenanceBar() {
  const bar = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = bar.current;
    if (!el) return;
    const sync = () => root.style.setProperty('--announce-h', `${el.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--announce-h');
    };
  }, []);

  return (
    <div
      ref={bar}
      role="region"
      aria-label="Maintenance notice"
      className="relative z-[6] flex items-center justify-center gap-2 border-b border-amber-200/30 bg-amber-200/[0.1] px-4 py-2 text-sm text-rock"
    >
      <Warning size={14} className="shrink-0 text-amber-200" aria-hidden />
      <p>
        {MAINTENANCE_BANNER}
        {pathname !== '/claims' && (
          <>
            {' '}
            <a
              href={appHref('/claims')}
              className="whitespace-nowrap text-amber-200 underline underline-offset-4 hover:text-amber-100"
            >
              Confirm your FLP claim
            </a>
          </>
        )}
      </p>
    </div>
  );
}
