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
}

/** Pixels guardados de um quadro, por id de camada (vazio no quadro atual). */
export interface Frame { id: string; cels: Record<string, Uint8ClampedArray> }

export interface GridSettings { visible: boolean; w: number; h: number; color: string }

export interface Project {
  version: 2;
  id: string;
  name: string;
  width: number;
  height: number;
  layers: Layer[]; // índice 0 = camada de baixo
  activeLayerId: string;
  frames: Frame[];
  frame: number; // índice do quadro em edição
  fps: number;
  loop: boolean;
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
