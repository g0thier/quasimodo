import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCurve, lightPreset, neutralCurve, parsePreset } from '../../../src/features/camera-filter/preset.js'

test('exported light preset round trips without losing controls or handles', () => {
  assert.deepEqual(parsePreset(JSON.stringify(lightPreset)), lightPreset)
})

test('rejects unknown versions, repeated IDs and unordered curve points', () => {
  assert.throws(() => parsePreset({ ...lightPreset, version: 2 }), /version/)
  assert.throws(() => parsePreset({ ...lightPreset, layers: [lightPreset.layers[0], lightPreset.layers[0]] }), /layer.id/)
  const preset = structuredClone(lightPreset)
  preset.layers[1].points = [[0, 0], [0.5, 0.6], [0.4, 0.2], [1, 1]]
  assert.throws(() => parsePreset(preset), /curve order/)
})

test('neutral tone preserves each 8-bit intensity and raised shadows stay localized on the curve', () => {
  assert.deepEqual([...buildCurve(neutralCurve)], Array.from({ length: 256 }, (_, index) => index))
  const lifted = buildCurve([[0, 0], [0.25, 0.4], [0.75, 0.75], [1, 1]])
  assert(lifted[63] > 63)
  assert.equal(lifted[216], 216)
})
