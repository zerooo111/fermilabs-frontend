/**
 * "Share my rank": a card with the wallet's alien, its rank and the value
 * the board ranks by (points, volume, trades), and three ways to share it:
 * post on X, copy the image, download the image.
 * The preview is drawn in the page; the image is the same card painted on a
 * canvas (`lib/shareCard`). Neither shows the wallet address, and the post
 * doesn't either.
 */
import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import { XLogo } from '@phosphor-icons/react';
import { W as ALIEN_W } from '@/features/points/model/alienSprite';
import { CAN_COPY_IMAGE, copyImage, download } from '@/shared/lib/share-cards';
import { cn } from '@/shared/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import {
  BEAM_CORE,
  BEAM_CORE_ALPHA,
  BEAM_GLOW,
  BEAM_GLOW_ALPHA,
  CARD_W,
  LAYOUT,
  alienOrigin,
  beamClipPath,
  cardText,
  drawShareCard,
  rankFontSize,
  shareIntentUrl,
  sharePageUrl,
  shareText,
  type ShareCardArgs,
} from '../lib/shareCard';
import { METRICS, type Metric } from '../model/metric';
import { TintedAlien } from './Podium';

const ACTION =
  'flex h-11 items-center justify-center gap-2 px-5 text-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-1';
const PRIMARY = 'bg-amber-200 font-semibold text-dark-forest hover:bg-amber-100';
const SECONDARY = 'border border-rock/28 text-rock hover:border-rock/50 hover:bg-rock/5';

const FILE_NAME = 'fermi-leaderboard-rank.png';

/** A card measurement as a share of the preview's width, so it scales with the dialog. */
const u = (px: number) => `${(px / CARD_W) * 100}cqw`;

/** The card, laid out from the same measurements the canvas uses. */
function CardPreview(args: ShareCardArgs) {
  const text = cardText(args);
  const { beam } = LAYOUT;
  const alien = alienOrigin(beam, LAYOUT.alienCell, LAYOUT.alienBottom);
  const beamBox = { left: u(beam.x), width: u(beam.w) };
  return (
    <div className="@container w-full">
      <div
        className="relative flex aspect-[1200/630] flex-col justify-between overflow-hidden border border-rock/28 bg-surface text-rock"
        style={{ padding: u(LAYOUT.pad) }}
      >
        <div
          aria-hidden
          className="absolute inset-y-0 bg-amber-200"
          style={{ ...beamBox, opacity: BEAM_GLOW_ALPHA, clipPath: beamClipPath(BEAM_GLOW) }}
        />
        <div
          aria-hidden
          className="lb-d50 absolute inset-y-0 text-amber-200"
          style={{ ...beamBox, opacity: BEAM_CORE_ALPHA, clipPath: beamClipPath(BEAM_CORE) }}
        />
        <TintedAlien
          wallet={args.wallet}
          className="absolute text-amber-200"
          style={{ left: u(alien.x), top: u(alien.y), width: u(ALIEN_W * LAYOUT.alienCell) }}
        />
        <span
          className="relative leading-[1.4] font-semibold"
          style={{
            fontSize: u(LAYOUT.wordmark.size),
            letterSpacing: `${LAYOUT.wordmark.spacing}em`,
          }}
        >
          FERMI
        </span>
        <div className="relative">
          <p
            className="font-mono leading-none text-amber-200 tabular-nums"
            style={{ fontSize: u(rankFontSize(text.rank)) }}
          >
            {text.rank}
          </p>
          <p
            className="font-serif leading-[1.4]"
            style={{ fontSize: u(LAYOUT.standing.size), marginTop: u(25) }}
          >
            {text.standing}
          </p>
          <p
            className="font-mono leading-[1.4] text-rock/70 tabular-nums"
            style={{ fontSize: u(LAYOUT.detail.size), marginTop: u(12) }}
          >
            {text.detail}
          </p>
        </div>
      </div>
    </div>
  );
}

function ShareRank(args: ShareCardArgs) {
  const { wallet, rank, points, total, periodLabel, metric } = args;
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState('');

  // Drawn up front so Copy and Download act at once: browsers only let a
  // click write to the clipboard while it is still being handled.
  useEffect(() => {
    let url: string | null = null;
    let gone = false;
    setImage(null);
    setStatus('');
    drawShareCard({ wallet, rank, points, total, periodLabel, metric })
      .then(blob => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url });
      })
      .catch(error => {
        if (gone) return;
        console.error('Failed to draw the rank card:', error);
        setStatus("Couldn't make the image. You can still post on X.");
      });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wallet, rank, points, total, periodLabel, metric]);

  const intent = shareIntentUrl(
    shareText(rank, points, metric, periodLabel),
    sharePageUrl(window.location.origin, metric)
  );

  const copy = async () => {
    if (!image) return;
    setStatus(
      (await copyImage(image.blob))
        ? 'Image copied.'
        : "Couldn't copy the image. Download it instead."
    );
  };

  const save = () => {
    if (!image) return;
    download(image.url, FILE_NAME);
    setStatus('Image downloaded.');
  };

  return (
    <>
      <CardPreview {...args} />
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <a href={intent} target="_blank" rel="noopener noreferrer" className={cn(ACTION, PRIMARY)}>
          <XLogo weight="bold" className="size-4" aria-hidden />
          Post on X
        </a>
        {CAN_COPY_IMAGE && (
          <button
            type="button"
            disabled={!image}
            onClick={() => void copy()}
            className={cn(ACTION, SECONDARY)}
          >
            <Copy className="size-4" aria-hidden />
            Copy image
          </button>
        )}
        <button type="button" disabled={!image} onClick={save} className={cn(ACTION, SECONDARY)}>
          <Download className="size-4" aria-hidden />
          Download image
        </button>
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-rock/70">
        {status}
      </p>
    </>
  );
}

export function ShareRankDialog({
  open,
  onOpenChange,
  wallet,
  rank,
  points,
  total,
  periodLabel,
  metric = METRICS.points,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallet: string;
  rank: number;
  /** The value the board ranks by. */
  points: number;
  /** Wallets on the board, for "Top 12%". */
  total: number;
  /** "Season 1", "Week 3". */
  periodLabel: string;
  /** What the board ranks by. */
  metric?: Metric;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl gap-5 overflow-y-auto p-5 md:p-6">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-light">Share your rank</DialogTitle>
          <DialogDescription className="text-sm">
            Post it on X, or take the image with you. Your wallet address isn't shown.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so the image is drawn when it's needed. */}
        <ShareRank
          wallet={wallet}
          rank={rank}
          points={points}
          total={total}
          periodLabel={periodLabel}
          metric={metric}
        />
      </DialogContent>
    </Dialog>
  );
}
