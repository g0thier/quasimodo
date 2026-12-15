import { channelValues, numericDefaults, signed } from '../controls.js'
import { parseGroup, parseNumbers } from '../validation.js'

export const toneRanges = { shadows: 'Tons foncés', midtones: 'Tons moyens', highlights: 'Tons clairs' }
export const balanceControls = {
  cyanRed: signed('Cyan ↔ Rouge'), magentaGreen: signed('Magenta ↔ Vert'), yellowBlue: signed('Jaune ↔ Bleu'),
}

export const balance = {
  label: 'Balance des couleurs', icon: 'looks', group: 'Réglages', mode: 13,
  defaults: () => ({ ranges: channelValues(toneRanges, () => numericDefaults(balanceControls)) }),
  parse: layer => ({ ranges: parseGroup(layer.ranges, toneRanges, value => parseNumbers(value, balanceControls, 'balance')) }),
  parameters: layer => Object.values(layer.ranges).flatMap(range => Object.values(range)),
  shader: `
    float y = dot(rgb, luma);
    float low = 1.0 - smoothstep(.12, .50, y);
    float high = smoothstep(.50, .88, y);
    return rgb + .0028 * (vec3(p[0], p[1], p[2]) * low
      + vec3(p[3], p[4], p[5]) * (1.0 - low - high) + vec3(p[6], p[7], p[8]) * high);
  `,
}
