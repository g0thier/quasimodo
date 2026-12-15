import { number } from '../controls.js'

export const monochrome = {
  label: 'Noir et blanc', icon: 'filter_b_and_w', group: 'Réglages', mode: 14, fields: {
    red: number('Rouges', -200, 300, 40), yellow: number('Jaunes', -200, 300, 60), green: number('Verts', -200, 300, 40),
    cyan: number('Cyans', -200, 300, 60), blue: number('Bleus', -200, 300, 20), magenta: number('Magentas', -200, 300, 80),
  }, toggles: { tint: ['Teinte', false] },
  shader: `
    float y = dot(rgb, luma);
    vec3 hsv = toHSV(rgb);
    float hue = hsv.x * 6.0;
    int sector = int(floor(hue)) % 6;
    float weight = mix(p[sector], p[(sector + 1) % 6], fract(hue)) * .01;
    float shade = clamp(mix(y, hsv.z * weight, hsv.y), 0.0, 1.0);
    return p[6] > .5 ? vec3(shade * 1.15, shade * 1.01, shade * .85) : vec3(shade);
  `,
}
