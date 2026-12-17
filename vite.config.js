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

// The two big vendors the app shell genuinely needs up front, split out of the
// entry chunk so a deploy doesn't invalidate them. Matched on the resolved
// module id (pnpm paths keep `node_modules/<name>` as a suffix).
//
// Only list libraries that are *already* reachable from the entry statically. A
// manual chunk behaves like an extra entry point, so naming one that is mostly
// lazy (mango-v4, dockview, candleframe/lightweight-charts) pins the whole
// package to the critical path via its one statically reachable module, and
// pulls shared deps (bs58, axios, buffer-layout) in with it — measured as
// +400 to +550 kB of first-load JS each. Those three already land in their own
// async chunks without any help.
const VENDOR_CHUNKS = [
  ['@coral-xyz/anchor', 'anchor'],
  ['@solana/web3.js', 'solana-web3'],
];

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), nodePolyfills(), versionFile()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          const normalized = id.split('\\').join('/');
          for (const [match, chunk] of VENDOR_CHUNKS) {
            if (normalized.includes(`node_modules/${match}`)) return chunk;
          }
          return undefined;
        },
      },
    },
  },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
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
