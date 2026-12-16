import { describe, expect, it } from 'vitest';
import { excludedSummary, metricDefinition, reasonLabel } from './tradingNote';

const acct = (reason: string, i = 0) => ({ account: `${reason}${i}`, reason });

describe('metricDefinition', () => {
  it('says that only taker fills count while that is the case', () => {
    expect(metricDefinition('volume', 'taker')).toContain("aren't counted yet");
    expect(metricDefinition('trades', 'taker')).toContain("aren't counted yet");
    expect(metricDefinition('volume', 'both')).toBe(
      'Volume is the USD value of every trade the wallet was part of.'
    );
    expect(metricDefinition('trades', 'both')).not.toContain('yet');
  });

  it('has nothing to say about points', () => {
    expect(metricDefinition('points', 'taker')).toBeNull();
  });
});

describe('excludedSummary', () => {
  it('is empty when every account is ranked', () => {
    expect(excludedSummary([])).toBeNull();
  });

  it('names one vault', () => {
    expect(excludedSummary([acct('vault')])).toBe("Not ranked: the FLP vault's own account.");
  });

  it('counts each reason and joins them', () => {
    expect(
      excludedSummary([
        acct('vault'),
        acct('configured', 1),
        acct('configured', 2),
        acct('synthetic'),
      ])
    ).toBe(
      "Not ranked: the FLP vault's own account, 2 accounts run by Fermi and synthetic liquidity."
    );
    expect(excludedSummary([acct('vault', 1), acct('vault', 2), acct('configured')])).toBe(
      'Not ranked: 2 vault accounts and 1 account run by Fermi.'
    );
  });

  it('never prints an address, and counts a reason it does not know', () => {
    const text = excludedSummary([acct('synthetic'), acct('mystery')]);
    expect(text).toBe('Not ranked: synthetic liquidity and 1 other account.');
    expect(text).not.toContain('mystery0');
    expect(reasonLabel('mystery')).toBe('Other');
    expect(reasonLabel('vault')).toBe('FLP vault');
  });
});
