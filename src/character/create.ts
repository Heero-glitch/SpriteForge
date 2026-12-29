/** Novo personagem (ou conversão de um sprite 48x64) seguindo a especificação. */
import { newAnim, newFrame } from '../core/frames';
import { createLayer, createProject } from '../core/project';
import type { Animation, Character, Layer, Project } from '../core/types';
import { demoPieces } from './demo';
import { ANIM_TYPES, animRule, CATEGORIES, HEIGHT, PROTAGONIST_PALETTE, WIDTH } from './spec';

export const newCharacterData = (): Character =>
  ({ categories: CATEGORIES.map((c) => ({ ...c, z: { ...c.z } })), showBackpackWithPoncho: false, outfits: [], outfitLog: [] });

export const canBeCharacter = (p: Project) => !p.character && p.width === WIDTH && p.height === HEIGHT;

export const toCharacter = (p: Project): Project => (canBeCharacter(p) ? { ...p, character: newCharacterData() } : p);

export function createCharacter(name: string, demo = true): Project {
  const base = createProject(name, WIDTH, HEIGHT, PROTAGONIST_PALETTE.colors);
  const art = demo ? demoPieces() : [];
  const layers: Layer[] = art.length
    ? art.map((a) => ({ ...createLayer(a.name, WIDTH, HEIGHT, a.art.S), visible: a.worn, piece: a.piece }))
    : [{ ...createLayer('Corpo', WIDTH, HEIGHT), piece: { category: 'body' } }];

  // Modelos de animação da especificação, com o mínimo de quadros e de FPS.
  const anims: Animation[] = Object.entries(ANIM_TYPES).map(([type, label]) => {
    const rule = animRule(type)!;
    const anim: Animation = { ...newAnim(label, rule.fps[0], rule.loop !== false), type };
    const frames = (dir: 'N' | 'S' | 'L' | 'O') => Array.from({ length: rule.frames[0] }, () =>
      newFrame(art.length ? Object.fromEntries(layers.map((l, i) => [l.id, art[i].art[dir]])) : {}));
    return { ...anim, clips: { N: frames('N'), S: frames('S'), L: frames('L'), O: frames('O') } };
  });
  const [first, ...rest] = anims[0].clips.S;
  anims[0].clips.S = [];
  return {
    ...base, character: newCharacterData(), layers, activeLayerId: (layers.find((l) => l.piece!.category === 'body') ?? layers[0]).id,
    anims, anim: 0, dir: 'S', frames: [{ ...first, cels: {} }, ...rest], frame: 0, fps: anims[0].fps, loop: anims[0].loop,
  };
}

/** Avisos quando quadros ou FPS saem das faixas da especificação. */
export function specWarnings(a: Animation, fps: number, counts: Record<string, number>): string[] {
  const rule = a.type ? animRule(a.type) : null;
  if (!rule) return [];
  const range = ([min, max]: number[]) => (min === max ? `${min}` : `${min} a ${max}`);
  const out: string[] = [];
  if (fps < rule.fps[0] || fps > rule.fps[1]) out.push(`FPS ${fps} fora da especificação (${range(rule.fps)}).`);
  const wrong = Object.entries(counts).filter(([, n]) => n && (n < rule.frames[0] || n > rule.frames[1]));
  if (wrong.length) out.push(`Quadros por direção devem ser ${range(rule.frames)}: ${wrong.map(([d, n]) => `${d} tem ${n}`).join(', ')}.`);
  return out;
}
