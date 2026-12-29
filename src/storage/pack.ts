/**
 * Formato de gravação: o registro do projeto guarda só referências; cada imagem
 * (quadro de uma camada) é gravada à parte, comprimida, e apenas uma vez.
 * Assim o salvamento automático escreve somente o que mudou.
 */
import { deflateSync, inflateSync } from 'fflate';
import { createBuffer, type Buf } from '../core/raster';
import type { Frame, Project } from '../core/types';

const ids = new WeakMap<Uint8ClampedArray, string>(); // buffers nunca mudam no lugar
const blankness = new WeakMap<Uint8ClampedArray, boolean>();

function idOf(b: Uint8ClampedArray): string {
  let blank = blankness.get(b);
  if (blank === undefined) blankness.set(b, (blank = b.every((v) => v === 0)));
  if (blank) return '';
  let id = ids.get(b);
  if (!id) ids.set(b, (id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10)));
  return id;
}

export type Packed = Record<string, unknown> & { packed: true; id: string };

/** Troca cada buffer da árvore do projeto por um valor. */
function mapBuffers<A, B>(p: any, f: (b: A) => B): any {
  const frames = (list: Frame[]) => list.map((fr: any) => ({ ...fr, cels: Object.fromEntries(Object.entries(fr.cels).map(([k, v]) => [k, f(v as A)])) }));
  return {
    ...p,
    layers: p.layers.map((l: any) => ({ ...l, data: f(l.data) })),
    frames: frames(p.frames),
    anims: p.anims.map((a: any) => ({ ...a, clips: { N: frames(a.clips.N), S: frames(a.clips.S), L: frames(a.clips.L), O: frames(a.clips.O) } })),
  };
}

export function pack(p: Project): { record: Packed; cels: Map<string, Uint8ClampedArray> } {
  const cels = new Map<string, Uint8ClampedArray>();
  const record = mapBuffers(p, (b: Uint8ClampedArray) => {
    const id = idOf(b);
    if (id) cels.set(id, b);
    return id;
  });
  return { record: { ...record, packed: true }, cels };
}

export const compress = (b: Uint8ClampedArray) => deflateSync(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), { level: 1 });

export function unpack(record: Packed, stored: Map<string, Uint8Array>): Project {
  const { packed: _, ...rest } = record;
  const size = (rest.width as number) * (rest.height as number) * 4;
  const loaded = new Map<string, Buf>();
  const empty = createBuffer(rest.width as number, rest.height as number);
  return mapBuffers(rest, (id: string) => {
    if (!id) return empty;
    let b = loaded.get(id);
    if (!b) {
      const z = stored.get(id);
      if (!z) throw new Error('Imagem ausente no armazenamento.');
      b = new Uint8ClampedArray(inflateSync(z, { out: new Uint8Array(size) }).buffer);
      ids.set(b, id);
      loaded.set(id, b);
    }
    return b;
  });
}
