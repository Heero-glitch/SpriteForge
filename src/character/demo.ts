/**
 * Arte de EXEMPLO, simples e estática, só para demonstrar as combinações.
 * Não é a arte final do protagonista. Posições seguem as guias anatômicas
 * e as cores partem da paleta da especificação.
 */
import { createBuffer, type Buf } from '../core/raster';
import type { Dir, Piece } from '../core/types';
import { HEIGHT, spec, WIDTH } from './spec';

export interface DemoPiece { name: string; piece: Piece; art: Record<Dir, Buf>; worn: boolean }

const c = spec.palette_base;
const INK = c.outline_external, SKIN = c.skin.base, SKIN_D = c.skin.shadow, LEATHER = c.leather_brown.base,
  LEATHER_D = c.leather_brown.shadow, LEATHER_L = c.leather_brown.highlight, WHITE = c.shirt_white.base, WHITE_D = c.shirt_white.shadow,
  BEIGE = c.bombacha_beige.base, BEIGE_D = c.bombacha_beige.shadow, BEIGE_L = c.bombacha_beige.highlight,
  RED = c.scarf_red.base, RED_D = c.scarf_red.shadow;

type Rect = [string, number, number, number, number]; // cor, x0, y0, x1, y1 (inclusivos)

function paint(rects: Rect[]): Buf {
  const b = createBuffer(WIDTH, HEIGHT);
  for (const [hex, x0, y0, x1, y1] of rects) {
    const rgba = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(hex.length > 7 ? parseInt(hex.slice(7), 16) : 255);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(rgba, (y * WIDTH + x) * 4);
  }
  return b;
}

const flip = (r: Rect[]): Rect[] => r.map(([c, x0, y0, x1, y1]) => [c, WIDTH - 1 - x1, y0, WIDTH - 1 - x0, y1]);

// Camisas terminam na linha 38 (por dentro da calça): na especificação o cinto (35) fica abaixo da camisa (40).

/** Frente, costas e perfil direito; o esquerdo é o espelho. */
function art(S: Rect[], N: Rect[] = S, L: Rect[] = S): Record<Dir, Buf> {
  return { S: paint(S), N: paint(N), L: paint(L), O: paint(flip(L)) };
}

const hat = (main: string, band: string, brim: number, top: number): Record<Dir, Buf> => art(
  [[main, 18, top, 29, 16], [band, 18, 15, 29, 16], [main, 24 - brim, 17, 23 + brim, 18], [INK, 24 - brim, 19, 23 + brim, 19]],
  undefined,
  [[main, 19, top, 29, 16], [band, 19, 15, 29, 16], [main, 25 - brim, 17, 23 + brim, 18], [INK, 25 - brim, 19, 23 + brim, 19]]);

const shirt = (main: string, shade: string, sleeve: number, stripes = false): Record<Dir, Buf> => {
  const front: Rect[] = [[main, 18, 31, 29, 38], [shade, 18, 37, 29, 38], [main, 15, 31, 17, sleeve], [main, 30, 31, 32, sleeve]];
  if (stripes) front.push([shade, 21, 31, 21, 42], [shade, 26, 31, 26, 42], [shade, 18, 35, 29, 35]);
  const side: Rect[] = [[main, 20, 31, 27, 38], [shade, 20, 37, 27, 38], [shade, 22, 32, 25, sleeve]];
  if (stripes) side.push([main, 23, 32, 23, sleeve], [shade, 20, 35, 27, 35]);
  return art(front, front, side);
};

const coat = (main: string, shade: string, sleeves: boolean): Record<Dir, Buf> => {
  const arms: Rect[] = sleeves ? [[main, 15, 31, 17, 40], [main, 30, 31, 32, 40]] : [];
  return art(
    [[main, 18, 31, 21, 43], [main, 26, 31, 29, 43], [shade, 21, 31, 21, 43], [shade, 26, 31, 26, 43], ...arms],
    [[main, 18, 31, 29, 43], [shade, 23, 33, 24, 43], ...arms],
    [[main, 20, 31, 27, 43], [shade, 20, 41, 27, 43], ...(sleeves ? [[shade, 22, 32, 25, 40] as Rect] : [])]);
};

const bombacha = (main: string, shade: string, light: string) => art(
  [[main, 18, 39, 29, 45], [main, 16, 46, 22, 50], [main, 25, 46, 31, 50], [shade, 18, 51, 21, 52], [shade, 26, 51, 29, 52], [light, 18, 47, 18, 49], [light, 29, 47, 29, 49]],
  undefined,
  [[main, 20, 39, 27, 45], [main, 19, 46, 29, 50], [shade, 21, 51, 27, 52], [light, 20, 47, 20, 49]]);

const boots = (main: string, shade: string, top: number) => art(
  [[main, 18, top, 22, 56], [main, 25, top, 29, 56], [shade, 17, 57, 22, 58], [shade, 25, 57, 30, 58]],
  undefined,
  [[main, 21, top, 26, 56], [shade, 21, 57, 29, 58]]);

const scarf = (main: string, shade: string, long: boolean) => art(
  [[main, 19, 28, 28, 30], [shade, 22, 31, 25, long ? 39 : 34]],
  [[main, 19, 28, 28, 30], [shade, 20, 31, 27, long ? 33 : 32]],
  [[main, 20, 28, 27, 30], [shade, 25, 31, 27, long ? 38 : 33]]);

export function demoPieces(): DemoPiece[] {
  const list: DemoPiece[] = [];
  const add = (category: string, kind: string, label: string, pictures: Record<Dir, Buf>, worn = false, tags?: string[]) =>
    list.push({ name: `${label} (exemplo)`, worn, art: pictures, piece: { category, kind, demo: true, ...(tags && { tags }) } });

  add('shadow', 'shadow', 'Sombra', art([['#00000055', 15, 57, 32, 59]]), true);
  add('body', 'body', 'Corpo', art(
    [[SKIN, 18, 31, 29, 44], [SKIN, 15, 31, 17, 44], [SKIN, 30, 31, 32, 44], [SKIN, 19, 45, 22, 57], [SKIN, 25, 45, 28, 57], [SKIN_D, 22, 27, 25, 30]],
    undefined,
    [[SKIN, 21, 31, 26, 52], [SKIN_D, 23, 32, 24, 44], [SKIN, 21, 53, 26, 57], [SKIN_D, 22, 27, 25, 30]]), true);
  add('head', 'head', 'Cabeça', art(
    [[SKIN, 19, 17, 28, 26], [SKIN_D, 19, 25, 28, 26], [SKIN, 18, 21, 29, 23]],
    undefined,
    [[SKIN, 20, 17, 28, 26], [SKIN_D, 20, 25, 28, 26], [SKIN, 29, 22, 29, 23]]), true);
  add('face', 'face', 'Rosto', art([[INK, 21, 21, 21, 22], [INK, 26, 21, 26, 22], [SKIN_D, 23, 24, 24, 24]], undefined, [[INK, 26, 21, 26, 22], [SKIN_D, 27, 24, 28, 24]]), true);
  add('hair', 'hair_short', 'Cabelo curto', art(
    [[LEATHER_D, 19, 13, 28, 18], [LEATHER_D, 18, 17, 18, 21], [LEATHER_D, 29, 17, 29, 21]],
    [[LEATHER_D, 19, 13, 28, 18], [LEATHER_D, 18, 17, 29, 25]],
    [[LEATHER_D, 20, 13, 28, 18], [LEATHER_D, 19, 17, 23, 24]]), true);
  add('hair', 'hair_long', 'Cabelo longo', art(
    [[LEATHER, 19, 13, 28, 18], [LEATHER, 17, 17, 18, 33], [LEATHER, 29, 17, 30, 33]],
    [[LEATHER, 19, 13, 28, 18], [LEATHER, 17, 17, 30, 34]],
    [[LEATHER, 20, 13, 28, 18], [LEATHER, 18, 17, 22, 34]]));
  add('glasses', 'glasses', 'Óculos', art([[INK, 20, 20, 22, 20], [INK, 25, 20, 27, 20], [INK, 20, 23, 22, 23], [INK, 25, 23, 27, 23], [INK, 23, 21, 24, 21]], undefined, [[INK, 25, 20, 27, 20], [INK, 25, 23, 27, 23], [INK, 21, 21, 24, 21]]));

  add('shirts', 'shirt_light', 'Camisa leve', shirt(WHITE, WHITE_D, 41), true);
  add('shirts', 'shirt_plaid', 'Camisa xadrez', shirt(RED, RED_D, 41, true));
  add('shirts', 'shirt_short_sleeve', 'Camisa de manga curta', shirt('#6E8FB5', '#4A6A8C', 36));
  add('shirts', 'tshirt_basic', 'Camiseta básica', shirt('#5F8A4A', '#3F6232', 35));
  add('pants', 'bombacha_classic', 'Bombacha', bombacha(BEIGE, BEIGE_D, BEIGE_L), true);
  add('pants', 'bombacha_light', 'Bombacha leve', bombacha(BEIGE_L, BEIGE, WHITE));
  add('boots', 'boots_camp', 'Botas campeiras', boots(LEATHER, LEATHER_D, 50), true);
  add('boots', 'boots_winter', 'Botas de inverno', boots(LEATHER_D, INK, 49));
  add('boots', 'footwear_light', 'Calçado leve', boots(LEATHER_L, LEATHER, 55));
  add('belts', 'belt_simple', 'Cinto simples', art([[LEATHER_D, 18, 41, 29, 42], [BEIGE_L, 23, 41, 24, 42]], [[LEATHER_D, 18, 41, 29, 42]], [[LEATHER_D, 20, 41, 27, 42]]), true);
  add('belts', 'belt_guaiaca', 'Guaiaca', art(
    [[LEATHER_L, 18, 39, 29, 42], [LEATHER_D, 19, 40, 21, 42], [LEATHER_D, 26, 40, 28, 42], [WHITE_D, 23, 40, 24, 41]],
    [[LEATHER_L, 18, 39, 29, 42], [LEATHER_D, 18, 42, 29, 42]],
    [[LEATHER_L, 20, 39, 27, 42], [LEATHER_D, 23, 40, 26, 42]]));
  add('scarves', 'scarf_gaucho', 'Lenço gaúcho', scarf(RED, RED_D, false), true);
  add('scarves', 'scarf_winter', 'Cachecol de inverno', scarf('#3E6E78', '#284A52', true));

  add('coats_or_ponchos', 'poncho_gaucho', 'Poncho gaúcho', art(
    [[RED_D, 17, 29, 30, 33], [RED_D, 14, 34, 33, 41], [RED_D, 12, 42, 35, 47], [BEIGE, 12, 44, 35, 44], [INK, 23, 29, 24, 32]],
    [[RED_D, 17, 29, 30, 33], [RED_D, 14, 34, 33, 41], [RED_D, 12, 42, 35, 47], [BEIGE, 12, 44, 35, 44]],
    [[RED_D, 19, 29, 28, 33], [RED_D, 18, 34, 29, 41], [RED_D, 17, 42, 30, 47], [BEIGE, 17, 44, 30, 44]]), false, ['poncho']);
  add('coats_or_ponchos', 'coat_wool', 'Casaco de lã', coat('#4C4A55', '#33313B', true));
  add('coats_or_ponchos', 'jacket_light', 'Jaqueta leve', coat('#7A8C6A', '#56664A', true));
  add('coats_or_ponchos', 'vest_work', 'Colete de trabalho', coat(LEATHER, LEATHER_D, false));
  add('coats_or_ponchos', 'vest_spring', 'Colete de primavera', coat('#8FAF6B', '#668048', false));
  add('aprons', 'apron_work', 'Avental de trabalho', art(
    [[WHITE_D, 21, 34, 26, 40], [WHITE_D, 19, 41, 28, 51], [LEATHER_D, 20, 31, 20, 33], [LEATHER_D, 27, 31, 27, 33]],
    [[LEATHER_D, 20, 31, 20, 40], [LEATHER_D, 27, 31, 27, 40], [LEATHER_D, 18, 41, 29, 41]],
    [[WHITE_D, 27, 34, 28, 40], [WHITE_D, 26, 41, 29, 51], [LEATHER_D, 20, 41, 27, 41]]));
  add('backpacks', 'backpack', 'Mochila', art(
    [[LEATHER_D, 14, 32, 33, 40]],
    [[LEATHER, 17, 31, 30, 42], [LEATHER_D, 19, 37, 28, 41]],
    [[LEATHER, 14, 32, 20, 42], [LEATHER_D, 14, 38, 18, 41]]));
  add('gloves', 'gloves_winter', 'Luvas de inverno', art(
    [['#3A3440', 15, 42, 17, 45], ['#3A3440', 30, 42, 32, 45]], undefined, [['#3A3440', 22, 41, 25, 44]]));

  add('hats', 'hat_gaucho', 'Chapéu gaúcho', hat(LEATHER_D, RED, 10, 9), true);
  add('hats', 'hat_straw', 'Chapéu de palha', hat('#E0C075', LEATHER, 11, 10));
  add('hats', 'hat_spring', 'Chapéu de primavera', hat(BEIGE_L, '#5F8A4A', 9, 10));
  add('hats', 'cap', 'Boné', art(
    [['#3D5F8C', 19, 11, 28, 17], [INK, 19, 18, 28, 18]], [['#3D5F8C', 19, 11, 28, 18]], [['#3D5F8C', 19, 11, 28, 17], ['#2B4466', 29, 16, 33, 17]]));
  add('hats', 'beanie_wool', 'Touca de lã', art(
    [[RED, 19, 11, 28, 16], [RED_D, 18, 17, 29, 18], [WHITE, 22, 8, 25, 10]]));
  add('tool', 'hoe', 'Enxada', art(
    [[LEATHER_L, 34, 26, 35, 57], ['#8A847A', 31, 24, 38, 26]],
    [[LEATHER_L, 12, 26, 13, 57], ['#8A847A', 9, 24, 16, 26]],
    [[LEATHER_L, 30, 24, 31, 56], ['#8A847A', 30, 22, 36, 24]]));
  return list;
}
