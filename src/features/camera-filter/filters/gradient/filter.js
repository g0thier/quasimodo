import { transformPoint } from '../../geometry.js'
import { invalid, number, pair, parseRGB } from '../validation.js'

const defaultStops = [
  { position: 0, color: [27, 30, 52], opacity: 1 },
  { position: 1, color: [200, 178, 254], opacity: 1 },
]

const clamp = value => Math.max(0, Math.min(1, value))

export function buildGradientLookup(layer) {
  const pixels = new Uint8Array(256 * 4)
  let next = 1
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    while (next < layer.stops.length - 1 && layer.stops[next].position <= t) next++
    const a = layer.stops[next - 1]
    const b = layer.stops[next]
    const blend = a.position === b.position ? Number(t >= b.position) : clamp((t - a.position) / (b.position - a.position))
    for (let c = 0; c < 3; c++) pixels[i * 4 + c] = Math.round(a.color[c] * (1 - blend) + b.color[c] * blend)
    pixels[i * 4 + 3] = Math.round(255 * (a.opacity * (1 - blend) + b.opacity * blend))
  }
  return pixels
}

function parseGradient(layer, defaults) {
  const gradientType = layer.gradientType ?? defaults.gradientType
  if (!['linear', 'radial'].includes(gradientType)) invalid('gradient.type')
  const stops = layer.stops ?? defaults.stops
  if (!Array.isArray(stops) || stops.length < 2 || stops.length > 32) invalid('gradient.stops')
  return {
    gradientType, start: pair(layer.start ?? defaults.start, [-16, 16], 'gradient.start'),
    end: pair(layer.end ?? defaults.end, [-16, 16], 'gradient.end'),
    stops: stops.map(stop => ({
      position: number(stop?.position, [0, 1], 'gradient.position'),
      color: parseRGB(stop?.color),
      opacity: number(stop?.opacity, [0, 1], 'gradient.opacity'),
    })).sort((a, b) => a.position - b.position),
  }
}

export const gradient = {
  label: 'Dégradé', icon: 'gradient', group: 'Remplissage', mode: 6,
  defaults: () => ({ gradientType: 'linear', start: [0.2, 0.5], end: [0.8, 0.5], stops: structuredClone(defaultStops) }),
  parse: parseGradient,
  parameters: (layer, face) => [...transformPoint(layer.start, face), ...transformPoint(layer.end, face),
    Number(layer.gradientType === 'radial')],
  lookup: buildGradientLookup,
  shader: `
    vec2 start = vec2(p[0], p[1]);
    vec2 direction = (vec2(p[2], p[3]) - start) * resolution;
    vec2 delta = (vec2(uv.x, 1.0 - uv.y) - start) * resolution;
    float length2 = max(dot(direction, direction), .0001);
    float position = p[4] > .5 ? length(delta) / sqrt(length2) : dot(delta, direction) / length2;
    vec4 paint = lookup(position);
    alpha *= paint.a;
    return paint.rgb;
  `,
}
