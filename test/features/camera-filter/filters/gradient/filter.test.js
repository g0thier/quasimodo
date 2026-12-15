import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildGradientLookup } from '../../../../../src/features/camera-filter/filters/gradient/filter.js'
import { newLayer } from '../../../../../src/features/camera-filter/preset.js'

test('gradient lookup retains per-stop RGB and alpha, with interpolation between stops', () => {
  const layer = newLayer('gradient')
  layer.stops = [{ position: 0, color: [240, 10, 0], opacity: 0 }, { position: 1, color: [0, 10, 200], opacity: 1 }]
  const lookup = buildGradientLookup(layer)
  assert.deepEqual([...lookup.slice(0, 4)], [240, 10, 0, 0])
  assert.deepEqual([...lookup.slice(508, 512)], [120, 10, 100, 127])
  assert.deepEqual([...lookup.slice(-4)], [0, 10, 200, 255])
})
