/**
 * FLP vault claims (/claims): a thin page around the `FlpClaimPanel` feature.
 * Stays open in maintenance mode, and needs a wallet but no invite.
 */
import { FlpClaimPanel } from '@/features/flp-claims';

function ClaimsPage() {
  return (
    <div className="flex flex-col px-3 py-6 md:px-6 md:py-10">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <header className="space-y-2 px-1">
          <h1 className="font-serif text-4xl leading-none font-light tracking-[-0.02em] text-rock md:text-5xl">
            FLP vault claims
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-rock/70">
            See the FLP vault shares your wallet held before the exploit and what they were worth,
            then confirm your claim.
          </p>
        </header>
        <FlpClaimPanel />
      </div>
    </div>
  );
}

export default ClaimsPage;
