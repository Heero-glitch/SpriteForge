import type { RGBA } from './types';

const h2 = (n: number) => n.toString(16).padStart(2, '0');

/** #RRGGBB quando opaca, #RRGGBBAA quando há transparência. */
export function toHex([r, g, b, a]: RGBA): string {
  return ('#' + h2(r) + h2(g) + h2(b) + (a < 255 ? h2(a) : '')).toUpperCase();
}

/** Aceita #RGB, #RRGGBB e #RRGGBBAA (com ou sem #). */
export function parseHex(text: string): RGBA | null {
  let s = text.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]+$/.test(s)) return null;
  if (s.length === 3) s = [...s].map((c) => c + c).join('');
  if (s.length !== 6 && s.length !== 8) return null;
  const n = (i: number) => parseInt(s.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), s.length === 8 ? n(6) : 255];
}
