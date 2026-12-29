/** Desfazer/refazer por estados imutáveis, limitado por passos e memória. */
import { selectClip } from './anims';
import { selectFrame } from './frames';
import type { Project } from './types';

export interface History { past: Project[]; present: Project; future: Project[] }

export const MAX_STEPS = 100;
export const MAX_BYTES = 192 * 1024 * 1024;

export const initHistory = (p: Project): History => ({ past: [], present: p, future: [] });

/** Buffers são compartilhados entre estados: conta cada um só uma vez. */
function trim(past: Project[], present: Project): Project[] {
  const buffers = (p: Project) => [
    ...p.layers.map((l) => l.data),
    ...[p.frames, ...p.anims.flatMap((a) => Object.values(a.clips))].flatMap((c) => c.flatMap((f) => Object.values(f.cels))),
  ];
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

/** Desfazer restaura pixels, camadas e animações; preferências atuais (FPS, loop, grade…) são mantidas. */
function restore(target: Project, current: Project): Project {
  const exists = target.layers.some((l) => l.id === current.activeLayerId);
  const anims = target.anims.map((a) => {
    const i = current.anims.findIndex((c) => c.id === a.id);
    if (i < 0) return a;
    const now = i === current.anim ? current : current.anims[i];
    return { ...a, fps: now.fps, loop: now.loop };
  });
  const own = current.anims.some((c) => c.id === target.anims[target.anim].id) ? anims[target.anim] : target;
  return {
    ...current,
    layers: target.layers,
    // Categorias e combinações salvas voltam junto; o registro de trocas é mantido.
    character: target.character && current.character ? { ...target.character, showBackpackWithPoncho: current.character.showBackpackWithPoncho } : target.character,
    anims,
    anim: target.anim,
    dir: target.dir,
    fps: own.fps,
    loop: own.loop,
    frames: target.frames,
    frame: target.frame,
    activeLayerId: exists ? current.activeLayerId : target.activeLayerId,
  };
}

/** Mostra em `p` o quadro com este id, se ainda existir. */
function reveal(p: Project, id: string): Project {
  const here = p.frames.findIndex((f) => f.id === id);
  if (here >= 0) return selectFrame(p, here);
  for (let a = 0; a < p.anims.length; a++) {
    for (const dir of ['N', 'S', 'L', 'O'] as const) {
      const i = p.anims[a].clips[dir].findIndex((f) => f.id === id);
      if (i >= 0) return selectFrame(selectClip(p, a, dir), i);
    }
  }
  return p;
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  // Refazer deve voltar mostrando o quadro em que a mudança aconteceu.
  const redoState = reveal(h.present, prev.frames[prev.frame].id);
  return { past: h.past.slice(0, -1), present: restore(prev, h.present), future: [redoState, ...h.future] };
}

export function redo(h: History): History {
  const [next, ...rest] = h.future;
  if (!next) return h;
  return { past: [...h.past, h.present], present: restore(next, h.present), future: rest };
}
