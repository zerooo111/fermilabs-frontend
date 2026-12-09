/**
 * catalog.ts
 * Popular Solana wallets, shown in the wallet picker even when they aren't
 * installed so people know which ones work and where to get them. Installed
 * wallets announce themselves through wallet-standard with their own name and
 * icon; this list only fills in the ones that are missing.
 */
import backpackIcon from './icons/backpack.png';
import bitgetIcon from './icons/bitget.svg';
import coinbaseIcon from './icons/coinbase.svg';
import jupiterIcon from './icons/jupiter.svg';
import okxIcon from './icons/okx.svg';
import phantomIcon from './icons/phantom.svg';
import solflareIcon from './icons/solflare.svg';
import trustIcon from './icons/trust.svg';

export interface KnownWallet {
  /** Name as the wallet registers it through wallet-standard. */
  name: string;
  /** Other names the same wallet has registered under. */
  aliases?: string[];
  /** Shorter name for the picker, when the registered one is long. */
  label?: string;
  icon: string;
  /** Where to get the wallet. */
  installUrl: string;
  /**
   * On a phone without the wallet's browser: a link that opens `url` inside the
   * wallet app's in-app browser, where the wallet is available to the page.
   */
  browseUrl?: (url: string) => string;
}

const ref = () => encodeURIComponent(window.location.origin);

/** Picker order: most used first. */
export const KNOWN_WALLETS: KnownWallet[] = [
  {
    name: 'Phantom',
    icon: phantomIcon,
    installUrl: 'https://phantom.com/download',
    browseUrl: url => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${ref()}`,
  },
  {
    name: 'Solflare',
    icon: solflareIcon,
    installUrl: 'https://solflare.com/download',
    browseUrl: url => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${ref()}`,
  },
  {
    name: 'Backpack',
    icon: backpackIcon,
    installUrl: 'https://backpack.app/downloads',
    browseUrl: url => `https://backpack.app/ul/v1/browse/${encodeURIComponent(url)}?ref=${ref()}`,
  },
  {
    name: 'Jupiter',
    aliases: ['Jupiter Wallet', 'Jupiter Mobile'],
    icon: jupiterIcon,
    installUrl: 'https://jup.ag/mobile',
  },
  {
    name: 'OKX Wallet',
    label: 'OKX',
    icon: okxIcon,
    installUrl: 'https://web3.okx.com/download',
  },
  {
    name: 'Coinbase Wallet',
    label: 'Coinbase',
    icon: coinbaseIcon,
    installUrl: 'https://www.coinbase.com/wallet/downloads',
    browseUrl: url => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Trust',
    aliases: ['Trust Wallet'],
    icon: trustIcon,
    installUrl: 'https://trustwallet.com/download',
    // 501 is Solana's coin id in Trust.
    browseUrl: url =>
      `https://link.trustwallet.com/open_url?coin_id=501&url=${encodeURIComponent(url)}`,
  },
  {
    name: 'Bitget Wallet',
    label: 'Bitget',
    aliases: ['BitKeep', 'Bitget'],
    icon: bitgetIcon,
    installUrl: 'https://web3.bitget.com/en/wallet-download',
  },
];

/** "OKX Wallet", "okx" and "OKX" all compare equal. */
export function walletKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/wallet$/, '');
}

const BY_KEY = new Map(
  KNOWN_WALLETS.flatMap(w => [w.name, ...(w.aliases ?? [])].map(n => [walletKey(n), w] as const))
);

export function findKnownWallet(name: string): KnownWallet | undefined {
  return BY_KEY.get(walletKey(name));
}

/** Catalog position for sorting; unknown wallets go after the popular ones. */
export function walletRank(name: string): number {
  const known = findKnownWallet(name);
  return known ? KNOWN_WALLETS.indexOf(known) : KNOWN_WALLETS.length;
}
