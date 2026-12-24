/**
 * WalletProvider.tsx
 * Provides Solana wallet connection throughout the application, through the
 * login chosen at build time (see auth.ts): the app's own wallet picker by
 * default, or Privy. `useWallet()` / `useAnchorWallet()` / `useConnection()`
 * work the same with either.
 */
import { Suspense, type ReactNode } from 'react';
import { lazyChunk } from '@/shared/lib/chunk-reload';
import { authProvider } from './auth';
import { DirectWalletRoot } from './DirectWalletRoot';

const PrivyWalletRoot = lazyChunk(() => import('./PrivyWalletRoot'));

export function WalletContextProvider({ children }: { children: ReactNode }) {
  if (authProvider === 'privy') {
    return (
      <Suspense fallback={null}>
        <PrivyWalletRoot>{children}</PrivyWalletRoot>
      </Suspense>
    );
  }
  return <DirectWalletRoot>{children}</DirectWalletRoot>;
}
