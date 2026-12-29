/** Cópia de um projeto inteiro em .zip (projeto.json + um PNG por camada e quadro). */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { frameLayers, MAX_FRAMES, newFrame, selectFrame } from './frames';
import { decodePNG, encodePNG } from './png';
import { createLayer, createProject } from './project';
import type { Project } from './types';

export function exportProject(p: Project): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const two = (n: number) => String(n + 1).padStart(2, '0');
  const frames = p.frames.map((_, f) => frameLayers(p, f).map((l, i) => {
    const file = `quadros/${two(f)}/${two(i)}.png`;
    files[file] = encodePNG({ width: p.width, height: p.height, data: l.data });
    return file;
  }));
  files['projeto.json'] = strToU8(JSON.stringify({
    format: 'spriteforge', version: 2, name: p.name, width: p.width, height: p.height,
    grid: p.grid, palette: p.palette, active: p.layers.findIndex((l) => l.id === p.activeLayerId),
    fps: p.fps, loop: p.loop, frame: p.frame,
    layers: p.layers.map((l) => ({ name: l.name, visible: l.visible, locked: l.locked, opacity: l.opacity })),
    frames,
  }, null, 2));
  return zipSync(files, { level: 0 });
}

/** Abre sempre como projeto novo. Aceita cópias da Fase 1 (versão 1). */
export function importProject(bytes: Uint8Array): Project {
  const invalid = () => new Error('Este arquivo não é uma cópia de projeto do SpriteForge.');
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw invalid(); }
  if (!files['projeto.json']) throw invalid();
  const m = JSON.parse(strFromU8(files['projeto.json']));
  if (m.format !== 'spriteforge' || ![1, 2].includes(m.version) || !Array.isArray(m.layers) || !m.layers.length) throw invalid();
  const frameFiles: unknown[][] = m.version === 1 ? [m.layers.map((l: { file: string }) => l.file)] : m.frames;
  if (!Array.isArray(frameFiles) || !frameFiles.length || frameFiles.length > MAX_FRAMES) throw invalid();
  const read = (name: unknown) => {
    const png = files[String(name)];
    if (!png) throw invalid();
    const img = decodePNG(png);
    if (img.width !== m.width || img.height !== m.height) throw invalid();
    return img.data;
  };
  const layers = m.layers.map((l: Record<string, unknown>, i: number) => ({
    ...createLayer(String(l.name), m.width, m.height, read(frameFiles[0][i])),
    visible: l.visible !== false, locked: l.locked === true,
    opacity: Math.max(0, Math.min(1, Number(l.opacity ?? 1))),
  }));
  const frames = frameFiles.map((names, f) =>
    newFrame(f === 0 ? {} : Object.fromEntries(layers.map((l: { id: string }, i: number) => [l.id, read(names[i])]))));
  const base = createProject(String(m.name), m.width, m.height, m.palette);
  const project: Project = {
    ...base, grid: { ...base.grid, ...m.grid }, layers, frames, frame: 0,
    fps: Math.max(1, Math.min(60, Number(m.fps) || 8)), loop: m.loop !== false,
    activeLayerId: (layers[m.active] ?? layers[0]).id,
  };
  return selectFrame(project, Number(m.frame) || 0);
}
