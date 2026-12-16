/**
 * The maintenance notice (model/maintenance.ts): a slim bar above the header
 * until the window ends. It takes the announcement slot, so while it shows it
 * sets `--announce-h` like the points bar does, and full-height layouts
 * shrink by its height. Dismissable for the browser session.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Warning } from '@phosphor-icons/react';
import { X } from 'lucide-react';
import { MAINTENANCE_WINDOW } from '../model/maintenance';

const DISMISSED_KEY = `fermi.maintenance.${MAINTENANCE_WINDOW.id}`;

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function MaintenanceBar() {
  const [dismissed, setDismissed] = useState(readDismissed);
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = bar.current;
    if (dismissed || !el) return;
    const sync = () => root.style.setProperty('--announce-h', `${el.offsetHeight}px`);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--announce-h');
    };
  }, [dismissed]);

  if (dismissed) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Storage unavailable: hide for this render only.
    }
    setDismissed(true);
  };

  return (
    <div
      ref={bar}
      role="region"
      aria-label="Maintenance notice"
      className="relative z-[6] flex items-center gap-3 border-b border-amber-200/30 bg-amber-200/[0.1] py-2 pr-2 pl-4 text-sm text-rock md:pl-5"
    >
      <p className="flex min-w-0 flex-1 items-center justify-center gap-2">
        <Warning size={14} className="shrink-0 text-amber-200" aria-hidden />
        <span>{MAINTENANCE_WINDOW.message}</span>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss maintenance notice"
        className="grid size-7 shrink-0 place-items-center text-rock/50 transition-colors duration-150 hover:text-rock"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
