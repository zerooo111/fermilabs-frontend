/**
 * walletErrors.ts
 * Turns wallet-adapter errors into toast copy, for WalletProvider's onError.
 */

// Many wallet-adapter errors (e.g. WalletNotReadyError) carry an empty `.message`,
// so falling back on the error class name keeps the toast useful.
const WALLET_ERROR_MESSAGES: Record<string, string> = {
  WalletNotReadyError: 'Wallet not ready. Unlock it and try again.',
  WalletNotConnectedError: 'Wallet not connected.',
  WalletDisconnectedError: 'Wallet disconnected.',
  WalletTimeoutError: 'Wallet operation timed out. Try again.',
  WalletWindowClosedError: 'Wallet window was closed before completing the request.',
  WalletConnectionError: 'Couldn’t connect your wallet. Unlock it and try again.',
};

/** Toast text for a wallet error, or null for ones the user caused (a rejected prompt). */
export function formatWalletError(error: unknown): string | null {
  if (!error) return null;
  const { name, message } = error as { name?: string; message?: string };
  // Suppress signing rejections — handled inline at the call site (see usePerps).
  if (name === 'WalletSignMessageError') return null;
  if (message && /reject|denied|cancel/i.test(message)) return null;
  return WALLET_ERROR_MESSAGES[name ?? ''] ?? message ?? name ?? 'Wallet error';
}
