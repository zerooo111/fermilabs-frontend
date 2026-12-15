import { Warning } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { useMarketTradingState } from '@/entities/market';

/** Why orders and cancels are off on this market; nothing while they are on. */
export function IntakeBlockedNotice({
  marketId,
  className,
}: {
  marketId: string | null | undefined;
  className?: string;
}) {
  const { blockedReason, status } = useMarketTradingState(marketId);
  if (!blockedReason) return null;
  return (
    <p
      role="status"
      className={cn(
        'flex items-start gap-1.5 text-xs',
        status === 'dark' ? 'text-rock/70' : 'text-amber-200',
        className
      )}
    >
      <Warning size={14} className="mt-px shrink-0" />
      {blockedReason}
    </p>
  );
}
