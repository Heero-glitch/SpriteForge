/** Operações de pixel puras, sem DOM. Nada aqui suaviza ou interpola. */
import type { Layer, Rect, RGBA } from './types';

export type Buf = Uint8ClampedArray;
export interface Point { x: number; y: number }

export const createBuffer = (w: number, h: number): Buf => new Uint8ClampedArray(w * h * 4);

export function getPixel(b: Buf, w: number, x: number, y: number): RGBA {
  const i = (y * w + x) * 4;
  return [b[i], b[i + 1], b[i + 2], b[i + 3]];
}

/** Composição "source over" em alfa direto. */
export function blendAt(dst: Buf, i: number, r: number, g: number, b: number, a: number) {
  if (a === 0) return;
  const da = dst[i + 3];
  if (a === 255 || da === 0) {
    dst[i] = r; dst[i + 1] = g; dst[i + 2] = b; dst[i + 3] = a;
    return;
  }
  const sa = a / 255;
  const k = (da / 255) * (1 - sa);
  const out = sa + k;
  dst[i] = Math.round((r * sa + dst[i] * k) / out);
  dst[i + 1] = Math.round((g * sa + dst[i + 1] * k) / out);
  dst[i + 2] = Math.round((b * sa + dst[i + 2] * k) / out);
  dst[i + 3] = Math.round(out * 255);
}

const inside = (x: number, y: number, r: Rect) =>
  x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** Retângulo normalizado que inclui os dois cantos. */
export function rectFrom(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
}

export function clipRect(r: Rect, w: number, h: number): Rect | null {
  const x = Math.max(0, r.x), y = Math.max(0, r.y);
  const x2 = Math.min(w, r.x + r.w), y2 = Math.min(h, r.y + r.h);
  return x2 > x && y2 > y ? { x, y, w: x2 - x, h: y2 - y } : null;
}

/** Bresenham, incluindo as duas pontas. */
export function linePoints(a: Point, b: Point): Point[] {
  const pts: Point[] = [];
  let { x, y } = a;
  const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    pts.push({ x, y });
    if (x === b.x && y === b.y) return pts;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

export function rectOutlinePoints(a: Point, b: Point): Point[] {
  const r = rectFrom(a, b);
  const pts: Point[] = [];
  for (let x = r.x; x < r.x + r.w; x++) pts.push({ x, y: r.y }, { x, y: r.y + r.h - 1 });
  for (let y = r.y + 1; y < r.y + r.h - 1; y++) pts.push({ x: r.x, y }, { x: r.x + r.w - 1, y });
  return pts;
}

export function rectFillPoints(a: Point, b: Point, w: number, h: number): Point[] {
  const r = clipRect(rectFrom(a, b), w, h);
  const pts: Point[] = [];
  if (r) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) pts.push({ x, y });
  return pts;
}

/**
 * Aplica um pincel quadrado nos pontos. `done` garante que cada pixel seja
 * pintado uma única vez por traço (alfa não acumula ao passar duas vezes).
 */
export function paint(
  dst: Buf, w: number, h: number, pts: Point[], size: number,
  color: RGBA | null, blend: boolean, clip: Rect | null, done: Uint8Array,
) {
  const off = Math.floor((size - 1) / 2);
  for (const p of pts) {
    for (let y = p.y - off; y < p.y - off + size; y++) {
      for (let x = p.x - off; x < p.x - off + size; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h || (clip && !inside(x, y, clip))) continue;
        const n = y * w + x;
        if (done[n]) continue;
        done[n] = 1;
        const i = n * 4;
        if (!color) dst.fill(0, i, i + 4); // borracha
        else if (blend) blendAt(dst, i, color[0], color[1], color[2], color[3]);
        else dst.set(color, i);
      }
    }
  }
}

/** Balde: vizinhança de 4 pixels (contíguo) ou todos os pixels da mesma cor. */
export function floodFill(
  src: Buf, w: number, h: number, x: number, y: number,
  color: RGBA, blend: boolean, contiguous: boolean, clip: Rect | null,
): Buf {
  const out = src.slice();
  const area = clip ?? { x: 0, y: 0, w, h };
  if (x < 0 || y < 0 || x >= w || y >= h || !inside(x, y, area)) return out;
  const t = getPixel(src, w, x, y);
  // Pixels totalmente transparentes contam como iguais, seja qual for o RGB oculto.
  const same = (n: number) => {
    const i = n * 4;
    return t[3] === 0 ? src[i + 3] === 0
      : src[i] === t[0] && src[i + 1] === t[1] && src[i + 2] === t[2] && src[i + 3] === t[3];
  };
  const put = (n: number) => {
    if (blend) blendAt(out, n * 4, color[0], color[1], color[2], color[3]);
    else out.set(color, n * 4);
  };
  if (!contiguous) {
    for (let yy = area.y; yy < area.y + area.h; yy++)
      for (let xx = area.x; xx < area.x + area.w; xx++) if (same(yy * w + xx)) put(yy * w + xx);
    return out;
  }
  const seen = new Uint8Array(w * h);
  const stack = [y * w + x];
  seen[y * w + x] = 1;
  while (stack.length) {
    const n = stack.pop()!;
    put(n);
    const cx = n % w, cy = (n - cx) / w;
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (!inside(nx, ny, area)) continue;
      const m = ny * w + nx;
      if (!seen[m] && same(m)) { seen[m] = 1; stack.push(m); }
    }
  }
  return out;
}

/** Imagem composta das camadas visíveis, respeitando a opacidade. */
export function composite(layers: Layer[], w: number, h: number): Buf {
  const out = createBuffer(w, h);
  for (const l of layers) {
    if (!l.visible || l.opacity <= 0) continue;
    const d = l.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]) blendAt(out, i, d[i], d[i + 1], d[i + 2], Math.round(d[i + 3] * l.opacity));
    }
  }
  return out;
}

/** Conteúdo "flutuante" recortado de uma camada, usado para mover. */
export interface Floating { base: Buf; pixels: Buf; rect: Rect }

export function lift(src: Buf, w: number, h: number, rect: Rect): Floating {
  const base = src.slice();
  const pixels = createBuffer(rect.w, rect.h);
  for (let y = 0; y < rect.h; y++) {
    for (let x = 0; x < rect.w; x++) {
      const sx = rect.x + x, sy = rect.y + y;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const i = (sy * w + sx) * 4;
      pixels.set(src.subarray(i, i + 4), (y * rect.w + x) * 4);
      base.fill(0, i, i + 4);
    }
  }
  return { base, pixels, rect: { ...rect } };
}

/** Carimba o flutuante; pixels transparentes não apagam o que está embaixo. */
export function drop(f: Floating, w: number, h: number): Buf {
  const out = f.base.slice();
  const { x: ox, y: oy, w: fw, h: fh } = f.rect;
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const dx = ox + x, dy = oy + y;
      if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
      const s = (y * fw + x) * 4;
      blendAt(out, (dy * w + dx) * 4, f.pixels[s], f.pixels[s + 1], f.pixels[s + 2], f.pixels[s + 3]);
    }
  }
  return out;
}

/** Copia uma imagem para a posição (0,0) de um buffer do tamanho do projeto. */
export function placeImage(img: { width: number; height: number; data: Buf }, w: number, h: number): Buf {
  const out = createBuffer(w, h);
  const rows = Math.min(h, img.height), len = Math.min(w, img.width) * 4;
  for (let y = 0; y < rows; y++) out.set(img.data.subarray(y * img.width * 4, y * img.width * 4 + len), y * w * 4);
  return out;
}
