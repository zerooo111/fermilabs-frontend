import { describe, expect, it } from 'vitest';
import { boardPhrase, emptyBoardTitle, heroBlurb, periodPhrase } from './copy';

describe('period wording', () => {
  it('reads each tab label inside a sentence', () => {
    expect(periodPhrase('This week')).toBe('this week');
    expect(periodPhrase('Week 3')).toBe('in week 3');
    expect(periodPhrase('Season 1')).toBe('in Season 1');
    expect(periodPhrase('24h')).toBe('in the last 24 hours');
  });

  it('names the board', () => {
    expect(boardPhrase('This week')).toBe("this week's board");
    expect(boardPhrase('Week 3')).toBe('the Week 3 board');
    expect(boardPhrase('Season 1')).toBe('the Season 1 board');
    expect(boardPhrase('24h')).toBe('the 24h board');
  });
});

describe('heroBlurb', () => {
  // Sunday 6 December 2026, UTC.
  const running = { epoch: 4, ends_at_ms: Date.UTC(2026, 11, 6) };

  it('says when the week closes on the points board', () => {
    expect(heroBlurb('points', running)).toBe(
      'Every wallet earning ALIEN points, ranked by points. Week 4 closes on Sunday 6 Dec.'
    );
    expect(heroBlurb('points', null)).toBe('Every wallet earning ALIEN points, ranked by points.');
  });

  it('says what a trading board ranks by', () => {
    expect(heroBlurb('volume', running)).toBe(
      'Every wallet that traded on Fermi, ranked by volume.'
    );
    expect(heroBlurb('trades', null)).toBe(
      'Every wallet that traded on Fermi, ranked by number of trades.'
    );
    expect(heroBlurb('pnl', null)).toBe(
      'Every wallet that traded on Fermi, ranked by realised PnL.'
    );
  });
});

describe('emptyBoardTitle', () => {
  it('reads naturally for every period', () => {
    expect(emptyBoardTitle('points', { label: 'Season 1' })).toBe('No one is on this board yet.');
    expect(emptyBoardTitle('points', { label: 'This week', epoch: 4 })).toBe(
      'No one has points this week yet.'
    );
    expect(emptyBoardTitle('points', { label: 'Week 3', epoch: 3 })).toBe(
      'No one has points in week 3 yet.'
    );
    for (const label of ['Season 1', 'This week', 'Week 3', '24h']) {
      expect(emptyBoardTitle('volume', { label })).toBe('No trades on this board yet.');
    }
  });
});
