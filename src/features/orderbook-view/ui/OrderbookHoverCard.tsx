/**
 * Summary card for the hovered orderbook range: how far the hovered price sits
 * from the mid, and what resting size sweeping down to it adds up to.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type BN from 'bn.js';

import { formatNotional, formatPrice, formatQuantity, numberToBN } from '../lib/processOrderbook';

/** Gap to the orderbook's left edge, and the padding kept off the viewport edges. */
const CARD_GAP_PX = 8;

type OrderbookHoverCardProps = {
  /** The hovered row's own price (scaled integer) — what "distance from mid" measures. */
  price: number;
  /** Size resting from the best price through the hovered row (scaled integer). */
  cumQuantity: number;
  /** Notional (price_raw * qty_raw) matching `cumQuantity`. */
  cumTotal: BN;
  /** Mid of the raw best bid and ask; null when either side is empty. */
  midPrice: number | null;
  /** Vertical centre of the hovered row, in viewport coordinates. */
  anchorY: number;
  /** Left edge of the orderbook, in viewport coordinates. */
  anchorLeft: number;
  baseTokenName: string;
  quoteTokenName: string;
  baseDecimals: number;
  quoteDecimals: number;
};

export function OrderbookHoverCard({
  price,
  cumQuantity,
  cumTotal,
  midPrice,
  anchorY,
  anchorLeft,
  baseTokenName,
  quoteTokenName,
  baseDecimals,
  quoteDecimals,
}: OrderbookHoverCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(0);

  // Needed to keep the card on screen next to the first and last rows. The
  // content is always four lines, so measuring once on mount is enough.
  useLayoutEffect(() => {
    const node = cardRef.current;
    if (node) setHeight(node.offsetHeight);
  }, []);

  const half = height / 2;
  const top = Math.max(
    CARD_GAP_PX + half,
    Math.min(anchorY, window.innerHeight - CARD_GAP_PX - half)
  );

  const distanceFromMid =
    midPrice !== null && midPrice > 0 ? (Math.abs(price - midPrice) / midPrice) * 100 : null;

  // Divided in BN: a cumulative notional runs well past 2^53, where a plain
  // number divide would already have dropped digits.
  const averagePrice = cumQuantity > 0 ? cumTotal.div(numberToBN(cumQuantity)) : null;

  // Portalled to the body: both places the orderbook is mounted clip their
  // overflow, so a card hanging off the panel's left edge would be cut off.
  return createPortal(
    <div
      ref={cardRef}
      className="glass z-50 flex flex-col gap-1 px-3 py-2 text-xs text-rock/50 pointer-events-none"
      style={{
        // Inline so it wins over `.glass`, whose unlayered `position: relative`
        // beats Tailwind's `fixed` utility.
        position: 'fixed',
        top,
        right: window.innerWidth - anchorLeft + CARD_GAP_PX,
        transform: 'translateY(-50%)',
      }}
    >
      <CardRow
        label="Distance from Mid"
        value={distanceFromMid === null ? '—' : `${distanceFromMid.toFixed(4)}%`}
      />
      <CardRow
        label="Average Price"
        value={averagePrice === null ? '—' : formatPrice(averagePrice.toString(), quoteDecimals)}
      />
      <CardRow
        label={`Total (${baseTokenName})`}
        value={formatQuantity(cumQuantity, baseDecimals)}
      />
      <CardRow
        label={`Total (${quoteTokenName})`}
        value={formatNotional(cumTotal, quoteDecimals, baseDecimals)}
      />
    </div>,
    document.body
  );
}

function CardRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-6 whitespace-nowrap">
      <span>{label}</span>
      <span className="font-mono tabular-nums text-rock">{value}</span>
    </div>
  );
}
