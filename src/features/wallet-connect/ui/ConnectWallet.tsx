/**
 * ConnectWallet.tsx
 * A custom button component that handles wallet connection and displays wallet status
 * Wallet state comes from wallet-adapter (a directly connected wallet, or Privy's)
 */

import { useWallet } from '@solana/wallet-adapter-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAtomValue, useSetAtom } from 'jotai';
import { useCallback, useEffect, type ReactNode } from 'react';
import { posthog } from '@/shared/lib/analytics';
import { useServerConfig } from '@/entities/server';
import { useAccountIdentity, useActiveWalletInfo, useWalletLogin } from '@/entities/wallet';
import {
  gateOpenAtom,
  gateScopeAtom,
  accessSessionAtom,
  pointsSessionAtom,
  clearSession,
} from '@/features/access-gate';
import { forgetOneClickKey } from '@/features/one-click';
import { DropdownMenu, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';
import { Button } from '@/shared/ui/button';
import { cn } from '@/lib/utils';
import { AccountAvatar } from './AccountAvatar';
import { AccountMenuContent } from './AccountMenu';

// A solid fill reads taller than the outlined header buttons beside it at the
// same height. Inset it 1px so it lines up with their inner edge.
const OPTICAL_INSET = 'ring-1 ring-inset ring-background';

const LABELS = {
  connecting: 'Connecting...',
  connect: 'Connect Wallet',
} as const;

/**
 * Custom wallet connection button component
 * Handles wallet selection and connection state. `menuItems` adds entries to
 * the connected account's dropdown.
 */
export function ConnectWallet({ menuItems }: { menuItems?: ReactNode }) {
  const { disconnect, connected, connecting, publicKey } = useWallet();
  const { walletName, isEmbedded, exportWallet } = useActiveWalletInfo();
  const identity = useAccountIdentity();
  const loginMethod = identity?.method ?? null;
  const setGateOpen = useSetAtom(gateOpenAtom);
  const gateScope = useAtomValue(gateScopeAtom);
  const { openLogin } = useWalletLogin();
  const setSession = useSetAtom(accessSessionAtom);
  const setPointsSession = useSetAtom(pointsSessionAtom);
  const queryClient = useQueryClient();
  useServerConfig();

  // Identify user and capture wallet_connected when wallet connects
  useEffect(() => {
    if (connected && publicKey) {
      const walletAddress = publicKey.toBase58();
      // Only the login method, never the email/handle, goes to analytics.
      posthog.identify(walletAddress, {
        wallet_address: walletAddress,
        wallet_name: walletName,
        wallet_embedded: isEmbedded,
        login_method: loginMethod,
      });
      posthog.capture('wallet_connected', {
        wallet_address: walletAddress,
        wallet_name: walletName,
        wallet_embedded: isEmbedded,
        login_method: loginMethod,
      });
    }
  }, [connected, publicKey, walletName, isEmbedded, loginMethod]);

  // Unconnected click defers to the access gate so wallet selection and
  // invite-code redemption happen in a single unified modal flow. Points and
  // claims pages need no invite, so there it's the wallet login alone.
  const openConnect = useCallback(() => {
    if (gateScope !== 'trade') openLogin();
    else setGateOpen(true);
  }, [gateScope, openLogin, setGateOpen]);

  const handleConnectClick = useCallback(() => {
    if (connected || connecting) return;
    openConnect();
  }, [connected, connecting, openConnect]);

  // Explicit disconnect = full logout: drop the cached session token so a
  // subsequent reconnect re-prompts via the gate instead of silently
  // restoring the previous session.
  const handleDisconnect = useCallback(async () => {
    const walletAddress = publicKey?.toBase58();
    posthog.capture('wallet_disconnected', {
      wallet_address: walletAddress,
      wallet_name: walletName,
      wallet_embedded: isEmbedded,
    });
    posthog.reset();
    if (walletAddress) {
      clearSession(walletAddress);
      // Don't leave a usable trading key behind in this browser after log out.
      // The on-chain delegate then points at a key nobody holds.
      void forgetOneClickKey(walletAddress);
      queryClient.removeQueries({ queryKey: ['one-click', 'session-key', walletAddress] });
      const forget = <T,>(prev: Record<string, T>) => {
        const { [walletAddress]: _, ...rest } = prev;
        return rest;
      };
      setSession(forget);
      setPointsSession(forget);
    }
    try {
      await disconnect();
    } catch (err) {
      console.error('Wallet disconnect failed:', err);
    }
  }, [publicKey, walletName, isEmbedded, disconnect, setSession, setPointsSession, queryClient]);

  // Switching wallets is logout → gate (with Privy, logging out also ends its
  // session). Open the next login a tick later, once the logged-out state renders.
  const handleChangeWallet = useCallback(async () => {
    await handleDisconnect();
    setTimeout(openConnect, 0);
  }, [handleDisconnect, openConnect]);

  const handleExportWallet = useCallback(() => {
    exportWallet().catch(err => console.error('Wallet export failed:', err));
  }, [exportWallet]);

  if (!connected || !publicKey) {
    return (
      <Button variant="light" size="sm" className={OPTICAL_INSET} onClick={handleConnectClick}>
        {connecting ? LABELS['connecting'] : LABELS['connect']}
      </Button>
    );
  }

  const address = publicKey.toBase58();
  const showIdentity = identity && identity.method !== 'wallet';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="default"
          size="sm"
          className={cn(OPTICAL_INSET, 'gap-2 pl-1')}
          aria-label={`Account menu${showIdentity ? `, ${identity.label}` : ''}`}
        >
          <AccountAvatar address={address} avatarUrl={identity?.avatarUrl} className="size-6" />
          {showIdentity && (
            <>
              <span className="hidden max-w-36 truncate lg:inline">{identity.label}</span>
              <span className="hidden h-3 w-px bg-background/25 lg:block" aria-hidden />
            </>
          )}
          <span className="font-mono text-[11px] tracking-tight text-background/80">
            {address.slice(0, 4)}…{address.slice(-4)}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <AccountMenuContent
        address={address}
        identity={identity}
        onExportWallet={handleExportWallet}
        onSwitchAccount={handleChangeWallet}
        onLogOut={handleDisconnect}
      >
        {menuItems}
      </AccountMenuContent>
    </DropdownMenu>
  );
}
