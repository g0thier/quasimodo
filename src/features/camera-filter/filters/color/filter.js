import { signed } from '../controls.js'

export const color = {
  label: 'Couleur et vibrance', icon: 'details', group: 'Réglages', mode: 4, fields: {
    temperature: signed('Température'), tint: signed('Teinte'), vibrance: signed('Vibrance'), saturation: signed('Saturation'),
  }, toggles: { shadows: ['Privilégier les ombres', false] },
  shader: `
    float y = dot(rgb, luma);
    vec3 drift = p[0] * vec3(.0013, .00028, -.0013) + p[1] * vec3(.00085, -.001, .00085);
    vec3 tinted = rgb + drift * mix(1.0, 1.0 - smoothstep(.16, .7, y), p[4]);
    float saturation = toHSV(clamp(tinted, 0.0, 1.0)).y;
    return mix(vec3(dot(tinted, luma)), tinted, max(0.0, 1.0 + p[3] * .01 + p[2] * .012 * (1.0 - saturation)));
  `,
}
