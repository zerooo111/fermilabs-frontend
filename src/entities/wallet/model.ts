/**
 * Wallet entity model
 * Exports hooks and utilities for wallet interaction
 */
import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useContext } from 'react';
import { toast } from '@/shared/ui/toast';
import { WalletAuthContext, type AccountIdentity } from './auth';

export { useWallet } from '@solana/wallet-adapter-react';

/**
 * Hook that provides wallet functionality with error handling
 */
export const useWalletWithErrorHandling = () => {
  const wallet = useWallet();

  const connectWithErrorHandling = useCallback(async () => {
    if (wallet.wallet && !wallet.connected) {
      try {
        await wallet.connect();
      } catch {
        toast.error('Failed to connect wallet');
      }
    }
  }, [wallet]);

  const disconnectWithErrorHandling = useCallback(async () => {
    if (wallet.connected) {
      try {
        await wallet.disconnect();
      } catch {
        toast.error('Failed to disconnect wallet');
      }
    }
  }, [wallet]);

  return {
    ...wallet,
    connectWithErrorHandling,
    disconnectWithErrorHandling,
  };
};

/** Starts a login: the app's wallet picker, or Privy's modal (see auth.ts). */
export const useWalletLogin = () => {
  const { openLogin, ready } = useContext(WalletAuthContext);
  return { openLogin, ready };
};

/**
 * The connected wallet's real name (e.g. "Phantom") and whether it is a Privy
 * embedded wallet that can be exported.
 */
export const useActiveWalletInfo = () => {
  const { walletName, isEmbedded, exportWallet } = useContext(WalletAuthContext);
  return { walletName, isEmbedded, exportWallet };
};

/** Who is behind the connected wallet. */
export const useAccountIdentity = (): AccountIdentity | null =>
  useContext(WalletAuthContext).identity;

export const WalletModel = {
  useWallet,
  useWalletWithErrorHandling,
  useWalletLogin,
  useActiveWalletInfo,
  useAccountIdentity,
};
