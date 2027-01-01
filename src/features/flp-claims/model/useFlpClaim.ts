import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWallet } from '@solana/wallet-adapter-react';
import axios from 'axios';
import bs58 from 'bs58';
import { posthog } from '@/shared/lib/analytics';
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
      posthog.capture('flp_claim_attempted');
      if (!signMessage) throw new Error('sign_message_unsupported');
      if (publicKey?.toBase58() !== wallet) throw new Error('wallet_changed');
      const signature = await signMessage(new TextEncoder().encode(message));
      return registerFlpClaim({ wallet, signature: bs58.encode(signature) });
    },
    onSuccess: (status: FlpClaimStatus) => {
      posthog.capture('flp_claim_succeeded');
      queryClient.setQueryData(claimKey(status.wallet), status);
    },
    onError: e => {
      const reason = confirmErrorReason(e);
      if (reason === 'declined') posthog.capture('flp_claim_declined');
      else posthog.capture('flp_claim_failed', { reason, message: errorText(e).slice(0, 200) });
    },
  });
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** A short code for why a confirmation failed, for analytics and for the message below. */
export function confirmErrorReason(e: unknown): string {
  if (axios.isAxiosError(e)) return e.response?.data?.error ?? 'network';
  const text = errorText(e);
  if (text === 'sign_message_unsupported' || text === 'wallet_changed') return text;
  return /reject|declin|denied|cancel/i.test(text) ? 'declined' : 'wallet_error';
}

/** What to tell the user about a failed confirmation; null when they declined it. */
export function confirmErrorText(e: unknown): string | null {
  switch (confirmErrorReason(e)) {
    case 'declined':
      return null;
    case 'bad_signature':
      return "We couldn't verify this wallet's signature. Contact support and we'll register your claim with you.";
    case 'sign_message_unsupported':
      return "This wallet can't sign messages. Contact support and we'll register your claim with you.";
    case 'wallet_changed':
      return 'Your wallet changed. Check the amounts and try again.';
    case 'wallet_error':
      return "Your wallet didn't sign the message. Try again.";
    default:
      return "Your claim wasn't saved. Try again in a minute.";
  }
}
