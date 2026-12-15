import { channelValues, components } from '../controls.js'
import { invalid, pair, parseGroup } from '../validation.js'

export const neutralCurve = [[0, 0], [1, 1]]

function parseCurve(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 16) invalid('curve.points')
  const parsed = points.map(point => pair(point, [0, 1], 'curve.point'))
  if (parsed[0][0] !== 0 || parsed.at(-1)[0] !== 1 ||
      parsed.some(([x], index) => index > 0 && x <= parsed[index - 1][0])) invalid('curve order')
  return parsed
}

export function buildCurve(points) {
  const lookup = new Uint8Array(256)
  let interval = 0
  for (let i = 0; i < lookup.length; i++) {
    const x = i / 255
    while (interval < points.length - 2 && x > points[interval + 1][0]) interval++
    const [a, y] = points[interval]
    const [b, z] = points[interval + 1]
    lookup[i] = Math.round(255 * (y + (z - y) * (x - a) / (b - a)))
  }
  return lookup
}

export function buildCurveLookup(layer) {
  const pixels = new Uint8Array(256 * 4)
  const curves = [...components.map(channel => buildCurve(layer.curves[channel])), buildCurve(layer.points)]
  for (let i = 0; i < 256; i++) {
    for (let c = 0; c < 4; c++) pixels[i * 4 + c] = curves[c][i]
  }
  return pixels
}

export const curve = {
  label: 'Courbes', icon: 'show_chart', group: 'Réglages', mode: 3,
  defaults: () => ({ points: structuredClone(neutralCurve),
    curves: channelValues({ red: 1, green: 1, blue: 1 }, () => structuredClone(neutralCurve)) }),
  parse: (layer, defaults) => ({
    points: parseCurve(layer.points ?? defaults.points),
    curves: parseGroup(layer.curves, defaults.curves, value => parseCurve(value ?? defaults.points)),
  }),
  lookup: buildCurveLookup,
  shader: `
    float y = dot(rgb, luma);
    vec3 master = clamp(rgb + (lookup(y).a - y), 0.0, 1.0);
    return vec3(lookup(master.r).r, lookup(master.g).g, lookup(master.b).b);
  `,
}
