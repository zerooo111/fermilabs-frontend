/**
 * The margin tier the connected wallet trades on — the single place to wire
 * the real per-wallet signal once the backend exposes one.
 *
 * /config serves two tiers ("standard" and "whitelisted") but nothing tells
 * the frontend which one a wallet is on: /config does not list the whitelisted
 * wallets, /state/users/:owner carries no tier field, and the access gate's
 * `whitelisted` flag is the invite gate every trading user passes, so it is
 * not the margin tier. Until there is a signal, everyone is standard.
 */
import type { MarginTier } from './model';

export function useMarginTier(): MarginTier {
  return 'standard';
}
