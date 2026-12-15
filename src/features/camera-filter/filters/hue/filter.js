import { number, signed } from '../controls.js'

export const hue = {
  label: 'Teinte / Saturation', icon: 'filter_vintage', group: 'Réglages', mode: 12, fields: {
    hue: number('Teinte', -180, 180), saturation: signed('Saturation'), lightness: signed('Luminosité'),
  }, toggles: { colorize: ['Coloriser', false] },
  shader: `
    float y = dot(rgb, luma);
    vec3 hsv = toHSV(rgb);
    if (p[3] > .5) {
      hsv = vec3(fract(p[0] / 360.0), clamp(.25 + p[1] * .0075, 0.0, 1.0), y);
    } else {
      hsv.x = fract(hsv.x + p[0] / 360.0);
      hsv.y = clamp(hsv.y * (1.0 + p[1] * .01), 0.0, 1.0);
    }
    return mix(fromHSV(hsv), vec3(float(p[2] > 0.0)), abs(p[2]) * .01);
  `,
}
