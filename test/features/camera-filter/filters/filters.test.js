import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layerTypes } from '../../../../src/features/camera-filter/filters/index.js'
import { newLayer, parsePreset } from '../../../../src/features/camera-filter/preset.js'

test('all effect formats round trip with independent channels and tone ranges', () => {
  const layers = Object.keys(layerTypes).map(newLayer)
  layers.find(layer => layer.effect === 'levels').channels.red.inputBlack = 22
  layers.find(layer => layer.effect === 'curve').curves.blue = [[0, 0], [0.5, 0.8], [1, 1]]
  layers.find(layer => layer.effect === 'balance').ranges.highlights.yellowBlue = 40
  layers.find(layer => layer.effect === 'exposure').edgeWidth = 48
  layers.find(layer => layer.effect === 'exposure').edgeMode = 'outside'
  const preset = { version: 1, name: 'Every effect', layers }
  assert.deepEqual(parsePreset(JSON.stringify(preset)), preset)
})
