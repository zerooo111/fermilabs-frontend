/**
 * Application entry point
 */
// First: everything after it may read storage.
import '@/shared/lib/storage-fallback';
import { createRoot } from 'react-dom/client';
import { App } from './app';
import { hideBootSplash } from '@/shared/lib/boot-splash';
import { reloadOnMissingChunk } from '@/shared/lib/chunk-reload';
import { startUiEvents, uiEvents } from '@/shared/lib/ui-events';
import './index.css';

reloadOnMissingChunk(message => uiEvents.track('chunk_reload', { message }));

// Before the first render, so errors while the app boots are reported too.
startUiEvents();

createRoot(document.getElementById('root')!).render(<App />);

// Routes hide the boot splash once they render (LazyRoutes) or fail
// (ErrorBoundary). This is the backstop for a crash outside either.
window.setTimeout(hideBootSplash, 15_000);
