import { contourPointLimit } from './geometry.js'
import { defaultSettings, layerTypes, parseSettings } from './filters/index.js'
import { edgeModes, edgeWidthControl } from './filters/controls.js'
import { invalid, number, pair, requireFlag } from './filters/validation.js'

export function newLayer(effect = 'curve') {
  if (!Object.hasOwn(layerTypes, effect)) invalid('layer.effect')
  return {
    id: crypto.randomUUID(), effect, enabled: true, opacity: 1, edgeWidth: 0, edgeMode: 'centered', target: 'frame',
    ...defaultSettings(effect),
  }
}

function parseMask(mask) {
  if (!mask || !['frame', 'face'].includes(mask.anchor)) invalid('mask.anchor')
  const { contours, anchor, openContours = [] } = mask
  if (!Array.isArray(contours)) invalid('mask.contours')
  if (!Array.isArray(openContours) || new Set(openContours).size !== openContours.length ||
      openContours.some(index => !Number.isInteger(index) || index < 0 || index >= contours.length)) invalid('mask.openContours')
  return {
    anchor,
    contours: contours.map(points => {
      if (!Array.isArray(points) || points.length < 2 || points.length > contourPointLimit) invalid('mask.contour')
      return points.map(point => ({
        at: pair(point?.at, [-16, 16], 'mask.point'),
        in: pair(point?.in, [-16, 16], 'mask.in'),
        out: pair(point?.out, [-16, 16], 'mask.out'),
      }))
    }),
    ...(openContours.length ? { openContours: [...openContours].sort((a, b) => a - b) } : {}),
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
    const edgeMode = layer.edgeMode === 'none' ? 'centered' : layer.edgeMode ?? 'centered'
    if (typeof edgeMode !== 'string' || !Object.hasOwn(edgeModes, edgeMode)) invalid('layer.edgeMode')
    const result = {
      id, effect, target,
      enabled: requireFlag(layer.enabled, 'layer.enabled'),
      opacity: number(layer.opacity, [0, 1], 'layer.opacity'),
      edgeMode,
      edgeWidth: number(layer.edgeMode === 'none' ? 0 : layer.edgeWidth ?? 0,
        [edgeWidthControl.min, edgeWidthControl.max], 'layer.edgeWidth'),
    }
    if (target === 'mask') result.mask = parseMask(layer.mask)
    return { ...result, ...parseSettings(layer) }
  })
  return { version: 1, name: preset.name, layers }
}

export { default as emptyPreset } from '../preset-editor/presets/empty.json' with { type: 'json' }
