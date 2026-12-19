/**
 * Read color tokens from CSS for code that needs real color strings, such as
 * chart libraries and canvas. Tokens are defined in src/index.css under
 * `@theme static`, which emits every variable on :root.
 */

/** Resolved value of `--color-<name>`, e.g. readColorToken('positive-solid'). */
export function readColorToken(name: string, fallback = '#000000'): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(`--color-${name}`)
    .trim();
  return value || fallback;
}

/** Linear-light sRGB channel to its 0–255 display value. */
function toByte(linear: number): number {
  const x = Math.min(1, Math.max(0, linear));
  const encoded = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
}

/**
 * Rewrites an `oklch()` color as `rgb()` / `rgba()`; anything else comes back
 * unchanged. Most of the palette in index.css is OKLCH, and Lightweight Charts
 * can only do arithmetic on colors it reads back from the browser as rgb: for
 * an oklch value the browser answers in oklch, and the chart throws "Failed to
 * parse color" as soon as it needs one (the crosshair's label background).
 * Colors outside sRGB are clipped per channel, which is all a chart needs.
 */
export function toRgb(color: string): string {
  const match = color
    .trim()
    .match(
      /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?)\s*)?\)$/i
    );
  if (!match) return color;
  const lightness = Number(match[1]) / (match[2] ? 100 : 1);
  // A chroma of 100% is 0.4.
  const chroma = match[4] ? (Number(match[3]) / 100) * 0.4 : Number(match[3]);
  const hue = (Number(match[5]) * Math.PI) / 180;
  const alpha = match[6] === undefined ? 1 : Number(match[6]) / (match[7] ? 100 : 1);
  if (![lightness, chroma, hue, alpha].every(Number.isFinite)) return color;

  // OKLCH → OKLab → linear sRGB (Björn Ottosson's matrices).
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const red = toByte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const green = toByte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const blue = toByte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return alpha >= 1
    ? `rgb(${red}, ${green}, ${blue})`
    : `rgba(${red}, ${green}, ${blue}, ${Math.max(0, alpha)})`;
}

/**
 * Apply an alpha to a token value. Works for #rgb, #rrggbb and rgb() strings,
 * and falls back to color-mix for anything else (oklch, named colors).
 */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map(c => c + c).join('') : hex[1];
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgb = color.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  return `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;
}

/**
 * The token set charts need, resolved once and always as hex or rgb (see
 * `toRgb`). Call inside an effect or memo after mount.
 */
export function readChartColors() {
  const read = (name: string, fallback: string) => toRgb(readColorToken(name, fallback));
  return {
    text: read('fg-tertiary', '#91a094'),
    textStrong: read('fg-secondary', '#b5beb0'),
    // Grid sits one step above the canvas so it reads as texture, not as lines.
    grid: read('surface-raised', '#112a22'),
    border: read('line', '#334940'),
    crosshair: read('line-strong', '#586d63'),
    labelBackground: read('surface-overlay', '#1b332b'),
    background: read('surface-base', '#08211a'),
    neutral: read('fg-primary', '#f8f7e7'),
    up: read('positive-solid', '#10b981'),
    down: read('negative-solid', '#ef4444'),
  };
}

export type ChartColors = ReturnType<typeof readChartColors>;
