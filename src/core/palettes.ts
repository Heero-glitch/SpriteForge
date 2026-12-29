import type { Palette } from './types';

/**
 * Paleta rural PROVISÓRIA (Sul do Brasil): contorno, pele, cabelo, palha,
 * tecidos, couro, vegetação, terra e céu. Ajuste quando a arte do protagonista
 * e o layers_spec.json estiverem definidos.
 */
export const RURAL_PALETTE: Palette = {
  id: 'rural-builtin',
  name: 'Rural do Sul (provisória)',
  colors: [
    '#1E1712', '#3A2A20', '#5A3A26', '#7D5233', '#A0703F', '#C49A5C',
    '#E0C075', '#F2DFA0', '#F6D2B0', '#E3AA83', '#BF7F5E', '#8C5440',
    '#8E2F25', '#C2452F', '#E07A3F', '#2F3E66', '#4A6A9C', '#7FA8C9',
    '#1F3A2A', '#35602F', '#5E8C3A', '#9DB859', '#6B3F2C', '#9A5B3A',
    '#4E4A45', '#8A847A', '#C9C2B4', '#F4EFE4', '#000000', '#FFFFFF',
    '#00000066', '#FFFFFF80',
  ],
};
