import type { Group, MangoAccount, MangoClient } from '@blockworks-foundation/mango-v4';
import { type AccountInfo, Connection, Keypair, PublicKey } from '@solana/web3.js';
import { config } from '@/shared/config/constants';
import type { ServerConfig } from '@/entities/server';

// MangoClient is initialised once per session for *read-only* group / mango-account
// fetches required to build canonical perp remaining accounts (see
// mango-canonical-accounts.ts). The throwaway `Wallet` here only satisfies the
// AnchorProvider interface for IDL loads — it is never asked to sign anything.
//
// Every user-facing signature (the v3 user-intent message, transactions) flows
// through the browser wallet adapter (`useWallet()` -> signMessage) in usePerps.ts.
// Do not pass the user's wallet into MangoClient: the SDK's signing helpers expect
// a Node keypair shape and cannot drive Phantom/Solflare popups.
//
// mango-v4 and Anchor are imported for their types only and pulled in with a
// dynamic import() at load time: a static import put ~2 MB of SDK into the entry
// chunk, because this module is reachable from the app shell (Header ->
// ConnectWallet -> features/one-click). Keep every value import below dynamic.
type LoadedGroup = { client: MangoClient; group: Group; connection: Connection; groupPk: string };

let cached: Promise<LoadedGroup> | null = null;
let lastCoverageReloadAtMs = 0;

// A market the group doesn't know triggers at most one reload per window, so a
// market listed by the gateway before it exists on chain can't cause a reload
// on every order.
const COVERAGE_RELOAD_MIN_INTERVAL_MS = 15 * 1000;

function clusterFromConfig(serverConfig: ServerConfig | null): 'mainnet-beta' | 'devnet' {
  if (serverConfig?.cluster === 'mainnet-beta') return 'mainnet-beta';
  return 'devnet';
}

/** Perp market indices listed by the gateway's /config. */
export function serverConfigPerpMarketIndices(serverConfig: ServerConfig | null): number[] {
  return (serverConfig?.markets ?? [])
    .map(m => m.market_index)
    .filter(i => Number.isInteger(i) && i >= 0);
}

/** Indices in `required` that the loaded group has no perp market for. */
export function missingPerpMarketIndices(
  knownIndices: Iterable<number>,
  required: Iterable<number>
): number[] {
  const known = new Set(knownIndices);
  return Array.from(new Set(required)).filter(i => !known.has(i));
}

/**
 * The client and group, loaded once and shared. The group's perp market list
 * signs into every order (canonical remaining accounts), so a group loaded
 * before markets were added makes every order fail with "account-shape
 * mismatch". It reloads when a caller needs a perp market index it lacks
 * (`requiredPerpMarketIndices`, or the markets in `serverConfig`), and after
 * `invalidateMangoGroup()`.
 */
export async function getMangoClientAndGroup(
  connection: Connection,
  serverConfig: ServerConfig | null = null,
  opts: { requiredPerpMarketIndices?: number[] } = {}
): Promise<{ client: MangoClient; group: Group }> {
  const programIdStr = serverConfig?.program_id ?? config.devnet.mangoProgramId;
  const groupPkStr = serverConfig?.group ?? config.devnet.mangoGroupPk;

  if (cached) {
    const pending = cached;
    const resolved = await pending.catch(() => null);
    if (!resolved) {
      // A failed load must not stick for the rest of the session.
      if (cached === pending) cached = null;
    } else if (resolved.connection === connection && resolved.groupPk === groupPkStr) {
      const missing = missingPerpMarketIndices(resolved.group.perpMarketsMapByMarketIndex.keys(), [
        ...serverConfigPerpMarketIndices(serverConfig),
        ...(opts.requiredPerpMarketIndices ?? []),
      ]);
      const canReload = Date.now() - lastCoverageReloadAtMs >= COVERAGE_RELOAD_MIN_INTERVAL_MS;
      if (missing.length === 0 || !canReload) return resolved;
      // Another caller may already be reloading.
      if (cached !== pending) return getMangoClientAndGroup(connection, serverConfig, opts);
      console.info('[mango-client] group lacks perp markets, reloading', { missing });
      lastCoverageReloadAtMs = Date.now();
    }
  }
  if (!programIdStr) throw new Error('Fermi program ID is not configured');
  if (!groupPkStr) throw new Error('Fermi group PK is not configured');

  const load = (async (): Promise<LoadedGroup> => {
    const [{ AnchorProvider, Wallet }, { MangoClient }] = await Promise.all([
      import('@coral-xyz/anchor'),
      import('@blockworks-foundation/mango-v4'),
    ]);
    const provider = new AnchorProvider(connection, new Wallet(Keypair.generate()), {
      commitment: 'confirmed',
    });
    const programId = new PublicKey(programIdStr);
    const cluster = clusterFromConfig(serverConfig);
    const client = await MangoClient.connect(provider, cluster, programId, {
      idsSource: 'get-program-accounts',
      // Skip the api.mngo.cloud price-impact fetch — it has no devnet data and hangs
      // for the OS TCP timeout (~75s) on networks where mngo.cloud is unreachable.
      // We don't use price-impact data; canonical remaining-accounts only need group
      // structure (banks, perp markets, oracles), which is read straight from chain.
      turnOffPriceImpactLoading: true,
    });
    const group = await client.getGroup(new PublicKey(groupPkStr));
    return { client, group, connection, groupPk: groupPkStr };
  })();
  cached = load;
  load.catch(() => {
    if (cached === load) cached = null;
  });
  return load;
}

/** Drop the cached group so the next caller loads it from chain again. */
export function invalidateMangoGroup(): void {
  cached = null;
}

// sha256("account:FermiAccount")[..8] / sha256("account:MangoAccount")[..8]. The
// program renamed its user account (naming-migration.md §2) but the layout after
// the discriminator is unchanged. The upstream SDK decodes with its bundled IDL
// ('mangoAccount'), so swap the discriminator back before handing it the bytes.
const FERMI_ACCOUNT_DISCRIMINATOR = Uint8Array.from([245, 36, 51, 8, 90, 127, 231, 244]);
const MANGO_ACCOUNT_DISCRIMINATOR = Uint8Array.from([243, 228, 247, 3, 169, 52, 175, 31]);

async function fetchFermiAccountInfo(
  connection: Connection,
  accountPk: PublicKey
): Promise<AccountInfo<Buffer>> {
  const ai = await connection.getAccountInfo(accountPk);
  if (!ai) throw new Error(`Fermi account ${accountPk.toBase58()} not found`);
  if (!FERMI_ACCOUNT_DISCRIMINATOR.every((b, i) => ai.data[i] === b)) {
    throw new Error(`Account ${accountPk.toBase58()} is not a FermiAccount`);
  }
  const data = Buffer.from(ai.data);
  data.set(MANGO_ACCOUNT_DISCRIMINATOR, 0);
  return { ...ai, data };
}

export async function fetchFermiAccount(
  client: MangoClient,
  connection: Connection,
  accountPk: PublicKey
): Promise<MangoAccount> {
  return client.getMangoAccountFromAi(
    accountPk,
    await fetchFermiAccountInfo(connection, accountPk)
  );
}

/**
 * The account's delegates. The SDK's `MangoAccount` drops the temporary
 * delegate, so this decodes the raw account instead.
 */
export async function fetchFermiAccountDelegates(
  client: MangoClient,
  connection: Connection,
  accountPk: PublicKey
): Promise<{ delegate: PublicKey; temporaryDelegate: PublicKey; temporaryDelegateExpiry: number }> {
  const ai = await fetchFermiAccountInfo(connection, accountPk);
  const raw = client.program.coder.accounts.decode('mangoAccount', ai.data);
  return {
    delegate: raw.delegate,
    temporaryDelegate: raw.temporaryDelegate,
    // Unix seconds on-chain.
    temporaryDelegateExpiry: raw.temporaryDelegateExpiry.toNumber(),
  };
}

export async function reloadMangoGroup(
  connection: Connection,
  serverConfig: ServerConfig | null = null
): Promise<Group> {
  invalidateMangoGroup();
  const { group } = await getMangoClientAndGroup(connection, serverConfig);
  return group;
}
