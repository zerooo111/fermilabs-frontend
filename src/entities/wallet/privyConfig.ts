/**
 * privyConfig.ts
 * PrivyProvider configuration: external Solana wallets (Phantom, Solflare, …)
 * through Privy's modal, plus email/social login with embedded Solana wallets
 * when `embeddedWalletsEnabled` is on. Loaded only with VITE_AUTH_PROVIDER=privy.
 */
import type { PrivyClientConfig } from '@privy-io/react-auth';
import { toSolanaWalletConnectors } from '@privy-io/react-auth/solana';
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';
import { config } from '@/shared/config/constants';
import { embeddedWalletsEnabled } from './auth';
import { solanaChain } from './cluster';

export const privyAppId: string = import.meta.env.VITE_PRIVY_APP_ID || '';
const privyClientId: string | undefined = import.meta.env.VITE_PRIVY_CLIENT_ID || undefined;

const rpcUrl = config.devnet.rpcUrl;
// VITE_WS_URL defaults to a devnet socket, so derive from the RPC URL unless set explicitly.
const wsUrl: string = import.meta.env.VITE_WS_URL || rpcUrl.replace(/^http/, 'ws');

export const privyProviderProps = {
  appId: privyAppId,
  clientId: privyClientId,
  config: {
    loginMethods: embeddedWalletsEnabled ? ['email', 'google', 'twitter', 'wallet'] : ['wallet'],
    appearance: {
      theme: '#021a14',
      accentColor: '#b4dc78',
      logo: '/logo.svg',
      walletChainType: 'solana-only',
      showWalletLoginFirst: false,
    },
    embeddedWallets: {
      solana: { createOnLogin: embeddedWalletsEnabled ? 'users-without-wallets' : 'off' },
    },
    externalWallets: {
      solana: { connectors: toSolanaWalletConnectors() },
    },
    solana: {
      rpcs: {
        [solanaChain]: {
          rpc: createSolanaRpc(rpcUrl),
          rpcSubscriptions: createSolanaRpcSubscriptions(wsUrl),
        },
      },
    },
  } satisfies PrivyClientConfig,
};
