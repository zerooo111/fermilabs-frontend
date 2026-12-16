/**
 * PrivyWalletRoot.tsx
 * Login through Privy (VITE_AUTH_PROVIDER=privy). Privy owns login and the
 * embedded wallet; the active Privy wallet is exposed through wallet-adapter
 * so `useWallet()` / `useAnchorWallet()` / `useConnection()` consumers work
 * unchanged. Loaded lazily, so direct-login builds never download Privy.
 */
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import {
  PrivyProvider,
  useLogin,
  usePrivy,
  type LinkedAccountWithMetadata,
} from '@privy-io/react-auth';
import { useExportWallet } from '@privy-io/react-auth/solana';
import { ConnectionProvider, WalletProvider, useWallet } from '@solana/wallet-adapter-react';
import { config } from '@/shared/config/constants';
import { toast } from '@/shared/ui/toast';
import { WalletAuthContext, type AccountIdentity, type WalletAuth } from './auth';
import { PrivyBridge } from './PrivyBridge';
import { privyWalletAdapter } from './PrivyWalletAdapter';
import { privyAppId, privyProviderProps } from './privyConfig';
import { formatWalletError } from './walletErrors';

if (!privyAppId) {
  console.error('VITE_PRIVY_APP_ID is not set — wallet login is disabled.');
}

const wallets = [privyWalletAdapter];

// Privy only shows a generic "could not log in" in its modal. The usual cause
// is a wallet set to devnet/testnet: say so. Solana wallets can't be switched
// by the app.
const onLoginError = (code: string) => {
  if (code === 'exited_auth_flow') return;
  toast.error('Couldn’t log in with your wallet', {
    description:
      'Fermi trades on Solana mainnet. If your wallet is set to devnet or testnet, switch it to mainnet and try again.',
    duration: 10_000,
  });
};

const verifiedAt = (account: LinkedAccountWithMetadata) =>
  new Date(account.latestVerifiedAt ?? account.firstVerifiedAt ?? 0).getTime();

/** Who is behind the connected wallet, as far as Privy knows. */
function usePrivyAccountIdentity(): AccountIdentity | null {
  const { user } = usePrivy();
  const { connected, publicKey } = useWallet();

  return useMemo(() => {
    if (!user || !connected || !publicKey) return null;
    const signer = privyWalletAdapter.signer;
    const isEmbedded = signer?.isEmbedded ?? false;
    const walletIcon = isEmbedded ? null : (signer?.walletIcon ?? null);

    // The most recently verified account is the one the user just logged in
    // with. External wallets count too, so a Phantom login with a linked email
    // still reads as "Phantom".
    const [latest] = user.linkedAccounts
      .filter(
        a =>
          a.type === 'email' ||
          a.type === 'google_oauth' ||
          a.type === 'twitter_oauth' ||
          (a.type === 'wallet' && a.walletClientType !== 'privy')
      )
      .sort((a, b) => verifiedAt(b) - verifiedAt(a));

    const base = { isEmbedded, walletIcon, name: null, avatarUrl: null };
    switch (latest?.type) {
      case 'email':
        return { ...base, method: 'email', label: latest.address };
      case 'google_oauth':
        return { ...base, method: 'google', label: latest.email, name: latest.name };
      case 'twitter_oauth':
        return {
          ...base,
          method: 'twitter',
          label: latest.username ? `@${latest.username}` : (latest.name ?? 'X account'),
          name: latest.username ? latest.name : null,
          // Twitter serves 48px "_normal" avatars by default.
          avatarUrl: latest.profilePictureUrl?.replace('_normal.', '_200x200.') ?? null,
        };
      default:
        return { ...base, method: 'wallet', label: signer?.walletName ?? 'Wallet' };
    }
  }, [user, connected, publicKey]);
}

/**
 * Opens Privy's login modal. If a Privy session already exists but its wallet
 * isn't connected (e.g. a locked extension after reload), reconnects instead
 * of re-logging in.
 */
function PrivyAuth({ children }: { children: ReactNode }) {
  const { ready, authenticated, connectWallet } = usePrivy();
  const { login } = useLogin({ onError: onLoginError });
  const { connect, connected, publicKey } = useWallet();
  const { exportWallet } = useExportWallet();
  const identity = usePrivyAccountIdentity();
  // Read at call time: "change wallet" logs out and opens login in one go,
  // and a value captured before the logout would skip the login.
  const authenticatedRef = useRef(authenticated);
  authenticatedRef.current = authenticated;

  const openLogin = useCallback(() => {
    if (!ready) return;
    if (!authenticatedRef.current) {
      login();
    } else if (privyWalletAdapter.canConnect) {
      connect().catch(err => console.error('Wallet connect failed:', err));
    } else {
      connectWallet();
    }
  }, [ready, login, connectWallet, connect]);

  const exportActiveWallet = useCallback(async () => {
    if (!publicKey) return;
    await exportWallet({ address: publicKey.toBase58() });
  }, [exportWallet, publicKey]);

  const signer = connected ? privyWalletAdapter.signer : null;
  const walletName = signer?.walletName ?? null;
  const isEmbedded = signer?.isEmbedded ?? false;

  const value = useMemo<WalletAuth>(
    () => ({
      openLogin,
      ready,
      walletName,
      isEmbedded,
      exportWallet: exportActiveWallet,
      identity,
    }),
    [openLogin, ready, walletName, isEmbedded, exportActiveWallet, identity]
  );

  return <WalletAuthContext.Provider value={value}>{children}</WalletAuthContext.Provider>;
}

// Without a Privy app ID, PrivyProvider isn't mounted (it throws on an invalid
// ID), so Privy hooks can't run. The app stays usable view-only; login reports
// the misconfiguration.
const DISABLED_AUTH: WalletAuth = {
  openLogin: () => toast.error('Login is not configured (missing VITE_PRIVY_APP_ID).'),
  ready: true,
  walletName: null,
  isEmbedded: false,
  exportWallet: async () => {},
  identity: null,
};

export default function PrivyWalletRoot({ children }: { children: ReactNode }) {
  const walletTree = (
    <ConnectionProvider
      endpoint={config.devnet.rpcUrl}
      config={{ wsEndpoint: config.devnet.wsUrl }}
    >
      <WalletProvider
        wallets={wallets}
        // Own key so a stale "Phantom"/"Solflare" selection from the
        // pre-Privy adapter list isn't restored.
        localStorageKey="fermi.walletAdapter"
        onError={error => {
          console.error('Wallet adapter error:', error);
          const message = formatWalletError(error);
          if (message) toast.error(message);
        }}
      >
        {privyAppId ? (
          <>
            <PrivyBridge adapter={privyWalletAdapter} />
            <PrivyAuth>{children}</PrivyAuth>
          </>
        ) : (
          <WalletAuthContext.Provider value={DISABLED_AUTH}>{children}</WalletAuthContext.Provider>
        )}
      </WalletProvider>
    </ConnectionProvider>
  );

  if (!privyAppId) return walletTree;
  return <PrivyProvider {...privyProviderProps}>{walletTree}</PrivyProvider>;
}
