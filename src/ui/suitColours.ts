import type { ThemeSpec } from '../themes/themes';

const LIGHT = { H: '#b3122a', S: '#15151c', D: '#0a4fae', C: '#0b6b2e' };
const DARK = { H: '#ff7a8c', S: '#f5f5f5', D: '#74bcff', C: '#66e08e' };

/** Dark card stock needs light suits. Judged by the first solid colour of the theme's card. */
export function darkStock(t: ThemeSpec): boolean {
  const hex = t.vars['--card-bg'].match(/#([0-9a-f]{6})/i)?.[1];
  if (!hex) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b < 110;
}

/** Always returns all four, so turning the option off clears them (an empty value removes the property). */
export function fourColourVars(t: ThemeSpec, on: boolean): Record<string, string> {
  const c = darkStock(t) ? DARK : LIGHT;
  return Object.fromEntries(Object.entries(c).map(([s, v]) => [`--suit-${s}`, on ? v : '']));
}
