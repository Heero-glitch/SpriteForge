/** Importar e exportar peças: arquivo .zip próprio ou folha PNG com linhas N, S, L, O. */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { activate, allAnims, DIRS, MAX_ANIMS } from '../core/anims';
import { fitsMemory, MAX_FRAMES, newAnim, newFrame, selectFrame } from '../core/frames';
import { decodePNG, encodePNG, type RawImage } from '../core/png';
import { createLayer, insertLayer } from '../core/project';
import { slice } from '../core/spritesheet';
import type { Animation, Category, Dir, Layer, Project } from '../core/types';
import { equip } from './rules';

export const isBlank = (b: Uint8ClampedArray) => { for (let i = 3; i < b.length; i += 4) if (b[i]) return false; return true; };

export function exportPiece(p: Project, id: string): Uint8Array {
  const layer = p.layers.find((l) => l.id === id)!;
  const mask = p.layers.find((l) => l.maskFor === id);
  const files: Record<string, Uint8Array> = {};
  const names = new Map<Uint8ClampedArray, string>();
  const put = (data?: Uint8ClampedArray) => {
    if (!data || isBlank(data)) return null;
    let name = names.get(data);
    if (!name) {
      names.set(data, (name = `pixels/${names.size + 1}.png`));
      files[name] = encodePNG({ width: p.width, height: p.height, data });
    }
    return name;
  };
  const animations = allAnims(p).map((a) => ({
    name: a.name, type: a.type, fps: a.fps, loop: a.loop,
    clips: Object.fromEntries(DIRS.map((d) => [d, a.clips[d].map((f) => ({ art: put(f.cels[layer.id]), mask: mask ? put(f.cels[mask.id]) : null }))])),
  }));
  files['peca.json'] = strToU8(JSON.stringify({
    format: 'spriteforge-piece', version: 1, width: p.width, height: p.height, name: layer.name, opacity: layer.opacity,
    piece: layer.piece, category: p.character!.categories.find((c) => c.id === layer.piece!.category), hasMask: !!mask, animations,
  }, null, 2));
  return zipSync(files, { level: 0 });
}

/** Escreve pixels de camadas em todas as listas de quadros e volta à posição atual. */
function writeAll(p: Project, edit: (anims: Animation[]) => void): Project {
  const anims = allAnims(p).map((a) => ({ ...a, clips: { ...a.clips } }));
  edit(anims);
  return selectFrame(activate(p, anims, p.anim, p.dir), p.frame);
}

const setCel = (a: Animation, dir: Dir, i: number, layerId: string, data: Uint8ClampedArray) => {
  const clip = [...a.clips[dir]];
  while (clip.length <= i) clip.push(newFrame());
  clip[i] = { ...clip[i], cels: { ...clip[i].cels, [layerId]: data } };
  a.clips[dir] = clip;
};

export function importPiece(p: Project, bytes: Uint8Array): { project: Project; error?: string } {
  const invalid = () => new Error('Este arquivo não é uma peça do SpriteForge.');
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw invalid(); }
  if (!files['peca.json']) throw invalid();
  const m = JSON.parse(strFromU8(files['peca.json']));
  if (m.format !== 'spriteforge-piece' || !m.piece?.category || !Array.isArray(m.animations)) throw invalid();
  if (m.width !== p.width || m.height !== p.height) throw new Error(`A peça é ${m.width}×${m.height}; este personagem é ${p.width}×${p.height}.`);

  const cache = new Map<string, Uint8ClampedArray>();
  const read = (name: string) => {
    let data = cache.get(name);
    if (!data) {
      const img = files[name] && decodePNG(files[name]);
      if (!img || img.width !== p.width || img.height !== p.height) throw invalid();
      cache.set(name, (data = img.data));
    }
    return data;
  };

  let character = p.character!;
  if (!character.categories.some((c) => c.id === m.piece.category)) {
    const c = m.category as Category;
    if (!c?.z) throw invalid();
    character = { ...character, categories: [...character.categories, c] };
  }
  const layer: Layer = { ...createLayer(String(m.name), p.width, p.height), visible: false, piece: m.piece, opacity: Number(m.opacity ?? 1) };
  let next = insertLayer({ ...p, character }, layer);
  let mask: Layer | null = null;
  if (m.hasMask) {
    mask = { ...createLayer(`Máscara: ${layer.name}`, p.width, p.height), maskFor: layer.id };
    next = insertLayer(next, mask);
  }

  next = writeAll(next, (anims) => {
    for (const src of m.animations) {
      let a = anims.find((x) => src.type && x.type === src.type && x.name === src.name)
        ?? anims.find((x) => x.name === src.name) ?? anims.find((x) => src.type && x.type === src.type);
      if (!a) {
        if (anims.length >= MAX_ANIMS) continue;
        a = { ...newAnim(String(src.name), Number(src.fps) || 8, src.loop !== false), type: src.type };
        anims.push(a);
      }
      for (const d of DIRS) {
        const list = (src.clips?.[d] ?? []).slice(0, MAX_FRAMES);
        list.forEach((f: { art: string | null; mask: string | null }, i: number) => {
          if (f.art) setCel(a!, d, i, layer.id, read(f.art));
          if (mask && f.mask) setCel(a!, d, i, mask.id, read(f.mask));
        });
      }
    }
  });
  if (!fitsMemory(next, 0)) throw new Error('A peça não cabe na memória deste projeto.');
  const r = equip({ ...next, activeLayerId: layer.id }, layer.id);
  return { project: r.project, error: r.error };
}

/** Folha com 4 linhas (N, S, L, O) preenche a camada na animação atual. */
export function importDirectionSheet(p: Project, layerId: string, img: RawImage): Project {
  const cols = img.width / p.width;
  if (img.height !== p.height * 4 || !Number.isInteger(cols) || cols < 1 || cols > MAX_FRAMES)
    throw new Error(`A folha precisa ter 4 linhas (N, S, L, O) de ${p.width}×${p.height}: altura ${p.height * 4} px e largura múltipla de ${p.width}.`);
  const cells = slice(img, { w: p.width, h: p.height, margin: 0, spacing: 0, skipEmpty: false });
  const order: Dir[] = ['N', 'S', 'L', 'O'];
  return writeAll(p, (anims) => order.forEach((d, row) => {
    for (let i = 0; i < cols; i++) setCel(anims[p.anim], d, i, layerId, cells[row * cols + i]);
  }));
}

/** Copia o quadro atual da camada para todos os quadros desta direção (em uma ou em todas as animações). */
export function spreadFrame(p: Project, layerId: string, everyAnim: boolean): Project {
  const data = p.layers.find((l) => l.id === layerId)!.data;
  return writeAll(p, (anims) => anims.forEach((a, i) => {
    if (!everyAnim && i !== p.anim) return;
    const clip = a.clips[p.dir].length ? a.clips[p.dir] : [newFrame()];
    a.clips[p.dir] = clip.map((f) => ({ ...f, cels: { ...f.cels, [layerId]: data } }));
  }));
}
