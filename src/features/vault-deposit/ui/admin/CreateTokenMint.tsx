import { useState } from 'react';
import { useAnchorWallet } from '@solana/wallet-adapter-react';
import { createMint } from '../../../../shared/lib/solana/helpers';
import { Button } from '../../../../shared/ui/button';
import { PublicKey } from '@solana/web3.js';
import { useVaultClient } from '../../lib/useVaultProgram';
import { toast } from '@/shared/ui/toast';

export function CreateTokenMintFlow() {
  const [tokenMint, setTokenMint] = useState<PublicKey | null>(null);
  const [tokenMintTx, setTokenMintTx] = useState<string>('');

  const vaultClient = useVaultClient();
  const wallet = useAnchorWallet();

  const handleCreateMint = async () => {
    try {
      if (!vaultClient) {
        throw new Error('Vault client not found');
      }
      if (!wallet) {
        throw new Error('Wallet not found');
      }
      // Create Mint
      const { signature, mintAddress } = await createMint(vaultClient.provider, 9);
      setTokenMint(mintAddress);
      setTokenMintTx(signature);
    } catch (err) {
      // Silent error handling
      // @ts-expect-error : err is not defined
      toast.error(err?.message ?? 'Failed to create mint');
    }
  };
  // Create a new token mint
  // mint tokens to the keypair

  return (
    <div className="border border-rock/20 bg-rock p-6 flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl">Create Token Mint</h1>
        <Button onClick={handleCreateMint}>Create Mint</Button>
      </div>
      {tokenMint && (
        <div className="flex gap-2 hover:text-blue-500"> Token Mint: {tokenMint.toBase58()} </div>
      )}
      {tokenMintTx && (
        <a
          href={`https://explorer.solana.com/tx/${tokenMintTx}`}
          target="_blank"
          rel="noreferrer"
          className="text-blue-500"
        >
          View Transaction on Solan Explorer
        </a>
      )}
      <hr className="w-full border-rock/20" />
    </div>
  );
}
