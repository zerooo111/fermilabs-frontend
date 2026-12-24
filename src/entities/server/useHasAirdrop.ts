import { useAtomValue } from 'jotai';
import { serverConfigAtom } from './model';

/**
 * Whether the server can mint test USDC. Never on mainnet, where the endpoint
 * is off, and not until /config has said which cluster this is.
 */
export function useHasAirdrop(): boolean {
  const cluster = useAtomValue(serverConfigAtom)?.cluster;
  return !!cluster && cluster !== 'mainnet-beta';
}
