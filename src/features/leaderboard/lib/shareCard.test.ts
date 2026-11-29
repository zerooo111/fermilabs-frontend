import { describe, expect, it } from 'vitest';
import { alienSprite } from '@/features/points/model/alienSprite';
import { METRICS } from '../model/metric';
import {
  BEAM_CORE,
  BEAM_GLOW,
  CARD_H,
  CARD_W,
  LAYOUT,
  alienOrigin,
  alienRects,
  beamClipPath,
  beamPolygon,
  cardText,
  checkerCells,
  rankFontSize,
  shareIntentUrl,
  sharePageUrl,
  shareText,
} from './shareCard';

const WALLET = 'Ar5dWqY3mZ8cT1vLk9ZpHq4Rm9TzJt2Wc4PsEwJ3a5Mg';

describe('beamPolygon', () => {
  it('gives the four corners clockwise from the top left', () => {
    const box = { x: 100, y: 10, w: 200, h: 400 };
    expect(beamPolygon(box, { top: [0.4, 0.6], bottom: [0, 1] })).toEqual([
      { x: 180, y: 10 },
      { x: 220, y: 10 },
      { x: 300, y: 410 },
      { x: 100, y: 410 },
    ]);
  });

  it('keeps the core inside the glow, both inside the card', () => {
    const glow = beamPolygon(LAYOUT.beam, BEAM_GLOW);
    const core = beamPolygon(LAYOUT.beam, BEAM_CORE);
    expect(core[0].x).toBeGreaterThan(glow[0].x);
    expect(core[1].x).toBeLessThan(glow[1].x);
    expect(core[2].x).toBeLessThan(glow[2].x);
    expect(core[3].x).toBeGreaterThan(glow[3].x);
    for (const p of glow) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(CARD_W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(CARD_H);
    }
  });
});

describe('beamClipPath', () => {
  it('writes the shape as a CSS polygon', () => {
    expect(beamClipPath(BEAM_GLOW)).toBe('polygon(38% 0, 62% 0, 100% 100%, 0% 100%)');
    expect(beamClipPath(BEAM_CORE)).toBe('polygon(44% 0, 56% 0, 78% 100%, 22% 100%)');
  });
});

describe('checkerCells', () => {
  it('fills every other square', () => {
    expect(checkerCells({ x: 0, y: 0, w: 12, h: 12 }, 6)).toEqual([
      { x: 6, y: 0, w: 6, h: 6 },
      { x: 0, y: 6, w: 6, h: 6 },
    ]);
  });

  it('starts from the box corner and cuts the edge squares to fit', () => {
    const cells = checkerCells({ x: 10, y: 20, w: 15, h: 9 }, 6);
    expect(cells).toEqual([
      { x: 16, y: 20, w: 6, h: 6 },
      { x: 10, y: 26, w: 6, h: 3 },
      { x: 22, y: 26, w: 3, h: 3 },
    ]);
  });

  it('covers half of the beam and never touches a neighbour side on', () => {
    const cells = checkerCells(LAYOUT.beam, LAYOUT.checkerCell);
    const cols = LAYOUT.beam.w / LAYOUT.checkerCell;
    const rows = LAYOUT.beam.h / LAYOUT.checkerCell;
    expect(cells).toHaveLength(Math.floor((cols * rows) / 2));
    const seen = new Set(cells.map(c => `${c.x},${c.y}`));
    for (const c of cells) {
      expect(seen.has(`${c.x + LAYOUT.checkerCell},${c.y}`)).toBe(false);
      expect(seen.has(`${c.x},${c.y + LAYOUT.checkerCell}`)).toBe(false);
    }
  });

  it('gives nothing for an empty box or a zero step', () => {
    expect(checkerCells({ x: 0, y: 0, w: 0, h: 10 }, 6)).toEqual([]);
    expect(checkerCells({ x: 0, y: 0, w: 10, h: 10 }, 0)).toEqual([]);
  });
});

describe('alien', () => {
  const { cells } = alienSprite(WALLET);
  const origin = alienOrigin(LAYOUT.beam, LAYOUT.alienCell, LAYOUT.alienBottom);
  const rects = alienRects(cells, origin, LAYOUT.alienCell);

  it('stands centred in the beam, above the bottom edge', () => {
    const width = cells[0].length * LAYOUT.alienCell;
    const height = cells.length * LAYOUT.alienCell;
    expect(origin.x + width / 2).toBe(LAYOUT.beam.x + LAYOUT.beam.w / 2);
    expect(origin.y + height).toBe(CARD_H - LAYOUT.alienBottom);
  });

  it('draws one square per lit pixel', () => {
    expect(rects).toHaveLength(cells.flat().filter(Boolean).length);
    expect(rects.length).toBeGreaterThan(0);
    for (const r of rects) {
      expect(r.w).toBe(LAYOUT.alienCell);
      expect(r.h).toBe(LAYOUT.alienCell);
      const x = (r.x - origin.x) / LAYOUT.alienCell;
      const y = (r.y - origin.y) / LAYOUT.alienCell;
      expect(cells[y][x]).toBe(true);
    }
  });

  it('places squares from the origin in cell steps', () => {
    const grid = [
      [true, false],
      [false, true],
    ];
    expect(alienRects(grid, { x: 5, y: 7 }, 4)).toEqual([
      { x: 5, y: 7, w: 4, h: 4 },
      { x: 9, y: 11, w: 4, h: 4 },
    ]);
  });
});

describe('rankFontSize', () => {
  it('steps down as the rank gets longer', () => {
    const sizes = ['#42', '#1,204', '#123,456', '#1,234,567'].map(rankFontSize);
    expect(sizes[0]).toBe(173);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeLessThan(sizes[i - 1]);
  });
});

describe('cardText', () => {
  it('writes the three lines', () => {
    expect(cardText({ rank: 42, points: 4310, total: 1204, periodLabel: 'Season 1' })).toEqual({
      rank: '#42',
      standing: 'Top 100',
      detail: '4,310 pts · Season 1',
    });
  });

  it('groups thousands and keeps decimals', () => {
    const text = cardText({ rank: 1204, points: 12.5, total: 5000, periodLabel: 'Week 3' });
    expect(text.rank).toBe('#1,204');
    expect(text.standing).toBe('Top 25%');
    expect(text.detail).toBe('12.5 pts · Week 3');
  });

  it("writes a trading board's value in its own unit", () => {
    const card = { rank: 42, total: 1204, periodLabel: 'This week' };
    expect(cardText({ ...card, points: 12_400, metric: METRICS.volume }).detail).toBe(
      '$12,400 volume · This week'
    );
    expect(cardText({ ...card, points: 318, metric: METRICS.trades }).detail).toBe(
      '318 trades · This week'
    );
    expect(
      cardText({ ...card, points: 1, metric: METRICS.trades, periodLabel: '24h' }).detail
    ).toBe('1 trade · 24h');
    expect(cardText({ ...card, points: -18.5, metric: METRICS.pnl }).detail).toBe(
      '-$18.50 PnL · This week'
    );
    expect(cardText({ ...card, points: 4310, metric: METRICS.points }).detail).toBe(
      '4,310 pts · This week'
    );
  });
});

describe('sharing on X', () => {
  it('says the rank and points', () => {
    expect(shareText(42, 4310)).toBe(
      "I'm #42 on the @FermiTrade points leaderboard with 4,310 points."
    );
  });

  it('builds the post link with the text and the page link encoded', () => {
    const link = shareIntentUrl(shareText(42, 4310), 'https://app.fermi.trade/leaderboard');
    const url = new URL(link);
    expect(url.origin + url.pathname).toBe('https://x.com/intent/post');
    expect(url.searchParams.get('text')).toBe(shareText(42, 4310));
    expect(url.searchParams.get('url')).toBe('https://app.fermi.trade/leaderboard');
    expect(link).not.toContain(WALLET);
  });

  it('says what a trading board ranks by, and when', () => {
    expect(shareText(42, 12_400, METRICS.volume, 'This week')).toBe(
      "I'm #42 by volume on the @FermiTrade leaderboard with $12,400 traded this week."
    );
    expect(shareText(1204, 318, METRICS.trades, 'Week 3')).toBe(
      "I'm #1,204 by trades on the @FermiTrade leaderboard with 318 trades in week 3."
    );
    expect(shareText(7, 1, METRICS.trades, '24h')).toBe(
      "I'm #7 by trades on the @FermiTrade leaderboard with 1 trade in the last 24 hours."
    );
    expect(shareText(3, 340.12, METRICS.pnl, 'Season 1')).toBe(
      "I'm #3 by PnL on the @FermiTrade leaderboard with +$340.12 realised PnL in Season 1."
    );
    expect(shareText(42, 12_400, METRICS.volume)).toBe(
      "I'm #42 by volume on the @FermiTrade leaderboard with $12,400 traded."
    );
  });

  it('keeps the points post as it was, whatever the period', () => {
    expect(shareText(42, 4310, METRICS.points, 'This week')).toBe(shareText(42, 4310));
  });

  it('links to the board that was shared', () => {
    expect(sharePageUrl('https://app.fermi.trade')).toBe('https://app.fermi.trade/leaderboard');
    expect(sharePageUrl('https://app.fermi.trade', METRICS.volume)).toBe(
      'https://app.fermi.trade/leaderboard?metric=volume'
    );
  });
});
