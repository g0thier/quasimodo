import { solid } from './solid/filter.js'
import { gradient } from './gradient/filter.js'
import { blur } from './blur/filter.js'
import { grain } from './grain/filter.js'
import { light } from './light/filter.js'
import { color } from './color/filter.js'
import { clarity } from './clarity/filter.js'
import { levels } from './levels/filter.js'
import { curve } from './curve/filter.js'
import { exposure } from './exposure/filter.js'
import { hue } from './hue/filter.js'
import { balance } from './balance/filter.js'
import { monochrome } from './monochrome/filter.js'
import { invert } from './invert/filter.js'
import { posterize } from './posterize/filter.js'
import { numericDefaults } from './controls.js'
import { invalid, parseNumbers, requireFlag } from './validation.js'

export const layerTypes = {
  solid, gradient, blur, grain,
  light, color, clarity, levels, curve, exposure, hue, balance, monochrome, invert, posterize,
}

export function defaultSettings(effect) {
  const definition = layerTypes[effect]
  if (definition.defaults) return definition.defaults()
  return {
    ...numericDefaults(definition.fields),
    ...Object.fromEntries(Object.entries(definition.toggles ?? {}).map(([key, [, value]]) => [key, value])),
  }
}

export function parseSettings(layer) {
  const { effect } = layer
  if (!Object.hasOwn(layerTypes, effect)) invalid('layer.effect')
  const definition = layerTypes[effect]
  if (definition.parse) return definition.parse(layer, defaultSettings(effect))
  return {
    ...parseNumbers(layer, definition.fields, effect),
    ...Object.fromEntries(Object.entries(definition.toggles ?? {}).map(([key, [, value]]) => [
      key, requireFlag(layer[key] ?? value, effect + '.' + key),
    ])),
  }
}

export function effectParameters(layer, face) {
  const definition = layerTypes[layer.effect]
  if (definition.parameters) return definition.parameters(layer, face)
  return [
    ...Object.keys(definition.fields ?? {}).map(field => layer[field]),
    ...Object.keys(definition.toggles ?? {}).map(field => Number(layer[field])),
  ]
}
