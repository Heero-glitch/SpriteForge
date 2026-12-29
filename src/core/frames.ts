/**
 * Quadros de animação. Os pixels do quadro atual ficam em `layers[].data`
 * (as ferramentas não precisam saber de quadros); os dos outros quadros
 * ficam guardados em `frames[i].cels`, por id de camada.
 */
import { createBuffer, type Buf } from './raster';
import type { Animation, Frame, Layer, Project } from './types';

export const MAX_FRAMES = 256;
export const MAX_PROJECT_BYTES = 192 * 1024 * 1024;

export const newFrame = (cels: Frame['cels'] = {}): Frame => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9), cels,
});

// Buffers nunca são alterados no lugar, então um único vazio por tamanho basta.
const blanks = new Map<number, Buf>();
function blank(w: number, h: number) {
  let b = blanks.get(w * 65536 + h);
  if (!b) blanks.set(w * 65536 + h, (b = createBuffer(w, h)));
  return b;
}

export const emptyClips = (): Animation['clips'] => ({ N: [], S: [], L: [], O: [] });
export const newAnim = (name: string, fps = 8, loop = true): Animation =>
  ({ id: newFrame().id, name, fps, loop, clips: emptyClips() });

/** Projetos das fases 1 e 2 viram a direção Sul (frente) da primeira animação. */
export function migrate(p: Project): Project {
  if (p.anims?.length) return p;
  const fps = p.fps ?? 8, loop = p.loop ?? true;
  return {
    ...p, version: 3, anims: [newAnim('Animação 1', fps, loop)], anim: 0, dir: 'S',
    frames: p.frames?.length ? p.frames : [newFrame()], frame: p.frame ?? 0, fps, loop,
  };
}

/** Camadas com os pixels do quadro `i`. */
export function frameLayers(p: Project, i: number): Layer[] {
  if (i === p.frame) return p.layers;
  return p.layers.map((l) => ({ ...l, data: p.frames[i].cels[l.id] ?? blank(p.width, p.height) }));
}

/** Todos os quadros com seus pixels, inclusive o atual. */
export const stash = (p: Project): Frame[] =>
  p.frames.map((f, i) => (i === p.frame ? { ...f, cels: Object.fromEntries(p.layers.map((l) => [l.id, l.data])) } : f));

export function load(p: Project, frames: Frame[], index: number): Project {
  const cels = frames[index].cels;
  return {
    ...p,
    frame: index,
    layers: p.layers.map((l) => ({ ...l, data: cels[l.id] ?? blank(p.width, p.height) })),
    frames: frames.map((f, i) => (i === index ? { ...f, cels: {} } : f)),
  };
}

export function selectFrame(p: Project, i: number): Project {
  return i === p.frame || i < 0 || i >= p.frames.length ? p : load(p, stash(p), i);
}

/** Quadros de todas as animações e direções. */
export const totalFrames = (p: Project) =>
  p.anims.reduce((sum, a) => sum + Object.values(a.clips).reduce((n, c) => n + c.length, 0), p.frames.length);

export const fitsMemory = (p: Project, extra: number) =>
  (totalFrames(p) + extra) * p.layers.length * p.width * p.height * 4 <= MAX_PROJECT_BYTES;

export const roomFor = (p: Project, extra: number) => p.frames.length + extra <= MAX_FRAMES && fitsMemory(p, extra);

function insert(p: Project, added: Frame[]): Project {
  if (!added.length || !roomFor(p, added.length)) return p;
  const frames = stash(p);
  frames.splice(p.frame + 1, 0, ...added);
  return load(p, frames, p.frame + 1);
}

export const addFrame = (p: Project) => insert(p, [newFrame()]);
export const duplicateFrame = (p: Project) => insert(p, [newFrame({ ...stash(p)[p.frame].cels })]);

/** Insere imagens (do tamanho do projeto) como quadros, na camada ativa. */
export const appendFrames = (p: Project, images: Buf[]) =>
  insert(p, images.map((data) => newFrame({ [p.activeLayerId]: data })));

export function deleteFrame(p: Project): Project {
  if (p.frames.length === 1) return p;
  const frames = stash(p);
  frames.splice(p.frame, 1);
  return load(p, frames, Math.min(p.frame, frames.length - 1));
}

/** dir = -1 antes, +1 depois. */
export function moveFrame(p: Project, dir: 1 | -1): Project {
  const j = p.frame + dir;
  if (j < 0 || j >= p.frames.length) return p;
  const frames = [...p.frames];
  [frames[p.frame], frames[j]] = [frames[j], frames[p.frame]];
  return { ...p, frames, frame: j };
}
