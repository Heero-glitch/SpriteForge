/** Ordem de desenho do personagem: Z-index por direção, mochila sob poncho e máscara de cabelo. */
import type { Dir, Layer, Project } from '../core/types';

export const isPoncho = (l: Layer) => !!l.piece?.tags?.includes('poncho');

export const categoryOf = (p: Project, l: Layer) => p.character?.categories.find((c) => c.id === l.piece?.category);

/** A categoria desta camada aparece nesta direção? */
export const shownIn = (p: Project, l: Layer, dir: Dir) => !l.piece || categoryOf(p, l)?.z[dir] !== null;

/**
 * Camadas na ordem em que devem ser compostas. Projetos comuns não mudam.
 * Camadas livres (sem categoria) ficam por cima, na ordem da lista.
 */
export function renderLayers(p: Project, layers: Layer[] = p.layers, dir: Dir = p.dir): Layer[] {
  if (!p.character) return layers;
  const z = new Map(p.character.categories.map((c) => [c.id, c.z[dir]]));
  const worn = layers.filter((l) => !l.maskFor && l.visible && (!l.piece || z.get(l.piece.category) !== null));
  const hideBackpack = !p.character.showBackpackWithPoncho && worn.some(isPoncho);
  const hats = new Set(worn.filter((l) => l.piece).map((l) => l.id));
  const masks = layers.filter((l) => l.maskFor && hats.has(l.maskFor));
  return worn
    .filter((l) => !(hideBackpack && l.piece?.category === 'backpacks'))
    .map((l, i) => ({ l, i, z: l.piece ? z.get(l.piece.category) ?? 999 : 1000 }))
    .sort((a, b) => a.z - b.z || a.i - b.i)
    .map(({ l }) => (l.piece?.category === 'hair' && masks.length ? { ...l, data: erase(l.data, masks) } : l));
}

function erase(data: Layer['data'], masks: Layer[]): Layer['data'] {
  const out = data.slice();
  for (const m of masks) for (let i = 3; i < out.length; i += 4) if (m.data[i]) out[i] = 0;
  return out;
}
