/**
 * WalletPickerDialog.tsx
 * The wallet picker as a dialog, for logins started outside the access gate
 * (points pages). `walletPickerOpenAtom` opens it.
 */
import { useCallback } from 'react';
import { useAtom } from 'jotai';
import { Wallet } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { WalletList } from './WalletList';
import { walletPickerOpenAtom } from './pickerAtom';

export function WalletPickerDialog() {
  const [open, setOpen] = useAtom(walletPickerOpenAtom);
  const close = useCallback(() => setOpen(false), [setOpen]);

  return (
    <Dialog open={open} onOpenChange={setOpen} presentation="auto">
      <DialogContent className="max-w-md gap-5 p-5">
        <WalletPickerHeader />
        <WalletList onConnected={close} />
        <WalletPickerFootnote />
      </DialogContent>
    </Dialog>
  );
}

export function WalletPickerHeader({ description }: { description?: string }) {
  return (
    <DialogHeader className="gap-2 pr-6">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center border border-amber-200/40 bg-amber-200/10 text-amber-200 [&_svg]:size-4">
          <Wallet className="size-6" />
        </span>
        <DialogTitle className="text-base font-semibold">Connect your wallet</DialogTitle>
      </div>
      <DialogDescription className="text-sm leading-relaxed text-rock/60">
        {description ?? 'Pick a Solana wallet to continue.'}
      </DialogDescription>
    </DialogHeader>
  );
}

export function WalletPickerFootnote() {
  return (
    <p className="text-xs leading-relaxed text-rock/45">
      Connecting shares your address only. Nothing is signed or sent until you approve it in your
      wallet.
    </p>
  );
}
