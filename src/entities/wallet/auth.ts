/**
 * auth.ts
 * How users log in, chosen at build time, and the login state the rest of the
 * app reads through `WalletAuthContext`.
 *
 * - `direct` (default): wallet extensions connect straight through
 *   wallet-standard and the app's own wallet picker. No third party involved.
 * - `privy`: Privy's login modal (`VITE_AUTH_PROVIDER=privy` plus
 *   `VITE_PRIVY_APP_ID`). Its code is a separate chunk, loaded only then.
 *
 * Either way `useWallet()` / `useAnchorWallet()` behave the same; only the
 * login UI and the extra account details differ.
 */
import { createContext } from 'react';

export type AuthProvider = 'direct' | 'privy';

export const authProvider: AuthProvider =
  import.meta.env.VITE_AUTH_PROVIDER === 'privy' ? 'privy' : 'direct';

/**
 * Email/Google/X login with Privy embedded wallets. Off until embedded wallets
 * have deposit/withdraw flows; until then only regular wallets can trade.
 */
export const embeddedWalletsEnabled = false;

export type LoginMethod = 'email' | 'google' | 'twitter' | 'wallet';

/** Who is behind the connected wallet. */
export interface AccountIdentity {
  method: LoginMethod;
  /** Email address, @handle, or the wallet's name (e.g. "Phantom"). */
  label: string;
  /** Display name for social logins, when it adds something to the label. */
  name: string | null;
  avatarUrl: string | null;
  /** Logo of the wallet doing the signing (external wallets only). */
  walletIcon: string | null;
  isEmbedded: boolean;
}

export interface WalletAuth {
  /** Starts a login: the wallet picker, or Privy's modal. */
  openLogin: () => void;
  /** False while the login provider is still loading. */
  ready: boolean;
  /** The connected wallet's own name (e.g. "Phantom"), not an adapter alias. */
  walletName: string | null;
  isEmbedded: boolean;
  /** Private key export for embedded wallets; a no-op otherwise. */
  exportWallet: () => Promise<void>;
  identity: AccountIdentity | null;
}

export const WalletAuthContext = createContext<WalletAuth>({
  openLogin: () => {},
  ready: false,
  walletName: null,
  isEmbedded: false,
  exportWallet: async () => {},
  identity: null,
});

/**
 * The Privy identity token of the logged-in user, or null (direct login, no
 * Privy login, or identity tokens turned off for the app). Privy's wallet login
 * already proved wallet ownership with a signature; the gateway accepts this
 * token instead of asking the wallet to sign again.
 */
export async function privyIdentityToken(): Promise<string | null> {
  if (authProvider !== 'privy' || !import.meta.env.VITE_PRIVY_APP_ID) return null;
  try {
    const { getIdentityToken } = await import('@privy-io/react-auth');
    return await getIdentityToken();
  } catch {
    return null;
  }
}
