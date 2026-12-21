/**
 * The funding history panel: the live rate, what it annualizes to, the
 * window's average, and the rate over time.
 *
 * Loaded on demand (see `FundingCell`), so the chart library stays out of
 * the trading page's first load.
 */
import { useMemo, useState } from 'react';

// The time-series chart the vault pages use; nothing vault-specific in it.
import { VaultChart } from '@/features/vaults/ui/VaultChart';
import { Segmented, type SegmentedOption } from '@/shared/ui/segmented';
import { cn } from '@/lib/utils';

import type { FundingWindow } from '../api/fundingClient';
import {
  annualizedPct,
  coverageLabel,
  formatAnnualizedPct,
  formatFundingPct,
  isPartialWindow,
  payerLabel,
  toChartPoints,
} from '../lib/funding';
import { useFundingHistory } from '../model/useFundingHistory';

const WINDOWS: ReadonlyArray<SegmentedOption<FundingWindow>> = [
  { value: '24h', label: '24h', title: 'Last 24 hours' },
  { value: '7d', label: '7d', title: 'Last 7 days' },
  { value: '30d', label: '30d', title: 'Last 30 days' },
];

const CHART_HEIGHT = 148;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] leading-none text-rock/55">{label}</span>
      <span className="font-mono text-sm tabular-nums text-rock">{value}</span>
      {hint && <span className="text-[11px] leading-tight text-rock/45">{hint}</span>}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-center justify-center px-4 text-center text-xs text-rock/55"
      style={{ height: CHART_HEIGHT }}
    >
      {children}
    </div>
  );
}

export default function FundingHistoryPanel({
  marketId,
  marketName,
  liveDailyPct,
}: {
  marketId: string;
  marketName: string;
  /** The rate the header is showing, so the panel agrees with it to the tick. */
  liveDailyPct: number | null;
}) {
  const [window, setWindow] = useState<FundingWindow>('24h');
  const { data, isPending, isError } = useFundingHistory(marketId, window, true);

  const daily = liveDailyPct ?? data?.current.daily_pct ?? null;
  const hourly = daily != null ? daily / 24 : null;

  const points = useMemo(
    () => (data ? toChartPoints(data.history, new Date().getTimezoneOffset()) : []),
    [data]
  );
  const partial = data ? isPartialWindow(data.history, data.bucket_secs, window) : false;
  const coverage = data ? coverageLabel(data.history, data.bucket_secs) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-rock">{marketName} funding</span>
          <span className="text-[11px] text-rock/55">{payerLabel(daily)}</span>
        </div>
        <Segmented
          value={window}
          onChange={setWindow}
          options={WINDOWS}
          aria-label="Funding history window"
          mono
        />
      </div>

      <div className="grid grid-cols-3 gap-3 border-y border-outline py-2.5">
        <Stat
          label="Now, per day"
          value={formatFundingPct(daily)}
          hint={`${formatFundingPct(hourly)} per hour`}
        />
        <Stat
          label="Annualized"
          value={formatAnnualizedPct(annualizedPct(daily))}
          hint="at the current rate"
        />
        <Stat
          label={`${window} average`}
          value={formatFundingPct(data?.avg_daily_pct)}
          hint="per day"
        />
      </div>

      <div className={cn('relative', isPending && 'animate-pulse')}>
        {isError ? (
          <Notice>Funding history isn’t available right now.</Notice>
        ) : isPending ? (
          <Notice>Loading…</Notice>
        ) : points.length < 2 ? (
          <Notice>Not enough history yet. Samples are recorded once a minute.</Notice>
        ) : (
          <VaultChart
            data={points}
            mode="area"
            formatValue={n => `${n.toFixed(4)}%`}
            height={CHART_HEIGHT}
            intraday={window !== '30d'}
          />
        )}
      </div>

      <p className="text-[11px] leading-snug text-rock/45">
        Daily rate over time, in your local time.
        {partial && coverage && points.length >= 2
          ? ` Recorded history covers ${coverage} so far.`
          : ''}
      </p>
    </div>
  );
}
