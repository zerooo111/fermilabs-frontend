import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWallet } from '@solana/wallet-adapter-react';
import axios from 'axios';
import bs58 from 'bs58';
import { fetchFlpClaim, registerFlpClaim, type FlpClaimStatus } from '../api/claimsClient';

const claimKey = (wallet: string | undefined) => ['flp-claim', wallet];

export function useFlpClaim(wallet: string | undefined) {
  return useQuery({
    queryKey: claimKey(wallet),
    queryFn: ({ signal }) => fetchFlpClaim(wallet!, signal),
    enabled: !!wallet,
    staleTime: 60_000,
    retry: 1,
  });
}

/** Asks the wallet to sign its claim message, then registers the claim. */
export function useConfirmFlpClaim() {
  const { publicKey, signMessage } = useWallet();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ wallet, message }: { wallet: string; message: string }) => {
      if (!signMessage) throw new Error('sign_message_unsupported');
      if (publicKey?.toBase58() !== wallet) throw new Error('wallet_changed');
      const signature = await signMessage(new TextEncoder().encode(message));
      return registerFlpClaim({ wallet, signature: bs58.encode(signature) });
    },
    onSuccess: (status: FlpClaimStatus) =>
      queryClient.setQueryData(claimKey(status.wallet), status),
  });
}

/** What to tell the user about a failed confirmation; null when they declined it. */
export function confirmErrorText(e: unknown): string | null {
  if (axios.isAxiosError(e)) {
    return e.response?.data?.error === 'bad_signature'
      ? "We couldn't verify this wallet's signature. Contact support and we'll register your claim with you."
      : "Your claim wasn't saved. Try again in a minute.";
  }
  const text = e instanceof Error ? e.message : '';
  if (/reject|declin|denied|cancel/i.test(text)) return null;
  if (text === 'sign_message_unsupported') {
    return "This wallet can't sign messages. Contact support and we'll register your claim with you.";
  }
  if (text === 'wallet_changed') return 'Your wallet changed. Check the amounts and try again.';
  return "Your wallet didn't sign the message. Try again.";
}
