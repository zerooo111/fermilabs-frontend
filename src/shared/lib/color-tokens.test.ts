import { describe, expect, it } from 'vitest';
import { toRgb, withAlpha } from './color-tokens';

function channels(color: string): number[] {
  return (color.match(/[\d.]+/g) ?? []).map(Number);
}

describe('toRgb', () => {
  it('turns the palette into the rgb a browser paints for it', () => {
    // Tokens from index.css with what Chrome draws for each (read back from a
    // canvas). The second surface is how the build minifies the first.
    const painted: [string, number[]][] = [
      ['oklch(24% 0.046 160)', [7, 38, 24]],
      ['oklch(24% .046 160)', [7, 38, 24]],
      ['oklch(19% 0.04 160)', [1, 25, 13]],
      ['oklch(17% 0.038 160)', [0, 20, 9]],
      ['oklch(75% 0.16 158)', [53, 204, 134]],
      ['oklch(70% 0.19 25)', [255, 100, 95]],
      ['oklch(62% 0.2 25)', [230, 67, 67]],
    ];
    for (const [token, expected] of painted) {
      const rgb = toRgb(token);
      expect(rgb).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
      channels(rgb).forEach((channel, i) => {
        expect(Math.abs(channel - expected[i]), `${token} channel ${i}`).toBeLessThanOrEqual(1);
      });
    }
  });

  it('gets the ends of the scale right', () => {
    expect(toRgb('oklch(0 0 0)')).toBe('rgb(0, 0, 0)');
    expect(toRgb('oklch(100% 0 0)')).toBe('rgb(255, 255, 255)');
    expect(toRgb('oklch(1 0 0)')).toBe('rgb(255, 255, 255)');
    // sRGB red.
    expect(channels(toRgb('oklch(62.8% 0.2577 29.23)'))).toEqual([255, 0, 0]);
  });

  it('keeps an alpha, as a number or a percentage', () => {
    expect(toRgb('oklch(100% 0 0 / 0.5)')).toBe('rgba(255, 255, 255, 0.5)');
    expect(toRgb('oklch(100% 0 0 / 25%)')).toBe('rgba(255, 255, 255, 0.25)');
  });

  it('clips colors outside sRGB instead of producing bad channels', () => {
    for (const channel of channels(toRgb('oklch(70% 0.4 150)'))) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  });

  it('leaves everything else alone', () => {
    for (const color of [
      '#219e61',
      'rgba(248, 247, 231, 0.28)',
      'transparent',
      'red',
      'oklch(nope)',
    ]) {
      expect(toRgb(color)).toBe(color);
    }
  });
});

describe('withAlpha', () => {
  it('gives the chart an rgba it can read once a token is resolved', () => {
    expect(withAlpha(toRgb('oklch(100% 0 0)'), 0.25)).toBe('rgba(255, 255, 255, 0.25)');
    expect(withAlpha('#219e61', 0.5)).toBe('rgba(33, 158, 97, 0.5)');
  });
});
