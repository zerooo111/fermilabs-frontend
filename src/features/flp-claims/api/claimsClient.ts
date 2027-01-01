/**
 * FLP vault claims: what a wallet held at the snapshot before the December
 * 2026 exploit, and its signed claim on it. Amounts are decimal strings.
 */
import axios from 'axios';
import { API_ROUTES_V2, config } from '@/shared/config/constants';

export interface FlpAllocation {
  /** Shares in the wallet's vault account. */
  shares_held: string;
  /** Shares from deposits that were processed but never claimed from the vault. */
  shares_unclaimed: string;
  /** Both together. */
  shares: string;
  value_usd: string;
}

export interface FlpClaim {
  shares: string;
  value_usd: string;
  message: string;
  signature: string;
  created_at_ms: number;
}

export interface FlpClaimStatus {
  wallet: string;
  snapshot: { at: string; slot: number; nav_per_share: string };
  /** Null when the wallet isn't in the snapshot. */
  allocation: FlpAllocation | null;
  /** What the wallet signs to confirm its claim, exactly as returned. */
  message: string | null;
  claim: FlpClaim | null;
}

const baseUrl = (): string => config.devnet.gatewayUrl;

export async function fetchFlpClaim(wallet: string, signal?: AbortSignal) {
  const path = API_ROUTES_V2.flp_claim.replace('{wallet}', wallet);
  const res = await axios.get<FlpClaimStatus>(`${baseUrl()}${path}`, { signal, timeout: 15_000 });
  return res.data;
}

/** Registers the claim. Sending it again keeps the first one. */
export async function registerFlpClaim(body: { wallet: string; signature: string }) {
  const res = await axios.post<FlpClaimStatus>(`${baseUrl()}${API_ROUTES_V2.flp_claims}`, body, {
    timeout: 15_000,
  });
  return res.data;
}
