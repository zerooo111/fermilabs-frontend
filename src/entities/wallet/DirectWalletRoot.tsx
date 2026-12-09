/**
 * DirectWalletRoot.tsx
 * Wallet connection without a login service: WalletProvider detects every
 * wallet-standard wallet (Phantom, Solflare, Backpack, …; Mobile Wallet
 * Adapter on Android) and the app's own picker chooses one. The access gate
 * then asks the wallet for one signature to start a session.
 */
import { useCallback, useMemo, type ReactNode } from 'react';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import type { Adapter } from '@solana/wallet-adapter-base';
import { useSetAtom } from 'jotai';
import { config } from '@/shared/config/constants';
import { toast } from '@/shared/ui/toast';
import { WalletAuthContext, type WalletAuth } from './auth';
import { formatWalletError } from './walletErrors';
import { walletPickerOpenAtom } from './ui/pickerAtom';
import { WalletPickerDialog } from './ui/WalletPickerDialog';

// Wallet-standard wallets are detected by WalletProvider itself.
const NO_ADAPTERS: Adapter[] = [];

function DirectAuth({ children }: { children: ReactNode }) {
  const { wallet, connected } = useWallet();
  const setPickerOpen = useSetAtom(walletPickerOpenAtom);
  const openLogin = useCallback(() => setPickerOpen(true), [setPickerOpen]);

  const name = connected ? (wallet?.adapter.name ?? null) : null;
  const icon = connected ? (wallet?.adapter.icon ?? null) : null;

  const value = useMemo<WalletAuth>(
    () => ({
      openLogin,
      ready: true,
      walletName: name,
      isEmbedded: false,
      exportWallet: async () => {},
      identity: name
        ? {
            method: 'wallet',
            label: name,
            name: null,
            avatarUrl: null,
            walletIcon: icon,
            isEmbedded: false,
          }
        : null,
    }),
    [openLogin, name, icon]
  );

  return <WalletAuthContext.Provider value={value}>{children}</WalletAuthContext.Provider>;
}

export function DirectWalletRoot({ children }: { children: ReactNode }) {
  return (
    <ConnectionProvider
      endpoint={config.devnet.rpcUrl}
      config={{ wsEndpoint: config.devnet.wsUrl }}
    >
      <WalletProvider
        wallets={NO_ADAPTERS}
        // Reconnects the last wallet silently on reload, and connects a wallet
        // as soon as it's picked.
        autoConnect
        // Own key, apart from the Privy adapter's "fermi.walletAdapter".
        localStorageKey="fermi.wallet"
        onError={error => {
          console.error('Wallet adapter error:', error);
          const message = formatWalletError(error);
          if (message) toast.error(message);
        }}
      >
        <DirectAuth>
          {children}
          <WalletPickerDialog />
        </DirectAuth>
      </WalletProvider>
    </ConnectionProvider>
  );
}
