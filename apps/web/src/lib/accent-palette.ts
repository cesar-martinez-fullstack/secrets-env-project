import { isCustomAccent, type Accent } from '@secretvault/shared';

/** Contraste mínimo WCAG AA para texto normal. */
const MIN_CONTRAST = 4.5;
const DARKEN_STEP = 0.96;

/** [tono, con qué se mezcla, porcentaje que se conserva del color base]. */
const SHADES = [
  [50, 'white', 8],
  [100, 'white', 15],
  [200, 'white', 28],
  [300, 'white', 45],
  [400, 'white', 70],
  [500, 'white', 85],
  [600, null, 100],
  [700, 'black', 85],
  [800, 'black', 70],
  [900, 'black', 56],
  [950, 'black', 38],
] as const;

const channels = (hex: string): number[] =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((value) => {
    const part = value / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

/** Oscurece lo justo para que el texto blanco de los botones se lea. */
export function readableBase(hex: string): string {
  let color = hex;
  while (contrastWithWhite(color) < MIN_CONTRAST) {
    const darker = channels(color).map((value) => Math.floor(value * DARKEN_STEP));
    color = `#${darker.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
  }
  return color;
}

/** Variables CSS de un color propio; los acentos predefinidos viven en `accents.css`. */
export function accentStyle(accent: Accent): Record<string, string> {
  if (!isCustomAccent(accent)) return {};
  const base = readableBase(accent);
  return Object.fromEntries(
    SHADES.map(([shade, other, keep]) => [
      `--color-indigo-${shade}`,
      other === null ? base : `color-mix(in oklab, ${base} ${keep}%, ${other})`,
    ]),
  );
}

export const ACCENT_PROPERTIES: readonly string[] = SHADES.map(
  ([shade]) => `--color-indigo-${shade}`,
);

export const accentAttribute = (accent: Accent): string =>
  isCustomAccent(accent) ? 'custom' : accent;
