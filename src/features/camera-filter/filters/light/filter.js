import { number, signed } from '../controls.js'

export const light = {
  label: 'Lumière', icon: 'brightness_6', group: 'Réglages', mode: 8, fields: {
    exposure: number('Exposition', -5, 5, 0, 0.01), contrast: signed('Contraste'), highlights: signed('Tons clairs'),
    shadows: signed('Tons foncés'), whites: signed('Blancs'), blacks: signed('Noirs'),
  },
  shader: `
    vec3 exposed = rgb * exp2(p[0] / 2.2);
    float tone = dot(clamp(exposed, 0.0, 1.0), luma);
    float contrast = (tone - .5) * p[1] * .009;
    float highlights = smoothstep(.32, .92, tone) * p[2] * .0029;
    float shadows = (1.0 - smoothstep(.04, .65, tone)) * p[3] * .0029;
    float whites = smoothstep(.65, 1.0, tone) * p[4] * .0033;
    float blacks = (1.0 - smoothstep(0.0, .33, tone)) * p[5] * .0030;
    return exposed + vec3(contrast + highlights + shadows + whites + blacks);
  `,
}
