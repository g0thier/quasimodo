import { signed } from '../controls.js'

export const clarity = {
  label: 'Clarté et correction du voile', icon: 'ev_shadow', group: 'Réglages', mode: 9, fields: {
    clarity: signed('Clarté'), dehaze: signed('Correction du voile'),
  },
  shader: `
    float y = dot(rgb, luma);
    vec2 offset = max(vec2(1.0), resolution.y * .006) / resolution;
    vec3 neighbors = (texture(original, uv + vec2(offset.x, 0.0)).rgb +
      texture(original, uv - vec2(offset.x, 0.0)).rgb +
      texture(original, uv + vec2(0.0, offset.y)).rgb +
      texture(original, uv - vec2(0.0, offset.y)).rgb) * .25;
    float midtone = 4.0 * y * (1.0 - y);
    vec3 clear = rgb + vec3((y - dot(neighbors, luma)) * p[0] * .018 * midtone);
    return clear + p[1] * .006 * (clear - vec3(.68)) + p[1] * .0025 * (rgb - vec3(y));
  `,
}
