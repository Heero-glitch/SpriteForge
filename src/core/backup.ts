/** Cópia de um projeto inteiro em .zip (projeto.json + um PNG por camada, quadro, direção e animação). */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { allAnims, DIRS, MAX_ANIMS, selectClip } from './anims';
import { emptyClips, load, MAX_FRAMES, newAnim, newFrame, selectFrame } from './frames';
import { decodePNG, encodePNG } from './png';
import { createLayer, createProject } from './project';
import type { Animation, Dir, Frame, Project } from './types';

export function exportProject(p: Project): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const two = (n: number) => String(n + 1).padStart(2, '0');
  // Imagens repetidas viram um só arquivo; imagens vazias não são gravadas.
  const written = new Map<Uint8ClampedArray, string | null>();
  const animations = allAnims(p).map((a, ai) => ({
    name: a.name, fps: a.fps, loop: a.loop, type: a.type, loopRange: a.loopRange,
    clips: Object.fromEntries(DIRS.map((d) => [d, a.clips[d].map((frame, f) => p.layers.map((l, i) => {
      const data = frame.cels[l.id];
      if (!data) return null;
      let file = written.get(data);
      if (file === undefined) {
        file = data.some((v) => v) ? `quadros/${two(ai)}/${d}/${two(f)}/${two(i)}.png` : null;
        if (file) files[file] = encodePNG({ width: p.width, height: p.height, data });
        written.set(data, file);
      }
      return file;
    }))])),
  }));
  files['projeto.json'] = strToU8(JSON.stringify({
    format: 'spriteforge', version: 4, name: p.name, width: p.width, height: p.height,
    grid: p.grid, palette: p.palette, active: p.layers.findIndex((l) => l.id === p.activeLayerId),
    anim: p.anim, dir: p.dir, frame: p.frame,
    layers: p.layers.map((l) => ({
      name: l.name, visible: l.visible, locked: l.locked, opacity: l.opacity, piece: l.piece,
      maskFor: l.maskFor ? p.layers.findIndex((x) => x.id === l.maskFor) : undefined,
    })),
    // As combinações referem-se às peças pela posição na lista de camadas.
    character: p.character && {
      ...p.character, outfitLog: [],
      outfits: p.character.outfits.map((o) => ({ ...o, pieces: o.pieces.map((id) => p.layers.findIndex((l) => l.id === id)).filter((i) => i >= 0) })),
    },
    animations,
  }, null, 2));
  return zipSync(files, { level: 0 });
}

interface Stored { type?: string; loopRange?: [number, number]; name: string; fps: number; loop: boolean; clips: Partial<Record<Dir, unknown[][]>> }

/** Abre sempre como projeto novo. Aceita cópias das fases anteriores (versões 1 e 2). */
export function importProject(bytes: Uint8Array): Project {
  const invalid = () => new Error('Este arquivo não é uma cópia de projeto do SpriteForge.');
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw invalid(); }
  if (!files['projeto.json']) throw invalid();
  const m = JSON.parse(strFromU8(files['projeto.json']));
  if (m.format !== 'spriteforge' || ![1, 2, 3, 4].includes(m.version) || !Array.isArray(m.layers) || !m.layers.length) throw invalid();

  const stored: Stored[] = m.version >= 3 ? m.animations : [{
    name: 'Animação 1', fps: m.fps, loop: m.loop,
    clips: { S: m.version === 1 ? [m.layers.map((l: { file: string }) => l.file)] : m.frames },
  }];
  if (!Array.isArray(stored) || !stored.length || stored.length > MAX_ANIMS) throw invalid();

  const layers = m.layers.map((l: Record<string, unknown>) => ({
    ...createLayer(String(l.name), m.width, m.height),
    visible: l.visible !== false, locked: l.locked === true,
    opacity: Math.max(0, Math.min(1, Number(l.opacity ?? 1))),
    ...(l.piece ? { piece: l.piece } : {}),
  }));
  m.layers.forEach((l: { maskFor?: number }, i: number) => { if (layers[l.maskFor ?? -1]) layers[i].maskFor = layers[l.maskFor!].id; });
  const empty = new Uint8ClampedArray(m.width * m.height * 4);
  const loaded = new Map<string, Uint8ClampedArray>();
  const read = (name: unknown) => {
    if (name === null && m.version >= 4) return empty;
    const cached = loaded.get(String(name));
    if (cached) return cached;
    const png = files[String(name)];
    if (!png) throw invalid();
    const img = decodePNG(png);
    if (img.width !== m.width || img.height !== m.height) throw invalid();
    loaded.set(String(name), img.data);
    return img.data;
  };
  const clip = (list: unknown): Frame[] => {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > MAX_FRAMES) throw invalid();
    return list.map((names) => newFrame(Object.fromEntries(layers.map((l: { id: string }, i: number) => [l.id, read(names[i])]))));
  };
  const anims: Animation[] = stored.map((a) => ({
    ...newAnim(String(a.name), Math.max(1, Math.min(60, Number(a.fps) || 8)), a.loop !== false),
    type: a.type, loopRange: a.loopRange,
    clips: Object.assign(emptyClips(), Object.fromEntries(DIRS.map((d) => [d, clip(a.clips?.[d])]))),
  }));

  // A primeira direção com quadros vira a lista em edição; depois segue para a salva no arquivo.
  const first = DIRS.find((d) => anims[0].clips[d].length) ?? 'S';
  const frames = anims[0].clips[first].length ? anims[0].clips[first] : [newFrame()];
  anims[0] = { ...anims[0], clips: { ...anims[0].clips, [first]: [] } };
  const base = createProject(String(m.name), m.width, m.height, m.palette);
  if (m.character) {
    base.character = {
      ...m.character,
      outfits: m.character.outfits.map((o: { pieces: number[] }) => ({ ...o, pieces: o.pieces.map((i) => layers[i]?.id).filter(Boolean) })),
    };
  }
  let project: Project = load({
    ...base, grid: { ...base.grid, ...m.grid }, layers, anims, anim: 0, dir: first,
    fps: anims[0].fps, loop: anims[0].loop, activeLayerId: (layers[m.active] ?? layers[0]).id,
  }, frames, 0);
  if (m.version >= 3 && DIRS.includes(m.dir)) project = selectClip(project, Number(m.anim) || 0, m.dir);
  return selectFrame(project, Number(m.frame) || 0);
}
