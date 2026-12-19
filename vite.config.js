import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import tailwindcss from '@tailwindcss/vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import path from 'path';
import { execSync } from 'child_process';

// One id per build, baked into the bundle and published as /version.json so a
// running tab can tell when a newer deploy is live (see useNewVersionToast).
const commit = (() => {
  if (process.env.CF_PAGES_COMMIT_SHA) return process.env.CF_PAGES_COMMIT_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
})();
const BUILD_ID = `${commit}-${Date.now().toString(36)}`;

/** Emits dist/version.json with the build id. */
const versionFile = () => ({
  name: 'fermi-version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ build: BUILD_ID }),
    });
  },
});

/**
 * The perps page is a lazy route, so its chunk only started downloading after
 * the entry bundle had downloaded and run. This adds modulepreload links for
 * that chunk and the chunks it imports statically when the URL is a perps URL,
 * so they download alongside the entry. Keep the perps test in sync with the
 * boot script in index.html.
 */
const preloadPerpsRoute = () => ({
  name: 'fermi-preload-perps-route',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      const bundle = ctx.bundle;
      if (!bundle) return html;
      const page = Object.values(bundle).find(
        chunk =>
          chunk.type === 'chunk' &&
          chunk.isDynamicEntry &&
          chunk.facadeModuleId?.split('\\').join('/').endsWith('/src/pages/perps/index.tsx')
      );
      if (!page) {
        console.warn('[fermi-preload-perps-route] perps page chunk not found; nothing preloaded');
        return html;
      }
      const files = new Set();
      const visit = fileName => {
        const chunk = bundle[fileName];
        if (!chunk || chunk.type !== 'chunk' || chunk.isEntry || files.has(fileName)) return;
        files.add(fileName);
        chunk.imports.forEach(visit);
      };
      visit(page.fileName);
      const hrefs = JSON.stringify([...files].map(fileName => `/${fileName}`));
      const children = `(function(){var p=location.pathname;if(!(p.indexOf('/perps')===0||(p==='/'&&location.hostname==='app.fermi.trade')))return;${hrefs}.forEach(function(h){var l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l)})})();`;
      // First in <head>: an inline script placed after the stylesheet link waits
      // for the CSS to load before it runs, which delayed the preload by ~0.8 s.
      return { html, tags: [{ tag: 'script', children, injectTo: 'head-prepend' }] };
    },
  },
});

// No manualChunks on purpose. Splitting @coral-xyz/anchor and @solana/web3.js
// into their own vendor chunks made the two chunks import each other (they share
// @noble/hashes and friends), and the app died at boot with "Cannot access 'x'
// before initialization". A manual chunk also acts like an extra entry point, so
// naming a mostly-lazy package (mango-v4, dockview, the chart) pins all of it to
// the critical path. Rollup's own splitting keeps those in async chunks already.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), nodePolyfills(), versionFile(), preloadPerpsRoute()],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  build: {
    // Publishes a .map next to every script without pointing the script at it,
    // so browsers don't download them. The gateway fetches them to turn the
    // minified stacks in our error reports back into files and lines
    // (fermi-api-gateway/src/ui_symbolicate.rs). The source is public anyway.
    sourcemap: 'hidden',
  },
  server: {
    host: '0.0.0.0',
    port: 8070,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 8070,
    strictPort: true,
  },
  resolve: {
    alias: [
      // Anchor's browser entry strips the `Wallet` class, which @blockworks-foundation/mango-v4
      // imports statically at the top of its client. Force the ESM entry so Wallet is bundled.
      // We never call Wallet on the user's behalf — actual signing happens via the browser
      // wallet adapter (see signIntentMessage in usePerps); MangoClient only uses a read-only
      // stub for IDL/group reads. The regex anchors to the bare specifier so subpath imports
      // like `@coral-xyz/anchor/dist/cjs/nodewallet` still resolve normally.
      {
        find: /^@coral-xyz\/anchor$/,
        replacement: path.resolve(__dirname, './src/shared/lib/anchor-shim.ts'),
      },
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
});
