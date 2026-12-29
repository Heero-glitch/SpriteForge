/**
 * Animações do personagem: cada uma tem uma lista de quadros por direção.
 * A lista em edição fica em `Project.frames`; as demais, em `anims[i].clips`.
 */
import { fitsMemory, load, newAnim, newFrame, stash } from './frames';
import type { Buf } from './raster';
import type { Animation, Dir, Frame, Project } from './types';

export const DIRS: Dir[] = ['N', 'S', 'L', 'O'];
export const DIR_NAMES: Record<Dir, string> = { N: 'Norte (costas)', S: 'Sul (frente)', L: 'Leste (direita)', O: 'Oeste (esquerda)' };
export const MAX_ANIMS = 64;

/** Animações com a lista em edição guardada no lugar. */
export function allAnims(p: Project): Animation[] {
  return p.anims.map((a, i) => (i === p.anim ? { ...a, fps: p.fps, loop: p.loop, clips: { ...a.clips, [p.dir]: stash(p) } } : a));
}

/** Passa a editar `anims[a]` na direção `dir`. Direção nunca usada ganha um quadro vazio. */
export function activate(p: Project, anims: Animation[], a: number, dir: Dir): Project {
  const target = anims[a];
  const frames = target.clips[dir].length ? target.clips[dir] : [newFrame()];
  const rest = anims.map((x, i) => (i === a ? { ...x, clips: { ...x.clips, [dir]: [] } } : x));
  return load({ ...p, anims: rest, anim: a, dir, fps: target.fps, loop: target.loop }, frames, 0);
}

export function selectClip(p: Project, a: number, dir: Dir): Project {
  if ((a === p.anim && dir === p.dir) || !p.anims[a]) return p;
  return activate(p, allAnims(p), a, dir);
}

function freeName(p: Project, base: string): string {
  let name = base;
  for (let n = 2; p.anims.some((a) => a.name === name); n++) name = `${base} ${n}`;
  return name;
}

export function addAnim(p: Project): Project {
  if (p.anims.length >= MAX_ANIMS || !fitsMemory(p, 1)) return p;
  const anims = [...allAnims(p), newAnim(freeName(p, `Animação ${p.anims.length + 1}`))];
  return activate(p, anims, anims.length - 1, p.dir);
}

// Ids novos para os quadros; os pixels são imutáveis e podem ser compartilhados.
const copyFrames = (frames: Frame[]) => frames.map((f) => newFrame({ ...f.cels }));

export function duplicateAnim(p: Project, i: number): Project {
  const all = allAnims(p);
  const src = all[i];
  const size = src ? DIRS.reduce((n, d) => n + src.clips[d].length, 0) : 0;
  if (!src || all.length >= MAX_ANIMS || !fitsMemory(p, size)) return p;
  const copy: Animation = {
    type: src.type, loopRange: src.loopRange,
    ...newAnim(freeName(p, `${src.name} cópia`), src.fps, src.loop),
    clips: { N: copyFrames(src.clips.N), S: copyFrames(src.clips.S), L: copyFrames(src.clips.L), O: copyFrames(src.clips.O) },
  };
  all.splice(i + 1, 0, copy);
  return activate(p, all, i + 1, p.dir);
}

export function deleteAnim(p: Project, i: number): Project {
  if (p.anims.length === 1 || !p.anims[i]) return p;
  if (i !== p.anim) return { ...p, anims: p.anims.filter((_, j) => j !== i), anim: p.anim - (i < p.anim ? 1 : 0) };
  const anims = p.anims.filter((_, j) => j !== i);
  return activate(p, anims, Math.min(i, anims.length - 1), p.dir);
}

/** step = -1 sobe na lista, +1 desce. */
export function moveAnim(p: Project, i: number, step: 1 | -1): Project {
  const j = i + step;
  if (!p.anims[i] || !p.anims[j]) return p;
  const anims = [...p.anims];
  [anims[i], anims[j]] = [anims[j], anims[i]];
  return { ...p, anims, anim: p.anim === i ? j : p.anim === j ? i : p.anim };
}

export function renameAnim(p: Project, i: number, name: string): Project {
  const clean = name.trim().slice(0, 40);
  if (!clean || !p.anims[i] || p.anims[i].name === clean) return p;
  return { ...p, anims: p.anims.map((a, j) => (j === i ? { ...a, name: clean } : a)) };
}

export function mirror(data: Buf, w: number, h: number): Buf {
  const out = data.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = (y * w + (w - 1 - x)) * 4;
      out.set(data.subarray(from, from + 4), (y * w + x) * 4);
    }
  return out;
}

/** Quadros de uma animação e direção, com os pixels de todas as camadas. */
export const clipFrames = (p: Project, a: number, dir: Dir): Frame[] =>
  a === p.anim && dir === p.dir ? stash(p) : p.anims[a].clips[dir];

/** Substitui os quadros da direção atual pelos de `from` (opcionalmente espelhados). */
export function copyDirection(p: Project, from: Dir, flip: boolean): Project {
  if (from === p.dir) return p;
  const source = p.anims[p.anim].clips[from];
  if (!source.length || !fitsMemory(p, source.length - p.frames.length)) return p;
  const flipped = new Map<Buf, Buf>();
  const turn = (b: Buf) => {
    if (!flipped.has(b)) flipped.set(b, mirror(b, p.width, p.height));
    return flipped.get(b)!;
  };
  const frames = source.map((f) =>
    newFrame(flip ? Object.fromEntries(Object.entries(f.cels).map(([id, b]) => [id, turn(b)])) : { ...f.cels }));
  return load(p, frames, 0);
}

const painted = new WeakMap<Buf, boolean>();
function hasPixels(b: Buf): boolean {
  let v = painted.get(b);
  if (v === undefined) {
    v = false;
    for (let i = 3; i < b.length; i += 4) if (b[i]) { v = true; break; }
    painted.set(b, v);
  }
  return v;
}

/** Há algum pixel desenhado nesta animação e direção? */
export function hasArt(p: Project, a: number, dir: Dir): boolean {
  const ids = p.layers.map((l) => l.id);
  return clipFrames(p, a, dir).some((f) => ids.some((id) => f.cels[id] && hasPixels(f.cels[id])));
}

/** Próximo quadro na reprodução; null = terminou (sem loop). */
export function nextFrame(i: number, total: number, loop: boolean, range?: [number, number]): number | null {
  if (loop && range) {
    const end = Math.min(range[1], total - 1);
    return i === end || i + 1 >= total ? Math.min(range[0], end) : i + 1;
  }
  if (i + 1 < total) return i + 1;
  return loop ? 0 : null;
}

/** Quadro mostrado depois de `tick` passos a partir do primeiro. */
export function frameAt(tick: number, total: number, loop: boolean, range?: [number, number]): number {
  if (!loop) return Math.min(tick, total - 1);
  if (!range) return tick % total;
  const end = Math.min(range[1], total - 1), start = Math.min(range[0], end);
  return tick <= end ? tick : start + ((tick - start) % (end - start + 1));
}
