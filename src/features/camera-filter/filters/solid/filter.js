import { parseRGB } from '../validation.js'

export const solid = {
  label: 'Couleur unie', icon: 'format_paint', group: 'Remplissage', mode: 5,
  defaults: () => ({ rgb: [128, 128, 128] }),
  parse: (layer, defaults) => ({ rgb: parseRGB(layer.rgb ?? defaults.rgb) }),
  parameters: layer => layer.rgb.map(channel => channel / 255),
  shader: `
    return vec3(p[0], p[1], p[2]);
  `,
}
