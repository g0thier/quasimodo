import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lightPreset, parsePreset } from '../../../src/features/camera-filter/preset.js'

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

test('v1 round trips a multizone mask and rejects the construction-era points field', () => {
  const preset = structuredClone(lightPreset)
  const mask = preset.layers[1].mask
  mask.contours.push(mask.contours[0].slice().reverse())
  assert.deepEqual(parsePreset(JSON.stringify(preset)), preset)
  mask.points = mask.contours[0]
  delete mask.contours
  assert.throws(() => parsePreset(preset), /mask.contours/)
})

test('v1 preserves an empty mask and ignores retired blur and feather settings', () => {
  const preset = structuredClone(lightPreset)
  preset.layers[0].mask.contours = []
  const legacy = structuredClone(preset)
  legacy.layers[0].blur = 16
  legacy.layers[0].mask.feather = 0.13
  assert.deepEqual(parsePreset(JSON.stringify(legacy)), preset)
})

test('v1 stores open paths and rejects references to missing paths', () => {
  const preset = structuredClone(lightPreset)
  preset.layers[0].mask.openContours = [0]
  assert.deepEqual(parsePreset(JSON.stringify(preset)), preset)
  preset.layers[0].mask.openContours = [1]
  assert.throws(() => parsePreset(preset), /mask.openContours/)
})
