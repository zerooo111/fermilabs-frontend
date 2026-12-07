/**
 * Orderbook row component
 * Displays a single row in the orderbook
 */
import { useState, type PointerEventHandler } from 'react';
import type BN from 'bn.js';
import { cn } from '@/lib/utils';
import { formatPrice, formatQuantity, formatNotional } from '../lib/processOrderbook';
import './row-flash.css';

type OrderbookRowProps = {
  price: number;
  size: number;
  /** The row's own size, cumulative mode included; the flash keys off this. */
  levelSize: number;
  /** Notional (price_raw * qty_raw) for this row — per level or cumulative. */
  total: BN;
  depth: number;
  side: 'Buy' | 'Sell';
  baseDecimals: number;
  quoteDecimals: number;
  /** Part of the hovered range: between the best price and the hovered row. */
  highlighted?: boolean;
  /** The hovered row itself, i.e. the far edge of the highlighted range. */
  isHoveredEdge?: boolean;
  onPointerEnter?: PointerEventHandler<HTMLDivElement>;
  onPointerMove?: PointerEventHandler<HTMLDivElement>;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
};

export function OrderbookRow({
  price,
  size,
  levelSize,
  total,
  depth,
  side,
  quoteDecimals,
  baseDecimals,
  highlighted = false,
  isHoveredEdge = false,
  onPointerEnter,
  onPointerMove,
  onPointerDown,
}: OrderbookRowProps) {
  // Bump a key whenever the size at this price changes so the flash layer
  // remounts and its animation replays. Skipped on mount, so a fresh book or
  // a newly appearing level does not flash. Keyed off the level's own size:
  // in cumulative mode a change near the spread shifts every running total
  // below it, which would flash the whole side. The layer is dropped once it
  // finishes: dockview detaches hidden panes and re-attaching restarts CSS
  // animations, which would replay the last flash on every tab switch.
  const [prevSize, setPrevSize] = useState(levelSize);
  const [flashKey, setFlashKey] = useState(0);
  const [flashing, setFlashing] = useState(false);
  if (levelSize !== prevSize) {
    setPrevSize(levelSize);
    setFlashKey(k => k + 1);
    setFlashing(true);
  }

  return (
    <div
      className={cn(
        // select-none: dragging down the levels would otherwise paint a text
        // selection across the rows it passes.
        'relative w-full h-[22px] select-none',
        // Dashed rule on the far edge of the hovered range. Asks are rendered
        // bottom-up, so for them that edge is the top of the row.
        isHoveredEdge && 'border-dashed border-rock/40',
        isHoveredEdge && (side === 'Buy' ? 'border-b' : 'border-t')
      )}
      onPointerEnter={onPointerEnter}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
    >
      {/* Depth indicator, anchored left on both sides. The ask bar uses a
          darker red at higher opacity; at 0.14 the danger token reads brown
          over the green-tinted background. */}
      <div
        className={cn(
          'absolute inset-y-0 left-0',
          side === 'Buy' ? 'bg-success opacity-[0.14]' : 'bg-[oklch(48%_0.19_25)] opacity-30'
        )}
        style={{ width: `${depth}%` }}
      />

      {/* Hover range tint, over the depth bar and under the content layer. */}
      {highlighted && (
        <div aria-hidden className="absolute inset-0 bg-rock/10 pointer-events-none" />
      )}

      {/* Size-change flash (see row-flash.css) */}
      {flashing && (
        <div
          key={flashKey}
          aria-hidden
          onAnimationEnd={() => setFlashing(false)}
          className={cn(
            'row-flash absolute inset-0 pointer-events-none',
            side === 'Buy' ? 'bg-success/20' : 'bg-danger-deep/20'
          )}
        />
      )}

      {/* Content */}
      <div className="relative z-10 px-3 h-full flex items-center">
        <div
          className={cn(
            'grid grid-cols-3 gap-4 items-center',
            'font-mono text-xs leading-none tracking-tight w-full',
            side === 'Buy' ? 'text-success' : 'text-danger-deep'
          )}
        >
          {/* Price */}
          <div className="text-left">
            <span className={cn('tabular-nums', isHoveredEdge && 'font-bold')}>
              {formatPrice(price, quoteDecimals)}
            </span>
          </div>

          {/* Size */}
          <div className="text-right">
            <span className="tabular-nums">{formatQuantity(size, baseDecimals)}</span>
          </div>

          {/* Total */}
          <div className="text-right">
            <span className="tabular-nums">
              {formatNotional(total, quoteDecimals, baseDecimals)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
