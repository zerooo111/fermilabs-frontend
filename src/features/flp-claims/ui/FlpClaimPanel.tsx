/**
 * The connected wallet's FLP vault claim: its shares and their value at the
 * snapshot before the exploit, and a button that has the wallet sign a message
 * with those amounts to register the claim.
 */
import { useEffect, type ReactNode } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Check, ShieldAlert } from 'lucide-react';
import { useWalletLogin } from '@/entities/wallet';
// The file, not the feature index: keeps the vault SDK out of this page.
import { devOwner } from '@/features/flp-vault/model/devOwner';
import { LINKS } from '@/shared/config/links';
import { posthog } from '@/shared/lib/analytics';
import { Button } from '@/shared/ui/button';
import { Eyebrow, Panel } from '@/shared/ui/panel';
import type { FlpAllocation, FlpClaimStatus } from '../api/claimsClient';
import { dateTimeUtc, groupAmount } from '../model/format';
import { confirmErrorText, useConfirmFlpClaim, useFlpClaim } from '../model/useFlpClaim';

function SupportLink({ children }: { children: ReactNode }) {
  return (
    <a
      href={LINKS.DISCORD}
      target="_blank"
      rel="noreferrer"
      onClick={() => posthog.capture('flp_claim_support_clicked')}
      className="text-amber-200 underline underline-offset-4 hover:text-amber-100"
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Notice({
  title,
  body,
  children,
}: {
  title: string;
  body: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <h2 className="text-base font-medium text-rock">{title}</h2>
      <p className="max-w-sm text-sm leading-relaxed text-rock/65">{body}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
      <dt className="text-sm text-rock/65">{label}</dt>
      <dd className="min-w-0 font-mono text-sm break-all text-rock tabular-nums">{children}</dd>
    </div>
  );
}

function Confirm({ status }: { status: FlpClaimStatus }) {
  const { publicKey } = useWallet();
  const confirm = useConfirmFlpClaim();
  const error = confirm.isError ? confirmErrorText(confirm.error) : null;

  if (status.claim) {
    return (
      <div role="status" className="flex items-start gap-3">
        <Check className="mt-0.5 size-4 shrink-0 text-lichen" aria-hidden />
        <div className="space-y-1">
          <p className="text-sm font-medium text-rock">Claim confirmed</p>
          <p className="text-sm text-rock/65">
            Registered {dateTimeUtc(status.claim.created_at_ms)} for{' '}
            {groupAmount(status.claim.shares)} shares, ${groupAmount(status.claim.value_usd)}. You
            don't need to do anything else.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="w-full"
        disabled={confirm.isPending || !publicKey || !status.message}
        onClick={() => confirm.mutate({ wallet: status.wallet, message: status.message! })}
      >
        {confirm.isPending ? 'Confirm in your wallet…' : 'Confirm claim'}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="text-xs leading-relaxed text-rock/60">
        Your wallet will ask you to sign a message with these amounts. It isn't a transaction and
        moves no funds. Confirming registers your claim for if refunds become available; it doesn't
        guarantee a refund.
      </p>
    </div>
  );
}

function Allocation({ status, allocation }: { status: FlpClaimStatus; allocation: FlpAllocation }) {
  const { snapshot, wallet } = status;
  return (
    <>
      <div className="grid gap-px border-b border-outline bg-outline sm:grid-cols-2">
        <div className="flex flex-col gap-2 bg-background px-4 py-5 sm:px-5">
          <Eyebrow>Your FLP shares</Eyebrow>
          <span className="font-mono text-2xl font-semibold text-rock tabular-nums">
            {groupAmount(allocation.shares)}
          </span>
        </div>
        <div className="flex flex-col gap-2 bg-background px-4 py-5 sm:px-5">
          <Eyebrow>Value before the exploit</Eyebrow>
          <span className="font-mono text-2xl font-semibold text-amber-200 tabular-nums">
            ${groupAmount(allocation.value_usd)}
          </span>
        </div>
      </div>
      <dl className="divide-y divide-outline border-b border-outline">
        <Row label="Wallet">{wallet}</Row>
        <Row label="Shares in your wallet's vault account">
          {groupAmount(allocation.shares_held)}
        </Row>
        <Row label="Shares you hadn't claimed from the vault yet">
          {groupAmount(allocation.shares_unclaimed)}
        </Row>
        <Row label="Value per share">${snapshot.nav_per_share}</Row>
        <Row label="Snapshot">
          {dateTimeUtc(snapshot.at)} · slot {snapshot.slot}
        </Row>
      </dl>
      <div className="px-4 py-5 sm:px-5">
        {/* Keyed so a failed attempt doesn't show under the next wallet. */}
        <Confirm key={wallet} status={status} />
      </div>
    </>
  );
}

function Body() {
  const { publicKey, connecting } = useWallet();
  const { openLogin } = useWalletLogin();
  const wallet = publicKey?.toBase58() ?? devOwner() ?? undefined;
  const claim = useFlpClaim(wallet);

  // One event per wallet checked: what it was shown.
  const shown = claim.isError
    ? 'load_failed'
    : !claim.data
      ? null
      : claim.data.claim
        ? 'confirmed'
        : claim.data.allocation
          ? 'eligible'
          : 'not_in_snapshot';
  useEffect(() => {
    if (!shown) return;
    if (shown === 'load_failed') posthog.capture('flp_claim_load_failed');
    else posthog.capture('flp_claim_viewed', { state: shown });
    // `shown` turning to confirmed after signing is flp_claim_succeeded's to report.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet, shown === null, shown === 'load_failed']);

  if (!wallet) {
    return (
      <Notice
        title="Connect your wallet"
        body="Use the wallet you deposited to the FLP vault with. You don't need an invite code."
      >
        <Button
          onClick={() => {
            posthog.capture('flp_claim_connect_clicked');
            openLogin();
          }}
          disabled={connecting}
        >
          {connecting ? 'Connecting…' : 'Connect wallet'}
        </Button>
      </Notice>
    );
  }
  if (claim.isPending) {
    return (
      <div role="status" className="space-y-4 px-4 py-6 sm:px-5">
        <span className="sr-only">Loading your FLP shares</span>
        <span className="skeleton-bone block h-16 w-full motion-reduce:animate-none!" />
        <span className="skeleton-bone block h-40 w-full motion-reduce:animate-none!" />
        <span className="skeleton-bone block h-10 w-full motion-reduce:animate-none!" />
      </div>
    );
  }
  if (claim.isError) {
    return (
      <Notice title="Couldn't load your shares" body="Your claim isn't affected. Try again.">
        <Button variant="outline" onClick={() => claim.refetch()} disabled={claim.isFetching}>
          Try again
        </Button>
      </Notice>
    );
  }
  const { allocation, snapshot } = claim.data;
  if (!allocation) {
    return (
      <Notice
        title="No FLP shares for this wallet"
        body={
          <>
            <span className="font-mono break-all">{wallet}</span> held no FLP vault shares at the
            snapshot on {dateTimeUtc(snapshot.at)}. If you deposited with another wallet, connect
            that one.
          </>
        }
      />
    );
  }
  return <Allocation status={claim.data} allocation={allocation} />;
}

export function FlpClaimPanel() {
  return (
    <div className="space-y-4">
      <aside
        aria-label="Fake site warning"
        className="flex items-start gap-3 border border-amber-200/40 bg-amber-200/[0.06] px-4 py-3 sm:px-5"
      >
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-200" aria-hidden />
        <div className="space-y-1 text-sm leading-relaxed">
          <p className="font-medium text-rock">Watch out for fake claim sites</p>
          <p className="text-rock/70">
            The only official page is{' '}
            <span className="font-mono whitespace-nowrap text-rock">app.fermi.trade/claims</span>.
            Claiming never needs a payment, a transaction or your seed phrase. Ignore links sent to
            you in direct messages.
          </p>
        </div>
      </aside>
      <Panel>
        <Body />
      </Panel>
      <p className="px-1 text-sm text-rock/65">
        If anything looks incorrect, <SupportLink>contact support on Discord</SupportLink>.
      </p>
    </div>
  );
}
