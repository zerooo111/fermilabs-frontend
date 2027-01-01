/**
 * Jotai atoms for the invite-only access gate.
 *
 * - `accessSessionAtom`: { wallet -> { token, expiresAt } } in-memory mirror
 *   of localStorage. Single source of truth for "do we have a valid session
 *   for this wallet?"
 * - `gateOpenAtom`: whether the InviteCodeModal is mounted/visible.
 * - `gateLoadingAtom`: pre-flight status check is in flight; suppress UI
 *   write actions until known.
 */
import { atom } from 'jotai';

export interface AccessSession {
  token: string;
  expiresAt: number;
}

/** wallet base58 -> session */
export const accessSessionAtom = atom<Record<string, AccessSession>>({});

/**
 * wallet base58 -> points-only session, for wallets without access. Opens
 * points claims, never trading: `useAccessOwner` reads only `accessSessionAtom`.
 */
export const pointsSessionAtom = atom<Record<string, AccessSession>>({});

export type GateScope = 'trade' | 'points' | 'claims';

/**
 * `/points…` (checker, docs), `/dashboard/points` and `/leaderboard` are points
 * pages; `/claims` needs only a connected wallet.
 */
export function gateScopeOf(pathname: string): GateScope {
  if (/^\/claims(\/|$)/.test(pathname)) return 'claims';
  return /^\/((dashboard\/)?points|leaderboard)(\/|$)/.test(pathname) ? 'points' : 'trade';
}

/**
 * Which part of the app is showing. On `points` pages a wallet without access
 * isn't sent to the invite modal: it can still sign in and claim its points.
 * On `claims` a wallet isn't signed in at all: the claim is its only signature.
 * Starts from the URL; `GateScopeSync` in the router keeps it current.
 */
export const gateScopeAtom = atom<GateScope>(
  typeof window === 'undefined' ? 'trade' : gateScopeOf(window.location.pathname)
);

/** Modal visibility */
export const gateOpenAtom = atom<boolean>(false);

/** True while we're checking server status for a freshly-connected wallet */
export const gateLoadingAtom = atom<boolean>(false);

/**
 * Derived: returns `true` if the *current* wallet (passed in, since this is a
 * computed read) has a valid session. The hook layer applies this with the
 * connected publicKey from useWallet.
 */
export function makeHasSession(wallet: string | null) {
  return atom(get => {
    if (!wallet) return false;
    const s = get(accessSessionAtom)[wallet];
    if (!s) return false;
    return s.expiresAt - 5 * 60 > Math.floor(Date.now() / 1000);
  });
}
