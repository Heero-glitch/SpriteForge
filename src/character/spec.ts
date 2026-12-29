/**
 * Especificação do protagonista. Usa a versão derivada (spec/layers_spec.derived.json);
 * o arquivo original do autor fica intacto em spec/layers_spec.json.
 */
import spec from '../../spec/layers_spec.derived.json';
import type { Category, Dir, Palette } from '../core/types';

export { spec };

export const SPEC_DIRS: Record<Dir, 'north' | 'south' | 'east' | 'west'> = { N: 'north', S: 'south', L: 'east', O: 'west' };
export const WIDTH = spec.canvas.frame_width;
export const HEIGHT = spec.canvas.frame_height;
export const PIVOT = spec.canvas.pivot;

const LABELS: Record<string, string> = {
  shadow: 'Sombra', body: 'Corpo', boots: 'Calçados', pants: 'Calças', belts: 'Cintos', shirts: 'Camisas', head: 'Cabeça',
  face: 'Rosto', hair: 'Cabelos', scarves: 'Lenços', coats_or_ponchos: 'Casacos e ponchos', backpacks: 'Mochilas',
  gloves: 'Luvas', hats: 'Chapéus', glasses: 'Óculos', tool: 'Ferramentas', aprons: 'Aventais',
};

type Z = Record<string, number | null>;
export const CATEGORIES: Category[] = Object.entries(spec.layers_z_index as Record<string, Z>).map(([id, z]) => ({
  id, label: LABELS[id] ?? id, multiple: false, z: { N: z.north, S: z.south, L: z.east, O: z.west },
}));

export const GUIDE_LABELS: Record<string, string> = {
  top_margin: 'Margem superior', hat_and_hair_top: 'Chapéu e topo do cabelo', head_and_face: 'Cabeça e rosto', eyes_row: 'Olhos',
  neck_and_scarf: 'Pescoço e lenço', torso_and_shirt: 'Tronco e camisa', belt_and_guaiaca: 'Cinto e guaiaca',
  pants_or_bombacha: 'Calça ou bombacha', boots: 'Botas', bottom_margin: 'Margem inferior',
};
export const GUIDES = Object.entries(spec.anatomical_guides_y as Record<string, number[]>)
  .map(([id, [from, to]]) => ({ id, label: GUIDE_LABELS[id] ?? id, from, to }));

export const SEASONS = { winter: 'Inverno', autumn: 'Outono', spring: 'Primavera', summer: 'Verão' } as const;
export type Season = keyof typeof SEASONS;

interface SeasonRule { temp_c_max?: number; temp_c_min?: number; temp_c_range?: number[]; recommended: string[] }
export const seasonRule = (s: Season): SeasonRule => spec.seasonal_temperature_rules[s];

/** Estações compatíveis com a temperatura (as faixas do arquivo se sobrepõem). */
export function seasonsFor(temp: number): Season[] {
  return (Object.keys(SEASONS) as Season[]).filter((s) => {
    const r = seasonRule(s);
    if (r.temp_c_range) return temp >= r.temp_c_range[0] && temp <= r.temp_c_range[1];
    return r.temp_c_max !== undefined ? temp <= r.temp_c_max : temp >= r.temp_c_min!;
  });
}

export const ANIM_TYPES: Record<string, string> = {
  idle: 'Parado', walk: 'Andar', run: 'Correr', tools: 'Ferramenta', interactions: 'Interação', combat: 'Combate',
};

interface AnimRule { frames_per_dir?: number | number[]; frames?: number[]; fps: number[]; loop: boolean | string }
export function animRule(type: string) {
  const r = (spec.animations as Record<string, AnimRule>)[type];
  if (!r) return null;
  const f = r.frames_per_dir ?? r.frames!;
  return { frames: (Array.isArray(f) ? f : [f, f]) as number[], fps: r.fps, loop: r.loop };
}

export const PROTAGONIST_PALETTE: Palette = {
  id: 'protagonist-builtin',
  name: 'Protagonista (layers_spec)',
  colors: Object.values(spec.palette_base as Record<string, string | Record<string, string>>)
    .flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))),
};
