/** Desfazer/refazer por estados imutáveis, limitado por passos e memória. */
import { selectFrame } from './frames';
import type { Project } from './types';

export interface History { past: Project[]; present: Project; future: Project[] }

export const MAX_STEPS = 100;
export const MAX_BYTES = 192 * 1024 * 1024;

export const initHistory = (p: Project): History => ({ past: [], present: p, future: [] });

/** Buffers são compartilhados entre estados: conta cada um só uma vez. */
function trim(past: Project[], present: Project): Project[] {
  const buffers = (p: Project) => [...p.layers.map((l) => l.data), ...p.frames.flatMap((f) => Object.values(f.cels))];
  const seen = new Set<Uint8ClampedArray>(buffers(present));
  let bytes = 0;
  let start = past.length;
  while (start > 0 && past.length - start < MAX_STEPS) {
    for (const b of buffers(past[start - 1])) {
      if (!seen.has(b)) { seen.add(b); bytes += b.length; }
    }
    if (bytes > MAX_BYTES) break;
    start--;
  }
  return past.slice(start);
}

export function commit(h: History, next: Project): History {
  if (next === h.present) return h;
  return { past: trim([...h.past, h.present], next), present: next, future: [] };
}

/** Mudanças que não entram no histórico (grade, paleta, camada ativa, nome). */
export const amend = (h: History, next: Project): History => ({ ...h, present: next });

/** Desfazer restaura só os pixels/camadas; preferências atuais são mantidas. */
function restore(target: Project, current: Project): Project {
  const exists = target.layers.some((l) => l.id === current.activeLayerId);
  return {
    ...current,
    layers: target.layers,
    frames: target.frames,
    frame: target.frame,
    activeLayerId: exists ? current.activeLayerId : target.activeLayerId,
  };
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  // Refazer deve voltar mostrando o quadro em que a mudança aconteceu.
  const at = h.present.frames.findIndex((f) => f.id === prev.frames[prev.frame].id);
  const redoState = at < 0 ? h.present : selectFrame(h.present, at);
  return { past: h.past.slice(0, -1), present: restore(prev, h.present), future: [redoState, ...h.future] };
}

export function redo(h: History): History {
  const [next, ...rest] = h.future;
  if (!next) return h;
  return { past: [...h.past, h.present], present: restore(next, h.present), future: rest };
}
