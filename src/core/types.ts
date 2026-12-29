/** Cor RGBA com componentes 0-255 (alfa não pré-multiplicado). */
export type RGBA = [number, number, number, number];

/** Retângulo em pixels do sprite. */
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Camada imutável: toda edição cria um novo objeto e um novo buffer.
 * É isso que torna desfazer/refazer barato (camadas intactas são compartilhadas).
 */
export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  data: Uint8ClampedArray; // largura * altura * 4
  piece?: Piece; // roupa ou parte do corpo (projetos de personagem)
  maskFor?: string; // id do chapéu cujo cabelo esta camada esconde
}

export interface Piece {
  category: string;
  kind?: string; // id do item na especificação (ex.: hat_gaucho)
  tags?: string[]; // 'poncho'
  demo?: boolean; // arte de exemplo
}

export interface Category {
  id: string;
  label: string;
  z: Record<Dir, number | null>; // null = não aparece nessa direção
  multiple: boolean; // permite vestir várias peças ao mesmo tempo
}

export interface Character {
  categories: Category[];
  showBackpackWithPoncho: boolean;
  outfits: { id: string; name: string; pieces: string[] }[];
  outfitLog: string[][]; // combinações anteriores, para desfazer a troca
}

/** Pixels guardados de um quadro, por id de camada (vazio no quadro atual). */
export interface Frame { id: string; cels: Record<string, Uint8ClampedArray> }

/** N = costas, S = frente, L = direita, O = esquerda. */
export type Dir = 'N' | 'S' | 'L' | 'O';

/**
 * Uma ação do personagem (parado, andar…) com quadros para cada direção.
 * Os quadros da animação e direção em edição ficam em `Project.frames`
 * (a lista correspondente em `clips` fica vazia).
 */
export interface Animation {
  id: string; name: string; fps: number; loop: boolean; clips: Record<Dir, Frame[]>;
  type?: string; // idle, walk, run… (da especificação)
  loopRange?: [number, number]; // trecho repetido (loop parcial), a partir de 0
}

export interface GridSettings { visible: boolean; w: number; h: number; color: string }

export interface Project {
  version: 3;
  id: string;
  name: string;
  width: number;
  height: number;
  layers: Layer[]; // índice 0 = camada de baixo
  activeLayerId: string;
  anims: Animation[];
  anim: number; // animação em edição
  dir: Dir; // direção em edição
  frames: Frame[]; // quadros da animação e direção em edição
  frame: number; // índice do quadro em edição
  fps: number;
  loop: boolean;
  character?: Character;
  palette: string[]; // hex #RRGGBB ou #RRGGBBAA
  grid: GridSettings;
  createdAt: number;
  updatedAt: number;
}

export interface Palette { id: string; name: string; colors: string[] }

export type ToolId =
  | 'pencil' | 'eraser' | 'fill' | 'picker' | 'line'
  | 'rect' | 'rectFill' | 'select' | 'move' | 'pan';

export interface ToolOptions {
  size: number;
  blend: boolean; // true: mistura o alfa; false: substitui o pixel
  contiguous: boolean;
  pickAll: boolean; // conta-gotas lê a imagem composta
}
