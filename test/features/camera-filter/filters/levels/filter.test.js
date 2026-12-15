import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildLevelsLookup, histogramFromPixels, mapLevel } from '../../../../../src/features/camera-filter/filters/levels/filter.js'
import { newLayer } from '../../../../../src/features/camera-filter/preset.js'

test('levels preserve neutral channels and apply master levels before channel levels', () => {
  const layer = newLayer('levels')
  assert.equal(mapLevel(0.5, layer.channels.rgb), 0.5)
  layer.channels.rgb.outputWhite = 200
  layer.channels.red.gamma = 2
  const lookup = buildLevelsLookup(layer)
  const sample = 128
  assert.deepEqual([...lookup.slice(sample * 4, sample * 4 + 4)], [160, 100, 100, 255])
  const bins = histogramFromPixels(new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]), 4)
  assert.deepEqual(bins.rgb, [1, 0, 1, 0])
  assert.deepEqual(bins.red, [1, 0, 0, 1])
  assert.deepEqual(bins.blue, [2, 0, 0, 0])
})
