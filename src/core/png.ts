/**
 * Codificador e decodificador PNG próprios.
 * O Canvas pré-multiplica o alfa e altera cores semitransparentes; por isso a
 * importação e a exportação trabalham direto nos bytes, sem passar por ele.
 */
import { unzlibSync, zlibSync } from 'fflate';

export interface RawImage { width: number; height: number; data: Uint8ClampedArray }

export const MAX_SIZE = 1024;
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** PNG RGBA de 8 bits, sem perda, nas dimensões exatas. */
export function encodePNG({ width, height, data }: RawImage): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const parts = [new Uint8Array(SIGNATURE), chunk('IHDR', ihdr), chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Lê todos os tipos de cor e profundidades, tRNS e Adam7. 16 bits é reduzido a 8. */
export function decodePNG(bytes: Uint8Array, maxSize = MAX_SIZE): RawImage {
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) throw new Error('O arquivo não é um PNG válido.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= bytes.length; ) {
    const len = view.getUint32(p);
    const name = String.fromCharCode(...bytes.subarray(p + 4, p + 8));
    const d = bytes.subarray(p + 8, p + 8 + len);
    if (name === 'IHDR') {
      width = view.getUint32(p + 8);
      height = view.getUint32(p + 12);
      [depth, type, , , interlace] = d.subarray(8);
    } else if (name === 'PLTE') plte = d;
    else if (name === 'tRNS') trns = d;
    else if (name === 'IDAT') idat.push(d);
    else if (name === 'IEND') break;
    p += 12 + len;
  }
  if (!width || !height || !idat.length) throw new Error('PNG incompleto ou corrompido.');
  if (width > maxSize || height > maxSize) throw new Error(`Imagem ${width}x${height} excede o limite de ${maxSize}x${maxSize}.`);
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!channels || (type === 3 && !plte)) throw new Error('Formato PNG não suportado.');

  const packed = new Uint8Array(idat.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of idat) { packed.set(c, o); o += c.length; }
  const raw = unzlibSync(packed);

  const out = new Uint8ClampedArray(width * height * 4);
  const bpp = Math.max(1, (channels * depth) >> 3);
  const max = (1 << depth) - 1;
  // tRNS para cinza/RGB: um valor de 16 bits por canal.
  const key = trns && (type === 0 || type === 2)
    ? Array.from({ length: channels }, (_, i) => (trns![i * 2] << 8) | trns![i * 2 + 1]) : null;
  const passes = interlace
    ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]
    : [[0, 0, 1, 1]];
  let pos = 0;
  for (const [x0, y0, dx, dy] of passes) {
    const pw = Math.ceil((width - x0) / dx), ph = Math.ceil((height - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const stride = Math.ceil((pw * channels * depth) / 8);
    let prev = new Uint8Array(stride);
    for (let row = 0; row < ph; row++) {
      if (pos + 1 + stride > raw.length) throw new Error('PNG incompleto ou corrompido.');
      const filter = raw[pos++];
      const line = raw.slice(pos, pos + stride);
      pos += stride;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        if (filter === 1) line[i] += a;
        else if (filter === 2) line[i] += b;
        else if (filter === 3) line[i] += (a + b) >> 1;
        else if (filter === 4) {
          const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
          line[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
      }
      prev = line;
      const sample = (i: number) =>
        depth === 8 ? line[i]
        : depth === 16 ? (line[i * 2] << 8) | line[i * 2 + 1]
        : (line[(i * depth) >> 3] >> (8 - depth - ((i * depth) & 7))) & max;
      const to8 = (v: number) => (depth === 8 ? v : depth === 16 ? Math.round(v / 257) : Math.round((v * 255) / max));
      for (let x = 0; x < pw; x++) {
        const s = Array.from({ length: channels }, (_, k) => sample(x * channels + k));
        const i = ((y0 + row * dy) * width + x0 + x * dx) * 4;
        if (type === 3) {
          const n = s[0];
          out.set([plte![n * 3], plte![n * 3 + 1], plte![n * 3 + 2], trns && n < trns.length ? trns[n] : 255], i);
        } else {
          const gray = type === 0 || type === 4;
          const alpha = type === 4 ? to8(s[1]) : type === 6 ? to8(s[3])
            : key && key.every((v, k) => v === s[k]) ? 0 : 255;
          out.set([to8(s[0]), to8(s[gray ? 0 : 1]), to8(s[gray ? 0 : 2]), alpha], i);
        }
      }
    }
  }
  return { width, height, data: out };
}
