/** Divisão de spritesheets em células, sem redimensionar. */
import type { RawImage } from './png';
import { createBuffer, type Buf } from './raster';

export const MAX_SHEET = 4096;

export interface SliceOptions { w: number; h: number; margin: number; spacing: number; skipEmpty: boolean }

export function gridSize(img: RawImage, o: SliceOptions) {
  const count = (len: number, cell: number) => Math.max(0, Math.floor((len - 2 * o.margin + o.spacing) / (cell + o.spacing)));
  return { cols: count(img.width, o.w), rows: count(img.height, o.h) };
}

/** Células em ordem de leitura: esquerda para direita, cima para baixo. */
export function slice(img: RawImage, o: SliceOptions): Buf[] {
  if (o.w < 1 || o.h < 1 || o.margin < 0 || o.spacing < 0) return [];
  const { cols, rows } = gridSize(img, o);
  const cells: Buf[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = o.margin + c * (o.w + o.spacing), y = o.margin + r * (o.h + o.spacing);
      const cell = createBuffer(o.w, o.h);
      for (let line = 0; line < o.h; line++) {
        const from = ((y + line) * img.width + x) * 4;
        cell.set(img.data.subarray(from, from + o.w * 4), line * o.w * 4);
      }
      if (o.skipEmpty && !cell.some((v, i) => i % 4 === 3 && v > 0)) continue;
      cells.push(cell);
    }
  }
  return cells;
}

/**
 * Sugere o tamanho da célula em um eixo: um divisor em que nenhum desenho
 * atravessa a divisa. Prefere o tamanho do projeto. É só um palpite.
 */
function suggestAxis(img: RawImage, vertical: boolean, preferred: number): number {
  const len = vertical ? img.height : img.width, other = vertical ? img.width : img.height;
  const alpha = (a: number, b: number) => img.data[(vertical ? a * img.width + b : b * img.width + a) * 4 + 3];
  const clean = (size: number) => {
    for (let a = size; a < len; a += size)
      for (let b = 0; b < other; b++) if (alpha(a - 1, b) && alpha(a, b)) return false;
    return true;
  };
  if (len % preferred === 0 && clean(preferred)) return preferred;
  for (let size = 8; size < len; size++) if (len % size === 0 && clean(size)) return size;
  return len;
}

export const suggestCell = (img: RawImage, w: number, h: number) => ({ w: suggestAxis(img, false, w), h: suggestAxis(img, true, h) });
