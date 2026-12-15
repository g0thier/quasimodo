import { number } from '../controls.js'

export const posterize = {
  label: 'Isohélie', icon: 'motion_mode', group: 'Réglages', mode: 16, fields: {
    levels: number('Niveaux de couleurs', 2, 255, 4),
  },
  shader: `
    return floor(rgb * (floor(p[0]) - 1.0) + .5) / (floor(p[0]) - 1.0);
  `,
}
