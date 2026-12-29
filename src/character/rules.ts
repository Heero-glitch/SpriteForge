/** Regras de vestir: uma peça por categoria, poncho, avental, estações e desfazer troca. */
import { duplicateLayer, createLayer, insertLayer, newId, updateLayer } from '../core/project';
import type { Category, Character, Layer, Project } from '../core/types';
import { isPoncho } from './render';
import { SEASONS, seasonRule, spec, type Season } from './spec';

export interface Result { project: Project; error?: string; removed: string[] }

export const pieces = (p: Project) => p.layers.filter((l) => l.piece);
export const equipped = (p: Project) => pieces(p).filter((l) => l.visible).map((l) => l.id);

const isApron = (l: Layer) => l.piece?.category === 'aprons';
const coatAllowedWithApron = (l: Layer) => spec.compatibility_rules.apron_rules.allowed_coats.includes(l.piece?.kind ?? '');
const isCoat = (l: Layer) => l.piece?.category === 'coats_or_ponchos';

/** Motivo pelo qual `a` não pode ser usado junto com `b`, ou null. */
export function conflict(a: Layer, b: Layer): string | null {
  const [apron, other] = isApron(a) ? [a, b] : [b, a];
  if (!isApron(apron)) return null;
  if (isPoncho(other)) return 'Poncho e avental não podem ser usados juntos.';
  if (isCoat(other) && !coatAllowedWithApron(other)) return 'Com avental, o único casaco permitido é o colete de trabalho.';
  return null;
}

function logged(p: Project, next: Project): Project {
  const before = equipped(p);
  if (!next.character || before.join() === equipped(next).join()) return next;
  return { ...next, character: { ...next.character, outfitLog: [...next.character.outfitLog.slice(-29), before] } };
}

function wear(p: Project, id: string): Result {
  const piece = p.layers.find((l) => l.id === id);
  if (!piece?.piece) return { project: p, removed: [] };
  const single = !p.character?.categories.find((c) => c.id === piece.piece!.category)?.multiple;
  const swapped = pieces(p).filter((l) => l.visible && l.id !== id && single && l.piece!.category === piece.piece!.category);
  for (const l of pieces(p)) {
    if (!l.visible || l.id === id || swapped.includes(l)) continue;
    const error = conflict(piece, l);
    if (error) return { project: p, error, removed: [] };
  }
  const off = new Set(swapped.map((l) => l.id));
  return {
    project: { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, visible: true } : off.has(l.id) ? { ...l, visible: false } : l)) },
    removed: swapped.map((l) => l.name),
  };
}

export function equip(p: Project, id: string): Result {
  const r = wear(p, id);
  return { ...r, project: logged(p, r.project) };
}

export const unequip = (p: Project, id: string) => logged(p, updateLayer(p, id, { visible: false }));

export function toggle(p: Project, id: string): Result {
  return p.layers.find((l) => l.id === id)?.visible ? { project: unequip(p, id), removed: [] } : equip(p, id);
}

const setEquipped = (p: Project, ids: Set<string>): Project =>
  ({ ...p, layers: p.layers.map((l) => (l.piece ? { ...l, visible: ids.has(l.id) } : l)) });

/** Volta à combinação anterior, sem desfazer desenhos. */
export function undoOutfit(p: Project): Project {
  const log = p.character?.outfitLog;
  if (!log?.length) return p;
  const next = setEquipped(p, new Set(log[log.length - 1]));
  return { ...next, character: { ...next.character!, outfitLog: log.slice(0, -1) } };
}

/** Veste exatamente estas peças, respeitando as regras. */
export function applyOutfit(p: Project, ids: string[]): Result {
  let next = setEquipped(p, new Set());
  let error: string | undefined;
  for (const id of ids) {
    const r = wear(next, id);
    next = r.project;
    error ??= r.error;
  }
  return { project: logged(p, next), error, removed: [] };
}

export function saveOutfit(p: Project, name: string): Project {
  const c = p.character!;
  const clean = name.trim().slice(0, 40) || `Combinação ${c.outfits.length + 1}`;
  return { ...p, character: { ...c, outfits: [...c.outfits.filter((o) => o.name !== clean), { id: newId(), name: clean, pieces: equipped(p) }] } };
}

export const deleteOutfit = (p: Project, id: string): Project =>
  ({ ...p, character: { ...p.character!, outfits: p.character!.outfits.filter((o) => o.id !== id) } });

/**
 * Veste a sugestão da estação. A lista do arquivo tem alternativas da mesma categoria:
 * usa a primeira disponível de cada uma. O restante do visual é mantido quando compatível.
 */
export function wearSeason(p: Project, season: Season): Result & { missing: string[] } {
  let next = p;
  let error: string | undefined;
  const missing: string[] = [];
  const done = new Set<string>();
  // Saem as peças típicas de outra estação (ex.: poncho no verão); as neutras ficam.
  const wanted = seasonRule(season).recommended;
  const seasonal = new Set((Object.keys(SEASONS) as Season[]).flatMap((s) => seasonRule(s).recommended));
  for (const l of pieces(next)) {
    if (l.visible && !['shirts', 'pants', 'boots'].includes(l.piece!.category) && seasonal.has(l.piece!.kind ?? '') && !wanted.includes(l.piece!.kind!)) next = updateLayer(next, l.id, { visible: false });
  }
  for (const kind of wanted) {
    const l = next.layers.find((x) => x.piece?.kind === kind);
    if (!l) { missing.push(kind); continue; }
    if (done.has(l.piece!.category)) continue;
    // Aventais incompatíveis com a sugestão saem antes.
    for (const a of pieces(next)) if (a.visible && isApron(a) && conflict(l, a)) next = updateLayer(next, a.id, { visible: false });
    const r = wear(next, l.id);
    next = r.project;
    error ??= r.error;
    done.add(l.piece!.category);
  }
  return { project: logged(p, next), error, removed: [], missing };
}

export function addPiece(p: Project, category: string, name: string): Result {
  const cat = p.character!.categories.find((c) => c.id === category)!;
  const clean = name.trim().slice(0, 40) || `${cat.label} ${pieces(p).filter((l) => l.piece!.category === category).length + 1}`;
  const layer: Layer = { ...createLayer(clean, p.width, p.height), visible: false, piece: { category } };
  return equip(insertLayer(p, layer), layer.id);
}

/** Cópia independente (com todos os quadros, direções e máscara), já vestida. */
export function duplicatePiece(p: Project, id: string): Result {
  let next = duplicateLayer(p, id);
  if (next === p) return { project: p, removed: [] };
  const copy = next.activeLayerId;
  next = updateLayer(next, copy, { visible: false });
  const mask = p.layers.find((l) => l.maskFor === id);
  if (mask) {
    next = duplicateLayer(next, mask.id);
    next = updateLayer(next, next.activeLayerId, { maskFor: copy, name: `Máscara: ${next.layers.find((l) => l.id === copy)!.name}` });
  }
  return equip({ ...next, activeLayerId: copy }, copy);
}

/** Cria (ou seleciona) a máscara que esconde o cabelo sob este chapéu. */
export function editMask(p: Project, hatId: string): Project {
  const existing = p.layers.find((l) => l.maskFor === hatId);
  if (existing) return { ...p, activeLayerId: existing.id };
  const hat = p.layers.find((l) => l.id === hatId)!;
  const mask: Layer = { ...createLayer(`Máscara: ${hat.name}`, p.width, p.height), maskFor: hatId };
  return insertLayer({ ...p, activeLayerId: hatId }, mask);
}

export function addCategory(p: Project, label: string, z: Category['z'], multiple: boolean): Project {
  const c = p.character as Character;
  const clean = label.trim().slice(0, 30);
  if (!clean || c.categories.some((x) => x.label.toLowerCase() === clean.toLowerCase())) return p;
  return { ...p, character: { ...c, categories: [...c.categories, { id: `custom_${newId()}`, label: clean, z, multiple }] } };
}
