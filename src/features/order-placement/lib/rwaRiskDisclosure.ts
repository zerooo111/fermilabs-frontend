/**
 * DRAFT, pending Fermi compliance sign-off (RWA note §7). Replace this copy
 * with the approved wording before it reaches users; only RwaRiskNotice reads it.
 */
export const RWA_RISK_DISCLOSURE: readonly string[] = [
  'This is a synthetic perpetual priced from third-party references. It is not a share and is not issued or endorsed by the company named.',
  'While the underlying market is closed, the price is synthetic and held within a band. It can jump when the market reopens, by more than the band.',
  'At 10x leverage, a move of about 5% against a full-leverage position liquidates it.',
  'There is no insurance fund: losses beyond an account’s collateral are shared across the platform.',
];
