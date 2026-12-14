const ranges = {
  opacity: [0, 1],
  feather: [0, 0.2],
  radius: [0, 32],
  hue: [-180, 180],
  saturation: [-1, 1],
  warmth: [-1, 1],
}

export const neutralCurve = [[0, 0], [1, 1]]

export function newLayer(effect = 'curve') {
  const settings = {
    curve: { points: neutralCurve.map(point => [...point]) },
    color: { hue: 0, saturation: 0, warmth: 0, shadows: false },
    blur: { radius: 10 },
  }
  return {
    id: crypto.randomUUID(),
    effect,
    enabled: true,
    opacity: 1,
    target: 'frame',
    ...settings[effect],
  }
}

function invalid(field) {
  throw new TypeError(`Preset invalide · ${field}`)
}

function number(value, [min, max], field) {
  if (!Number.isFinite(value) || value < min || value > max) invalid(field)
  return value
}

function pair(value, range, field) {
  if (!Array.isArray(value) || value.length !== 2) invalid(field)
  return value.map(coordinate => number(coordinate, range, field))
}

function requireFlag(value, field) {
  if (typeof value !== 'boolean') invalid(field)
  return value
}

function parseMask(mask) {
  if (!mask || !['frame', 'face'].includes(mask.anchor)) invalid('mask.anchor')
  const { points, anchor } = mask
  if (!Array.isArray(points) || points.length < 2 || points.length > 128) invalid('mask.points')
  return {
    anchor,
    feather: number(mask.feather, ranges.feather, 'mask.feather'),
    points: points.map(point => ({
      at: pair(point?.at, anchor === 'face' ? [-4, 4] : [0, 1], 'mask.point'),
      in: pair(point?.in, [-4, 4], 'mask.in'),
      out: pair(point?.out, [-4, 4], 'mask.out'),
    })),
  }
}

export function parsePreset(input) {
  const preset = typeof input === 'string' ? JSON.parse(input) : input
  if (preset?.version !== 1) invalid('version')
  if (typeof preset.name !== 'string' || preset.name.length > 120) invalid('name')
  if (!Array.isArray(preset.layers) || preset.layers.length > 24) invalid('layers')
  const ids = new Set()
  const layers = preset.layers.map(layer => {
    if (!layer || typeof layer.id !== 'string' || !layer.id || ids.has(layer.id)) invalid('layer.id')
    ids.add(layer.id)
    const { id, effect, target } = layer
    if (!['frame', 'person', 'background', 'mask'].includes(target)) invalid('layer.target')
    const result = {
      id, effect, target,
      enabled: requireFlag(layer.enabled, 'layer.enabled'),
      opacity: number(layer.opacity, ranges.opacity, 'layer.opacity'),
    }
    if (target === 'mask') result.mask = parseMask(layer.mask)
    if (effect === 'blur') return { ...result, radius: number(layer.radius, ranges.radius, 'blur.radius') }
    if (effect === 'color') {
      return {
        ...result,
        hue: number(layer.hue, ranges.hue, 'color.hue'),
        saturation: number(layer.saturation, ranges.saturation, 'color.saturation'),
        warmth: number(layer.warmth, ranges.warmth, 'color.warmth'),
        shadows: requireFlag(layer.shadows, 'color.shadows'),
      }
    }
    if (effect !== 'curve') invalid('layer.effect')
    if (!Array.isArray(layer.points) || layer.points.length < 2 || layer.points.length > 16) invalid('curve.points')
    const points = layer.points.map(point => pair(point, [0, 1], 'curve.point'))
    if (points[0][0] !== 0 || points.at(-1)[0] !== 1 ||
        points.some(([x], index) => index > 0 && x <= points[index - 1][0])) invalid('curve order')
    return { ...result, points }
  })
  return { version: 1, name: preset.name, layers }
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

export const emptyPreset = { version: 1, name: 'Sans titre', layers: [] }

const oval = [
  { at: [0, -0.54], in: [-0.46, 0], out: [0.46, 0] },
  { at: [0.83, 0.34], in: [0, -0.49], out: [0, 0.49] },
  { at: [0, 1.22], in: [0.46, 0], out: [-0.46, 0] },
  { at: [-0.83, 0.34], in: [0, 0.49], out: [0, -0.49] },
]
const faceMask = { anchor: 'face', feather: 0.13, points: oval }

export const lightPreset = {
  version: 1,
  name: 'Lumière douce',
  layers: [
    { id: 'background', effect: 'blur', target: 'background', enabled: true, opacity: 1, radius: 16 },
    { id: 'shadows', effect: 'curve', target: 'mask', mask: faceMask, enabled: true, opacity: 0.58,
      points: [[0, 0], [0.2, 0.29], [0.52, 0.58], [0.83, 0.84], [1, 1]] },
    { id: 'warmth', effect: 'color', target: 'mask', mask: faceMask, enabled: true, opacity: 0.45,
      hue: 0, saturation: 0, warmth: 0.27, shadows: true },
  ],
}
