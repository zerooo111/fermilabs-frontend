/**
 * Server entity model
 * Defines server-related state and operations
 */
import { atom, useAtom } from 'jotai';
import { Server } from '@/types';

// On-chain perp market weights, as decimal strings (e.g. "0.975")
export interface ServerConfigMarketRisk {
  init_base_asset_weight: string;
  init_base_liab_weight: string;
  maint_base_asset_weight: string;
  maint_base_liab_weight: string;
  init_unsettled_pnl_asset_weight?: string;
  maint_unsettled_pnl_asset_weight?: string;
}

export interface ServerConfigMarket {
  market_index: number;
  name: string;
  /** PerpMarket account; the gateway sends it, older configs may not. */
  perp_market?: string;
  execution_queue: {
    address: string;
    capacity?: number;
  };
  /** Weights for the standard margin tier. */
  risk?: ServerConfigMarketRisk;
  /** Weights for the whitelisted tier; absent on harnesses with one tier. */
  risk_whitelisted?: ServerConfigMarketRisk;
  /** Fractions of notional, as decimal strings (e.g. "0.001"). */
  fees?: { maker_fee?: string; taker_fee?: string };
}

/** Margin tiers /config declares. Absent on older/staging harnesses. */
export interface ServerMarginPolicy {
  status?: string;
  policy_version?: string;
  fetched_ts_ms?: number;
  /** Tier name -> the market field holding that tier's weights. */
  tiers?: Record<string, { market_risk_key: string; max_account_leverage?: string }>;
  whitelist_match?: string;
  liquidation?: string;
}

export type MarginTier = 'standard' | 'whitelisted';

export interface ServerConfig {
  version: number;
  mode: string;
  cluster: string;
  program_id: string;
  group: string;
  ctm_signer: string;
  markets: ServerConfigMarket[];
  margin_policy?: ServerMarginPolicy;
}

export const serverConfigAtom = atom<ServerConfig | null>(null);

export const servers: Server[] = [
  {
    label: 'Local Harness',
    url: 'http://127.0.0.1:9091',
    latency: null,
  },
];

// Default to the first server
export const selectedServerAtom = atom<Server>(servers[0]);

// Server hooks
export const useSelectedServer = () => {
  const [selectedServer, setSelectedServer] = useAtom(selectedServerAtom);

  return {
    selectedServer,
    setSelectedServer,
    servers,
  };
};
