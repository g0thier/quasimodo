import { number } from '../controls.js'

export const exposure = {
  label: 'Exposition', icon: 'exposure', group: 'Réglages', mode: 11, fields: {
    exposure: number('Exposition', -20, 20, 0, 0.01),
    offset: number('Décalage', -0.5, 0.5, 0, 0.0001), gamma: number('Correction gamma', 0.01, 9.99, 1, 0.01),
  },
  shader: `
    vec3 linear = pow(rgb, vec3(2.2)) * exp2(p[0]) + p[1];
    return pow(clamp(linear, 0.0, 1.0), vec3(1.0 / (2.2 * p[2])));
  `,
}
