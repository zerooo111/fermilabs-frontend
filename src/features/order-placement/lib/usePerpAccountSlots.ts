/**
 * The trader's Fermi account perp slots, the selected market's on-chain
 * `reduce_only` flag, and the owner-signed `account_expand` that adds slots.
 *
 * Both reads go straight to chain: the gateway does not report slot counts,
 * and the group cached in mango-client.ts is a snapshot from page load, so its
 * `reduceOnly` can be stale.
 */
import { useCallback } from 'react';
import { useAnchorWallet, useConnection, useWallet } from '@solana/wallet-adapter-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAtomValue } from 'jotai';
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import type { Group, MangoClient } from '@blockworks-foundation/mango-v4';

import { config } from '@/shared/config/constants';
import { serverConfigAtom } from '@/entities/server';
import { useAccountMangoAccount } from '@/shared/hooks/useAccount';
import { enrichSendError, pollForConfirmation } from '@/shared/hooks/useMangoMarginDeposit';
import { fetchFermiAccount, getMangoClientAndGroup } from '@/shared/lib/mango-client';
import { decodeMangoError, insufficientFundsMessage } from '@/shared/lib/solana/mangoErrors';

/** `IxGate::AccountExpand` bit in the group's `ix_gate` (a set bit disables it). */
const ACCOUNT_EXPAND_GATE_BIT = 3;

export interface PerpAccountSlots {
  /** `market_index` of every perp slot, used or not (65535 = unused). */
  perpSlotMarketIndices: number[];
  tokenSlotCount: number;
  serum3SlotCount: number;
  perpOoSlotCount: number;
  /** False when the group's ix gate disables `account_expand`. */
  expandEnabled: boolean;
}

const slotsQueryKey = (account: string | null) => ['fermi-perp-slots', account] as const;

export function usePerpAccountSlots() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const serverConfig = useAtomValue(serverConfigAtom);
  const { pk: fermiAccountPk } = useAccountMangoAccount(publicKey?.toBase58());

  return useQuery<PerpAccountSlots>({
    queryKey: slotsQueryKey(fermiAccountPk),
    enabled: !!fermiAccountPk,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { client, group } = await getMangoClientAndGroup(connection, serverConfig);
      const account = await fetchFermiAccount(client, connection, new PublicKey(fermiAccountPk!));
      return {
        perpSlotMarketIndices: account.perps.map(p => Number(p.marketIndex)),
        tokenSlotCount: account.tokens.length,
        serum3SlotCount: account.serum3.length,
        perpOoSlotCount: account.perpOpenOrders.length,
        expandEnabled: !group.ixGate.testn(ACCOUNT_EXPAND_GATE_BIT),
      };
    },
  });
}

/** The market's on-chain `reduce_only` flag, re-read every 30 s. */
export function usePerpMarketReduceOnly(marketIndex: number | null) {
  const { connection } = useConnection();
  const serverConfig = useAtomValue(serverConfigAtom);
  const perpMarket =
    marketIndex === null
      ? undefined
      : (
          serverConfig?.markets.find(m => m.market_index === marketIndex) as
            | { perp_market?: string }
            | undefined
        )?.perp_market;

  return useQuery<boolean>({
    queryKey: ['fermi-perp-market-reduce-only', perpMarket ?? null],
    enabled: !!perpMarket,
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { client } = await getMangoClientAndGroup(connection, serverConfig);
      const info = await connection.getAccountInfo(new PublicKey(perpMarket!));
      if (!info) return false;
      const decoded = client.program.coder.accounts.decode('perpMarket', info.data) as {
        reduceOnly: number | boolean;
      };
      return Boolean(decoded.reduceOnly);
    },
  });
}

/**
 * `account_expand(token, serum3, perp, perp_oo)`, signed and paid by the owner.
 * Keeps every other slot count as it is; this build of the program requires
 * serum3 (and the v2/v3 tcs/openbook counts) to be 0.
 */
export async function buildAccountExpandInstruction(input: {
  connection: Connection;
  client: MangoClient;
  group: Group;
  fermiAccount: PublicKey;
  owner: PublicKey;
  tokenCount: number;
  perpCount: number;
  perpOoCount: number;
}): Promise<TransactionInstruction> {
  const { connection, client, group, fermiAccount, owner, tokenCount, perpCount, perpOoCount } =
    input;
  const [{ AnchorProvider, Program }, { IDL: MANGO_V4_IDL }] = await Promise.all([
    import('@coral-xyz/anchor'),
    import('@/shared/lib/mango-v4-idl'),
  ]);
  // Building an instruction never signs, so a read-only provider is enough.
  const readOnlyWallet = {
    publicKey: owner,
    signTransaction: () => Promise.reject(new Error('read-only provider')),
    signAllTransactions: () => Promise.reject(new Error('read-only provider')),
  };
  const provider = new AnchorProvider(connection, readOnlyWallet as any, {});
  const program = new Program(MANGO_V4_IDL as any, client.programId, provider);
  return program.methods
    .accountExpand(tokenCount, 0, perpCount, perpOoCount)
    .accounts({
      group: group.publicKey,
      account: fermiAccount,
      owner,
      payer: owner,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

/** Adds `addSlots` perp position slots to the trader's Fermi account. */
export function useExpandPerpSlots() {
  const { connection } = useConnection();
  const anchorWallet = useAnchorWallet();
  const serverConfig = useAtomValue(serverConfigAtom);
  const queryClient = useQueryClient();
  const { pk: fermiAccountPk } = useAccountMangoAccount(anchorWallet?.publicKey.toBase58());

  return useCallback(
    async (addSlots = 1): Promise<string> => {
      if (!anchorWallet || !fermiAccountPk) throw new Error('Wallet or Fermi account missing');
      const { client, group } = await getMangoClientAndGroup(connection, serverConfig);
      const accountPk = new PublicKey(fermiAccountPk);
      // Fresh counts: the ix sets absolute sizes, so a stale read could shrink.
      const account = await fetchFermiAccount(client, connection, accountPk);
      const ix = await buildAccountExpandInstruction({
        connection,
        client,
        group,
        fermiAccount: accountPk,
        owner: anchorWallet.publicKey,
        tokenCount: account.tokens.length,
        perpCount: account.perps.length + addSlots,
        perpOoCount: account.perpOpenOrders.length,
      });

      // Simulate first so a program error reads as a sentence, not a wallet warning.
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash(
        config.devnet.commitment
      );
      const tx = new Transaction({
        feePayer: anchorWallet.publicKey,
        recentBlockhash: blockhash,
      }).add(ix);
      const sim = await connection.simulateTransaction(tx).catch(() => null);
      if (sim?.value.err) {
        const logs = sim.value.logs ?? null;
        const decoded = await decodeMangoError(sim.value.err, logs);
        throw new Error(
          insufficientFundsMessage(sim.value.err, logs) ??
            decoded?.message ??
            'Could not expand the account. Please try again.'
        );
      }

      const signed = await anchorWallet.signTransaction(tx);
      let signature: string;
      try {
        signature = await connection.sendRawTransaction(signed.serialize(), {
          skipPreflight: true,
          maxRetries: 10,
        });
      } catch (err) {
        console.error('Account expand send failed:', await enrichSendError(err));
        throw new Error('Could not send the transaction. Please try again.');
      }
      const confirmed = await pollForConfirmation(
        connection,
        signature,
        lastValidBlockHeight,
        config.devnet.commitment
      );
      if (!confirmed) {
        throw new Error(
          'The transaction was not confirmed in time. Check your wallet activity, then try again.'
        );
      }
      await queryClient.invalidateQueries({ queryKey: slotsQueryKey(fermiAccountPk) });
      return signature;
    },
    [anchorWallet, connection, fermiAccountPk, queryClient, serverConfig]
  );
}
