import { describe, expect, it } from 'vitest';
import {
  decodePerpMarketFlags,
  decodeQueuePauseIngress,
  deriveExecutionQueueV5Address,
  derivePerpMarketAddress,
  deriveTradingState,
  intakeBlockedReason,
  isIntakeBlocked,
} from './trading-state';

const PROGRAM = 'FRMiX94PWHbndvySq8xyRx185GvPeggUeKaLmZgVdd4';
const GROUP = '2mDvxS4A6bJyR3RjLwvBWeNuFvCAaQ26ss7w1jUChRse';

function perpMarket({
  index,
  reduceOnly = false,
  minFunding = 1,
  maxFunding = 1,
}: {
  index: number;
  reduceOnly?: boolean;
  minFunding?: number;
  maxFunding?: number;
}): Uint8Array {
  const data = new Uint8Array(2816);
  data.set([10, 223, 12, 44, 107, 245, 55, 247], 0);
  new DataView(data.buffer).setUint16(42, index, true);
  data[680 + 6] = minFunding;
  data[696 + 6] = maxFunding;
  data[872] = reduceOnly ? 1 : 0;
  return data;
}

describe('addresses', () => {
  // The note's PerpMarket table, and prod's queue/perp market for market 0.
  it('derives the r9 PDAs', () => {
    expect(derivePerpMarketAddress(PROGRAM, GROUP, 0).toBase58()).toBe(
      '2jUszh9DyyAEFUvDR9mRLYEprLoC9w6pgpYRQVGoMPRM'
    );
    expect(derivePerpMarketAddress(PROGRAM, GROUP, 3).toBase58()).toBe(
      'CAoisqDEL13NSt9nUMNSvUg66EQvzme4XuLa8cwBRhan'
    );
    expect(derivePerpMarketAddress(PROGRAM, GROUP, 8).toBase58()).toBe(
      '5P9XeTtKhDmyZMeyNpWHX6yEQEEc837gcWzpc5PiHATY'
    );
    expect(deriveExecutionQueueV5Address(PROGRAM, GROUP, 0).toBase58()).toBe(
      '2qzZteLYcn5nWGnhoZDTBjDPnPHSF7CAS8VJfq2s8Jko'
    );
  });
});

describe('decodeQueuePauseIngress', () => {
  it('reads byte 73', () => {
    const data = new Uint8Array(119000);
    expect(decodeQueuePauseIngress(data)).toBe(false);
    data[73] = 1;
    expect(decodeQueuePauseIngress(data)).toBe(true);
    expect(decodeQueuePauseIngress(null)).toBeNull();
    expect(decodeQueuePauseIngress(new Uint8Array(10))).toBeNull();
  });
});

describe('decodePerpMarketFlags', () => {
  it('reads reduce-only and zero funding bounds', () => {
    expect(decodePerpMarketFlags(perpMarket({ index: 3 }), 3)).toEqual({
      reduceOnly: false,
      fundingZero: false,
    });
    expect(
      decodePerpMarketFlags(
        perpMarket({ index: 3, reduceOnly: true, minFunding: 0, maxFunding: 0 }),
        3
      )
    ).toEqual({ reduceOnly: true, fundingZero: true });
    expect(decodePerpMarketFlags(perpMarket({ index: 3, minFunding: 0 }), 3)?.fundingZero).toBe(
      false
    );
  });

  it('rejects other accounts', () => {
    expect(decodePerpMarketFlags(perpMarket({ index: 4 }), 3)).toBeNull();
    const wrong = perpMarket({ index: 3 });
    wrong[0] = 0;
    expect(decodePerpMarketFlags(wrong, 3)).toBeNull();
    expect(decodePerpMarketFlags(null, 3)).toBeNull();
  });
});

describe('deriveTradingState', () => {
  const live = { reduceOnly: false, fundingZero: false };
  it('maps the chain flags to a status', () => {
    expect(deriveTradingState({ pauseIngress: null, flags: live, hasSessions: true }).status).toBe(
      'unknown'
    );
    expect(
      deriveTradingState({
        pauseIngress: true,
        flags: { reduceOnly: true, fundingZero: true },
        hasSessions: true,
      }).status
    ).toBe('dark');
    expect(deriveTradingState({ pauseIngress: true, flags: live, hasSessions: false }).status).toBe(
      'paused'
    );
    expect(
      deriveTradingState({
        pauseIngress: false,
        flags: { reduceOnly: false, fundingZero: true },
        hasSessions: true,
      }).status
    ).toBe('closed');
    // Crypto markets have no CLOSED regime.
    expect(
      deriveTradingState({
        pauseIngress: false,
        flags: { reduceOnly: false, fundingZero: true },
        hasSessions: false,
      }).status
    ).toBe('open');
    expect(deriveTradingState({ pauseIngress: false, flags: null, hasSessions: true })).toEqual({
      status: 'open',
      reduceOnly: false,
    });
  });

  it('blocks intake only before launch (dark)', () => {
    expect(isIntakeBlocked('paused')).toBe(false);
    expect(isIntakeBlocked('dark')).toBe(true);
    expect(isIntakeBlocked('closed')).toBe(false);
    expect(isIntakeBlocked('unknown')).toBe(false);
    expect(intakeBlockedReason('open')).toBeNull();
    expect(intakeBlockedReason('dark')).toMatch(/opens soon/);
    expect(intakeBlockedReason('paused')).toBeNull();
  });
});
