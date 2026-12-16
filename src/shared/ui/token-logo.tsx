/**
 * token-logo.tsx
 * Inline SVG logos for the bases we list, with a lettered fallback.
 */
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { logoKey, type LogoKey } from './token-logo-key';

function Sol({ size }: { size: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={id} x1="8" y1="23" x2="24" y2="9" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="16" fill="#000" />
      <g fill={`url(#${id})`}>
        <path d="M11.3 9H24l-3.3 3.4H8z" />
        <path d="M8 14.3h12.7l3.3 3.4H11.3z" />
        <path d="M11.3 19.6H24L20.7 23H8z" />
      </g>
    </svg>
  );
}

function Btc({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#F7931A" />
      <path
        fill="#FFF"
        d="M23.189 14.02c.314-2.096-1.283-3.223-3.465-3.975l.708-2.84-1.728-.43-.69 2.765c-.454-.114-.92-.22-1.385-.326l.695-2.783L15.596 6l-.708 2.839c-.376-.086-.746-.17-1.104-.26l.002-.009-2.384-.595-.46 1.846s1.283.294 1.256.312c.7.175.826.638.805 1.006l-.806 3.235c.048.012.11.03.18.057l-.183-.045-1.13 4.532c-.086.212-.303.531-.793.41.018.025-1.256-.313-1.256-.313l-.858 1.978 2.25.561c.418.105.828.215 1.231.318l-.715 2.872 1.727.43.708-2.84c.472.127.93.245 1.378.357l-.706 2.828 1.728.43.715-2.866c2.948.558 5.164.333 6.097-2.333.752-2.146-.037-3.385-1.588-4.192 1.13-.26 1.98-1.003 2.207-2.538zm-3.95 5.538c-.533 2.147-4.148.986-5.32.695l.95-3.805c1.172.293 4.929.872 4.37 3.11zm.535-5.569c-.487 1.953-3.495.96-4.47.717l.86-3.45c.975.243 4.118.696 3.61 2.733z"
      />
    </svg>
  );
}

function Eth({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#627EEA" />
      <g fill="#FFF">
        <path fillOpacity=".602" d="M16.498 4v8.87l7.497 3.35z" />
        <path d="M16.498 4L9 16.22l7.498-3.35z" />
        <path fillOpacity=".602" d="M16.498 21.968v6.027L24 17.616z" />
        <path d="M16.498 27.995v-6.028L9 17.616z" />
        <path fillOpacity=".2" d="M16.498 20.573l7.497-4.353-7.497-3.348z" />
        <path fillOpacity=".602" d="M9 16.22l7.498 4.353v-7.701z" />
      </g>
    </svg>
  );
}

/**
 * A brand-coloured circle with the ticker in the app's mono font, for a listing
 * whose mark we don't have.
 */
function tickerTile(label: string, bg: string, fg: string) {
  // Mono glyphs run ~0.6em wide; keep any label inside the circle.
  const fontSize = Math.min(13, 25 / (0.6 * label.length));
  return function TickerTile({ size }: { size: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="16" fill={bg} />
        <text
          x="16"
          y="16"
          fill={fg}
          fontFamily="'Paper Mono', ui-monospace, monospace"
          fontSize={fontSize}
          fontWeight="600"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {label}
        </text>
      </svg>
    );
  };
}

/**
 * A company's mark (a path drawn on a 24-unit square, as Simple Icons ships
 * them) centred on a circle in its brand colour; wide, short marks (NVIDIA's eye,
 * SpaceX's X) take a larger scale. Dark circles get a faint ring
 * so they don't vanish on the dark background.
 */
function brandMark(path: string, bg: string, fg: string, ring = false, scale = 0.7) {
  // Centre the 24-unit glyph at `scale` on the 32-unit circle.
  const offset = (32 - 24 * scale) / 2;
  return function BrandMark({ size }: { size: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <circle cx="16" cy="16" r="16" fill={bg} />
        {ring && <circle cx="16" cy="16" r="15.5" fill="none" stroke="#fff" strokeOpacity="0.18" />}
        <path d={path} fill={fg} transform={`translate(${offset} ${offset}) scale(${scale})`} />
      </svg>
    );
  };
}

// Company marks from Simple Icons (simpleicons.org, v16.41.0); the trademarks
// are their owners'. SK hynix isn't there, so it keeps a ticker tile. Each
// alias in token-logo-key.ts points at one of these entries.
const NVIDIA_PATH =
  'M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z';
const ANTHROPIC_PATH =
  'M17.3041 3.541h-3.6718l6.696 16.918H24Zm-10.6082 0L0 20.459h3.7442l1.3693-3.5527h7.0052l1.3693 3.5528h3.7442L10.5363 3.5409Zm-.3712 10.2232 2.2914-5.9456 2.2914 5.9456Z';
const GOOGLE_PATH =
  'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z';
const APPLE_PATH =
  'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';
const SPACEX_PATH =
  'M24 7.417C8.882 8.287 1.89 14.75.321 16.28L0 16.583h2.797C10.356 9.005 21.222 7.663 24 7.417zm-17.046 6.35c-.472.321-.945.68-1.398 1.02l2.457 1.796h2.778zM2.948 10.8H.189l3.25 2.381c.473-.321 1.02-.661 1.512-.945Z';

const LOGOS: Record<LogoKey, (p: { size: number }) => React.JSX.Element> = {
  SOL: Sol,
  BTC: Btc,
  ETH: Eth,
  NVDA: brandMark(NVIDIA_PATH, '#000', '#76B900', true, 0.85),
  GOOGL: brandMark(GOOGLE_PATH, '#FFF', '#4285F4'),
  AAPL: brandMark(APPLE_PATH, '#000', '#FFF', true),
  SPCX: brandMark(SPACEX_PATH, '#000', '#FFF', true, 0.95),
  ANT: brandMark(ANTHROPIC_PATH, '#D97757', '#191919'),
  SKHYNIX: tickerTile('SK', '#E31D1A', '#FFF'),
};

export function TokenLogo({
  symbol,
  size = 16,
  className,
}: {
  symbol: string;
  size?: number;
  className?: string;
}) {
  const Logo: ((p: { size: number }) => React.JSX.Element) | undefined =
    LOGOS[logoKey(symbol) as LogoKey];
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {Logo ? (
        <Logo size={size} />
      ) : (
        <span
          className="flex size-full items-center justify-center rounded-full bg-rock/15 font-mono font-medium text-rock/80"
          style={{ fontSize: size * 0.5 }}
          aria-hidden
        >
          {symbol.charAt(0)}
        </span>
      )}
    </span>
  );
}
