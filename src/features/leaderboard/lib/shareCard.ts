/**
 * The picture behind "Share my rank": a 1200 x 630 card with the wallet's
 * alien standing in an amber beam, its rank, where that puts it and the
 * value the board ranks by. The words and measurements come from the small plain functions
 * below, which the dialog's preview uses too, so the preview and the image
 * agree. `drawShareCard` paints them on a canvas and returns a PNG.
 */
import { H as ALIEN_H, W as ALIEN_W, alienSprite } from '@/features/points/model/alienSprite';
import { points } from '@/features/points/model/format';
import { standing } from '../model/board';
import { METRICS, type Metric } from '../model/metric';
import { periodPhrase } from './copy';

export const CARD_W = 1200;
export const CARD_H = 630;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShareCardArgs {
  wallet: string;
  rank: number;
  /** The value the board ranks by: points, or volume, trades, PnL. */
  points: number;
  total: number;
  /** "Season 1", "Week 3". */
  periodLabel: string;
  /** What the board ranks by; points when left out. */
  metric?: Metric;
}

/** Where things sit on the card, in card pixels. Text is placed by baseline. */
export const LAYOUT = {
  pad: 68,
  beam: { x: 646, y: 0, w: 462, h: CARD_H } as Rect,
  /** One alien pixel, and the gap under its feet. */
  alienCell: 18,
  alienBottom: 105,
  /** One square of the beam's checker. */
  checkerCell: 6,
  wordmark: { size: 37, baseline: 106, spacing: 0.32 },
  rank: { baseline: 352 },
  standing: { size: 68, baseline: 467 },
  detail: { size: 37, baseline: 547 },
};

/**
 * A beam is a trapezoid: narrow at the top, wide at the bottom. Each pair is
 * the left and right edge as a share of the beam box's width.
 */
export interface BeamShape {
  top: [number, number];
  bottom: [number, number];
}

/** The faint outer beam and the checkered core inside it. */
export const BEAM_GLOW: BeamShape = { top: [0.38, 0.62], bottom: [0, 1] };
export const BEAM_CORE: BeamShape = { top: [0.44, 0.56], bottom: [0.22, 0.78] };
export const BEAM_GLOW_ALPHA = 0.12;
export const BEAM_CORE_ALPHA = 0.35;

/** The beam's corners inside `box`: top left, top right, bottom right, bottom left. */
export function beamPolygon(box: Rect, shape: BeamShape): Point[] {
  const at = (share: number, y: number): Point => ({ x: box.x + box.w * share, y });
  return [
    at(shape.top[0], box.y),
    at(shape.top[1], box.y),
    at(shape.bottom[1], box.y + box.h),
    at(shape.bottom[0], box.y + box.h),
  ];
}

/** The same shape as a CSS `clip-path`, for the preview. */
export function beamClipPath(shape: BeamShape): string {
  const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;
  return `polygon(${pct(shape.top[0])} 0, ${pct(shape.top[1])} 0, ${pct(shape.bottom[1])} 100%, ${pct(shape.bottom[0])} 100%)`;
}

/**
 * The squares of a half-filled checker covering `box`, every other one, in
 * `cell`-sized steps from the box's top left. Squares on the right and bottom
 * edges are cut to fit.
 */
export function checkerCells(box: Rect, cell: number): Rect[] {
  const out: Rect[] = [];
  if (cell <= 0) return out;
  for (let row = 0; row * cell < box.h; row++) {
    for (let col = 0; col * cell < box.w; col++) {
      if ((row + col) % 2 === 0) continue;
      out.push({
        x: box.x + col * cell,
        y: box.y + row * cell,
        w: Math.min(cell, box.w - col * cell),
        h: Math.min(cell, box.h - row * cell),
      });
    }
  }
  return out;
}

/** Top left of an alien that stands centred in `beam`, `bottom` above the card's edge. */
export function alienOrigin(beam: Rect, cell: number, bottom: number): Point {
  return {
    x: beam.x + (beam.w - ALIEN_W * cell) / 2,
    y: CARD_H - bottom - ALIEN_H * cell,
  };
}

/** One square per lit pixel of an alien sprite drawn from `origin`. */
export function alienRects(cells: boolean[][], origin: Point, cell: number): Rect[] {
  return cells.flatMap((row, y) =>
    row.flatMap((on, x) =>
      on ? [{ x: origin.x + x * cell, y: origin.y + y * cell, w: cell, h: cell }] : []
    )
  );
}

/** The rank's type size: long ranks step down so they stay clear of the beam. */
export function rankFontSize(rankText: string): number {
  if (rankText.length <= 4) return 173;
  if (rankText.length <= 6) return 132;
  if (rankText.length <= 8) return 102;
  return 84;
}

/** The card's three lines: "#42", "Top 100", "4,310 pts · Season 1" (or "$12,400 volume · This week"). */
export function cardText(args: Omit<ShareCardArgs, 'wallet'>): {
  rank: string;
  standing: string;
  detail: string;
} {
  return {
    rank: `#${args.rank.toLocaleString('en-US')}`,
    standing: standing(args.rank, args.total),
    detail: `${(args.metric ?? METRICS.points).amount(args.points)} · ${args.periodLabel}`,
  };
}

/**
 * The post's words. The wallet address is never part of them. A trading
 * board says what it ranks by and, given the period tab's label, when:
 * "I'm #42 by volume on the @FermiTrade leaderboard with $12,400 traded this week."
 */
export function shareText(
  rank: number,
  value: number,
  metric: Metric = METRICS.points,
  periodLabel?: string
): string {
  const place = `I'm #${rank.toLocaleString('en-US')}`;
  if (metric.id === 'points') {
    return `${place} on the @FermiTrade points leaderboard with ${points(value)} points.`;
  }
  const what =
    metric.id === 'volume'
      ? `${metric.format(value)} traded`
      : metric.id === 'pnl'
        ? `${metric.format(value)} realised PnL`
        : metric.amount(value);
  const by = metric.id === 'pnl' ? 'PnL' : metric.id;
  const when = periodLabel ? ` ${periodPhrase(periodLabel)}` : '';
  return `${place} by ${by} on the @FermiTrade leaderboard with ${what}${when}.`;
}

/** The link a post carries: the leaderboard, on the board that was shared. */
export function sharePageUrl(origin: string, metric: Metric = METRICS.points): string {
  return `${origin}/leaderboard${metric.id === 'points' ? '' : `?metric=${metric.id}`}`;
}

/** X's "write a post" link, with the text and a link filled in. */
export function shareIntentUrl(text: string, url: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

const COLORS = {
  surface: '#0c2a1c',
  rock: '#f8f7e7',
  rockDim: 'rgba(248, 247, 231, 0.7)',
  border: 'rgba(248, 247, 231, 0.28)',
  amber: '#fde68a',
};

function trace(ctx: CanvasRenderingContext2D, corners: Point[]) {
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

/** Text with wide letter spacing, drawn a letter at a time so every browser spaces it. */
function fillSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  gap: number
) {
  let at = x;
  for (const letter of text) {
    ctx.fillText(letter, at, y);
    at += ctx.measureText(letter).width + gap;
  }
}

export async function drawShareCard(args: ShareCardArgs): Promise<Blob> {
  const text = cardText(args);
  const fonts = {
    wordmark: `600 ${LAYOUT.wordmark.size}px Archivo`,
    rank: `400 ${rankFontSize(text.rank)}px "Paper Mono"`,
    standing: `400 ${LAYOUT.standing.size}px Newsreader`,
    detail: `400 ${LAYOUT.detail.size}px "Paper Mono"`,
  };
  // Ask for each face by name: one the page hasn't used yet isn't loaded,
  // and the canvas would quietly draw a fallback instead.
  await Promise.all(
    Object.values(fonts).map(font => document.fonts.load(font).catch(() => undefined))
  );
  await document.fonts.ready;

  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  ctx.fillStyle = COLORS.surface;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  ctx.fillStyle = COLORS.amber;
  ctx.globalAlpha = BEAM_GLOW_ALPHA;
  trace(ctx, beamPolygon(LAYOUT.beam, BEAM_GLOW));
  ctx.fill();

  ctx.save();
  trace(ctx, beamPolygon(LAYOUT.beam, BEAM_CORE));
  ctx.clip();
  ctx.globalAlpha = BEAM_CORE_ALPHA;
  for (const c of checkerCells(LAYOUT.beam, LAYOUT.checkerCell)) ctx.fillRect(c.x, c.y, c.w, c.h);
  ctx.restore();

  ctx.globalAlpha = 1;
  const origin = alienOrigin(LAYOUT.beam, LAYOUT.alienCell, LAYOUT.alienBottom);
  for (const r of alienRects(alienSprite(args.wallet).cells, origin, LAYOUT.alienCell)) {
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }

  // The text column ends where the beam starts.
  const textWidth = LAYOUT.beam.x - LAYOUT.pad * 1.5;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  ctx.fillStyle = COLORS.rock;
  ctx.font = fonts.wordmark;
  fillSpaced(
    ctx,
    'FERMI',
    LAYOUT.pad,
    LAYOUT.wordmark.baseline,
    LAYOUT.wordmark.size * LAYOUT.wordmark.spacing
  );

  ctx.fillStyle = COLORS.amber;
  ctx.font = fonts.rank;
  ctx.fillText(text.rank, LAYOUT.pad, LAYOUT.rank.baseline, textWidth);

  ctx.fillStyle = COLORS.rock;
  ctx.font = fonts.standing;
  ctx.fillText(text.standing, LAYOUT.pad, LAYOUT.standing.baseline, textWidth);

  ctx.fillStyle = COLORS.rockDim;
  ctx.font = fonts.detail;
  ctx.fillText(text.detail, LAYOUT.pad, LAYOUT.detail.baseline, textWidth);

  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, CARD_W - 2, CARD_H - 2);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Could not make the image'))),
      'image/png'
    );
  });
}
