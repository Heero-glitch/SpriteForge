/**
 * Quadros de animação. Os pixels do quadro atual ficam em `layers[].data`
 * (as ferramentas não precisam saber de quadros); os dos outros quadros
 * ficam guardados em `frames[i].cels`, por id de camada.
 */
import { createBuffer, type Buf } from './raster';
import type { Frame, Layer, Project } from './types';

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

/** Projetos da Fase 1 (versão 1) viram animações de um quadro. */
export function migrate(p: Project): Project {
  if (p.frames?.length) return p;
  return { ...p, version: 2, frames: [newFrame()], frame: 0, fps: 8, loop: true };
}

/** Camadas com os pixels do quadro `i`. */
export function frameLayers(p: Project, i: number): Layer[] {
  if (i === p.frame) return p.layers;
  return p.layers.map((l) => ({ ...l, data: p.frames[i].cels[l.id] ?? blank(p.width, p.height) }));
}

/** Todos os quadros com seus pixels, inclusive o atual. */
const stash = (p: Project): Frame[] =>
  p.frames.map((f, i) => (i === p.frame ? { ...f, cels: Object.fromEntries(p.layers.map((l) => [l.id, l.data])) } : f));

function load(p: Project, frames: Frame[], index: number): Project {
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

export function roomFor(p: Project, extra: number): boolean {
  const n = p.frames.length + extra;
  return n <= MAX_FRAMES && n * p.layers.length * p.width * p.height * 4 <= MAX_PROJECT_BYTES;
}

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
