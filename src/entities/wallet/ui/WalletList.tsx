/**
 * WalletList.tsx
 * The wallet picker's list: installed wallets first (any wallet-standard
 * wallet, popular or not), then popular wallets that aren't installed, which
 * link to their download page, or on a phone open Fermi in the wallet's app.
 */
import { useEffect, useMemo, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState, type WalletName } from '@solana/wallet-adapter-base';
import { ArrowUpRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { KNOWN_WALLETS, findKnownWallet, walletRank, type KnownWallet } from '../catalog';

const LAST_WALLET_KEY = 'fermi.lastWallet';

function readLastWallet(): string | null {
  try {
    return localStorage.getItem(LAST_WALLET_KEY);
  } catch {
    return null;
  }
}

function writeLastWallet(name: string) {
  try {
    localStorage.setItem(LAST_WALLET_KEY, name);
  } catch {
    // Storage unavailable: the picker just won't mark the last wallet.
  }
}

// Phones have no wallet extensions; wallets reach the page through their own
// in-app browsers (or Android's Mobile Wallet Adapter).
const isMobile = () =>
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod/i.test(navigator.userAgent);

const EYEBROW = 'px-1 font-mono text-[10px] uppercase tracking-[0.15em] text-rock/50';
const ROW =
  'group flex h-12 w-full items-center gap-3 border border-outline px-3 text-left text-sm text-rock transition-colors duration-150 hover:border-rock/40 hover:bg-rock/5 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:pointer-events-none';
const TAG = 'font-mono text-[10px] uppercase tracking-[0.12em]';

function WalletIcon({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        aria-hidden
        className="flex size-7 shrink-0 items-center justify-center bg-rock/10 font-mono text-xs text-rock/70"
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      className="size-7 shrink-0 rounded-[6px] object-cover"
      onError={() => setFailed(true)}
    />
  );
}

/** `onConnected` runs once the chosen wallet has connected. */
export function WalletList({ onConnected }: { onConnected?: () => void }) {
  const { wallets, wallet, select, connect, connected, connecting } = useWallet();
  const [pending, setPending] = useState<string | null>(null);
  const [lastWallet, setLastWallet] = useState(readLastWallet);
  const mobile = useMemo(isMobile, []);

  const installed = useMemo(
    () =>
      wallets
        .filter(
          w =>
            w.readyState === WalletReadyState.Installed ||
            w.readyState === WalletReadyState.Loadable
        )
        .sort((a, b) => {
          const last =
            Number(b.adapter.name === lastWallet) - Number(a.adapter.name === lastWallet);
          return (
            last ||
            walletRank(a.adapter.name) - walletRank(b.adapter.name) ||
            a.adapter.name.localeCompare(b.adapter.name)
          );
        }),
    [wallets, lastWallet]
  );

  const notInstalled = useMemo(() => {
    const have = new Set(installed.map(w => findKnownWallet(w.adapter.name)).filter(Boolean));
    return KNOWN_WALLETS.filter(w => !have.has(w));
  }, [installed]);

  // Connected: remember the wallet and hand back.
  useEffect(() => {
    if (!pending || !connected || wallet?.adapter.name !== pending) return;
    writeLastWallet(pending);
    setLastWallet(pending);
    setPending(null);
    onConnected?.();
  }, [pending, connected, wallet, onConnected]);

  // A failed or rejected connect unselects the wallet (WalletProvider shows
  // the error), so the row stops spinning.
  useEffect(() => {
    if (pending && !connecting && !connected && wallet?.adapter.name !== pending) {
      setPending(null);
    }
  }, [pending, connecting, connected, wallet]);

  const choose = (name: WalletName) => {
    setPending(name);
    if (wallet?.adapter.name === name) {
      // Already selected (e.g. a connect that was dismissed): select() would
      // be a no-op, so connect directly.
      connect().catch(() => setPending(null));
    } else {
      // WalletProvider's autoConnect connects a wallet as soon as it's chosen.
      select(name);
    }
  };

  const openExternal = (known: KnownWallet) => {
    const href =
      mobile && known.browseUrl ? known.browseUrl(window.location.href) : known.installUrl;
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="flex flex-col gap-4">
      {installed.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label="Installed wallets">
          <span className={EYEBROW}>{mobile ? 'Available' : 'Installed'}</span>
          {installed.map(({ adapter }) => {
            const isPending = pending === adapter.name;
            const isLast = adapter.name === lastWallet;
            return (
              <button
                key={adapter.name}
                type="button"
                className={ROW}
                disabled={Boolean(pending) && !isPending}
                aria-busy={isPending}
                onClick={() => choose(adapter.name)}
              >
                <WalletIcon src={adapter.icon} name={adapter.name} />
                <span className="flex-1 truncate font-medium">{adapter.name}</span>
                {isPending ? (
                  <span className={cn(TAG, 'inline-flex items-center gap-1.5 text-rock/60')}>
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    Approve in wallet
                  </span>
                ) : isLast ? (
                  <span className={cn(TAG, 'text-amber-200/80')}>Last used</span>
                ) : (
                  <span className={cn(TAG, 'inline-flex items-center gap-1.5 text-rock/45')}>
                    <span className="size-1.5 bg-lichen" aria-hidden />
                    Detected
                  </span>
                )}
              </button>
            );
          })}
        </section>
      )}

      {notInstalled.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label="More wallets">
          <span className={EYEBROW}>
            {installed.length === 0
              ? mobile
                ? 'Open Fermi in your wallet app'
                : 'No wallet found. Install one to continue'
              : 'More wallets'}
          </span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {notInstalled.map(known => {
              const opensApp = mobile && Boolean(known.browseUrl);
              return (
                <button
                  key={known.name}
                  type="button"
                  className={cn(ROW, 'h-11 text-rock/80 hover:text-rock')}
                  onClick={() => openExternal(known)}
                  aria-label={`${opensApp ? 'Open in' : 'Get'} ${known.name}`}
                >
                  <WalletIcon src={known.icon} name={known.name} />
                  <span className="flex-1 truncate">{known.label ?? known.name}</span>
                  <span
                    className={cn(
                      TAG,
                      'inline-flex items-center gap-0.5 text-rock/40 group-hover:text-rock/70'
                    )}
                  >
                    {opensApp ? 'Open' : 'Get'}
                    <ArrowUpRight className="size-3" aria-hidden />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
