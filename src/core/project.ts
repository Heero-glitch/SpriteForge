/** Criação de projetos e operações de camada (todas puras). */
import { newAnim, newFrame } from './frames';
import { createBuffer } from './raster';
import { RURAL_PALETTE } from './palettes';
import type { Frame, Layer, Project } from './types';

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

export function createLayer(name: string, w: number, h: number, data = createBuffer(w, h)): Layer {
  return { id: newId(), name, visible: true, locked: false, opacity: 1, data };
}

export function createProject(name: string, width = 48, height = 64, palette = RURAL_PALETTE.colors): Project {
  const layer = createLayer('Camada 1', width, height);
  return {
    version: 3, id: newId(), name: name.trim() || 'Sem nome', width, height,
    layers: [layer], activeLayerId: layer.id, anims: [newAnim('Animação 1')], anim: 0, dir: 'S', frames: [newFrame()], frame: 0, fps: 8, loop: true, palette: [...palette],
    grid: { visible: true, w: 1, h: 1, color: '#808080' },
    createdAt: Date.now(), updatedAt: Date.now(),
  };
}

export const activeLayer = (p: Project) => p.layers.find((l) => l.id === p.activeLayerId) ?? p.layers[0];

export function updateLayer(p: Project, id: string, patch: Partial<Layer>): Project {
  return { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
}

/** Insere acima da camada ativa. */
export function insertLayer(p: Project, layer: Layer): Project {
  const at = p.layers.findIndex((l) => l.id === p.activeLayerId) + 1;
  const layers = [...p.layers];
  layers.splice(at, 0, layer);
  return { ...p, layers, activeLayerId: layer.id };
}

export function addLayer(p: Project): Project {
  let n = p.layers.length + 1;
  while (p.layers.some((l) => l.name === `Camada ${n}`)) n++;
  return insertLayer(p, createLayer(`Camada ${n}`, p.width, p.height));
}

export function duplicateLayer(p: Project, id: string): Project {
  const src = p.layers.find((l) => l.id === id);
  if (!src) return p;
  const copy = { ...src, id: newId(), name: `${src.name} cópia`, locked: false, data: src.data.slice() };
  // A cópia leva os pixels de todos os quadros, animações e direções.
  const dup = (f: Frame) => (f.cels[id] ? { ...f, cels: { ...f.cels, [copy.id]: f.cels[id] } } : f);
  const anims = p.anims.map((a) => ({
    ...a, clips: { N: a.clips.N.map(dup), S: a.clips.S.map(dup), L: a.clips.L.map(dup), O: a.clips.O.map(dup) },
  }));
  return insertLayer({ ...p, anims, frames: p.frames.map(dup), activeLayerId: id }, copy);
}

/** Não exclui camada bloqueada nem a última camada. */
export function deleteLayer(p: Project, id: string): Project {
  const i = p.layers.findIndex((l) => l.id === id);
  if (i < 0 || p.layers.length === 1 || p.layers[i].locked) return p;
  // A máscara de cabelo sai junto com o chapéu.
  const layers = p.layers.filter((l) => l.id !== id && l.maskFor !== id);
  if (!layers.length) return p;
  const activeLayerId = layers.some((l) => l.id === p.activeLayerId) ? p.activeLayerId : layers[Math.max(0, Math.min(i, layers.length) - 1)].id;
  return { ...p, layers, activeLayerId };
}

/** dir = +1 sobe, -1 desce. */
export function moveLayer(p: Project, id: string, dir: 1 | -1): Project {
  const i = p.layers.findIndex((l) => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= p.layers.length) return p;
  const layers = [...p.layers];
  [layers[i], layers[j]] = [layers[j], layers[i]];
  return { ...p, layers };
}
