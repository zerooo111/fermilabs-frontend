/**
 * Risk notice for the RWA perps (NVDA, ANT, SKHYNIX, SPCX, GOOGL, AAPL),
 * shown under the trade ticket on those markets only.
 */
import { Info } from '@phosphor-icons/react';
import { isRwaMarket, marketListing } from '@/entities/market';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
// Draft copy, pending compliance sign-off.
import { RWA_RISK_DISCLOSURE } from '../lib/rwaRiskDisclosure';

export function RwaRiskNotice({ marketName }: { marketName: string | null | undefined }) {
  if (!isRwaMarket(marketName)) return null;
  const company = marketListing(marketName)?.displayName;

  return (
    <Popover>
      <PopoverTrigger className="flex items-center gap-1.5 self-start text-[11px] text-rock/50 transition-colors hover:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-amber-200">
        <Info size={12} className="shrink-0" />
        <span className="underline decoration-rock/30 decoration-dotted underline-offset-2">
          Synthetic perp{company ? ` on ${company}` : ''}: read the risks
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-xs text-rock/70">
          {RWA_RISK_DISCLOSURE.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
