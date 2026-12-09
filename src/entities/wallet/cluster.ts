/**
 * cluster.ts
 * The Solana cluster the app's RPC points at, for explorer links and wallets
 * that ask which chain to sign for.
 */
import { config } from '@/shared/config/constants';

export type SolanaChain = 'solana:mainnet' | 'solana:devnet' | 'solana:testnet';

export const solanaChain: SolanaChain =
  (import.meta.env.VITE_SOLANA_CHAIN as SolanaChain | undefined) ||
  (/devnet/i.test(config.devnet.rpcUrl) ? 'solana:devnet' : 'solana:mainnet');

/** Solscan account page for the configured cluster. */
export function solscanAccountUrl(address: string): string {
  const cluster = solanaChain === 'solana:mainnet' ? '' : `?cluster=${solanaChain.slice(7)}`;
  return `https://solscan.io/account/${address}${cluster}`;
}
