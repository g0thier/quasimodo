import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePreset } from '../../../../src/features/camera-filter/preset.js'
import { transformPoint } from '../../../../src/features/camera-filter/geometry.js'
import { createReferenceMask, reanchorMask, referenceEyes, referenceFrame } from '../../../../src/features/preset-editor/drawing/reference.js'

test('the reference portrait eyes define the same coordinate basis as the live tracker', () => {
  for (const [index, horizontal] of [-0.5, 0.5].entries()) {
    const eye = transformPoint([horizontal, 0], referenceFrame)
    assert(eye.every((value, axis) => Math.abs(value - referenceEyes[index][axis]) < 1e-10))
  }
})

test('switching mask anchors preserves normalized geometry and valid v1 presets', () => {
  const fixed = createReferenceMask('frame')
  const face = reanchorMask(fixed, 'face')
  const roundTrip = reanchorMask(face, 'frame')
  assert.equal(face.anchor, 'face')
  for (const [i, point] of roundTrip.contours[0].entries()) {
    for (const field of ['at', 'in', 'out']) {
      assert(point[field].every((value, axis) => Math.abs(value - fixed.contours[0][i][field][axis]) < 1e-10))
    }
  }
  const preset = { version: 1, name: 'Face mask', layers: [
    { id: 'test', target: 'mask', effect: 'blur', opacity: 1, enabled: true, radius: 8, edgeWidth: 0, edgeMode: 'centered', mask: face },
  ] }
  assert.deepEqual(parsePreset(JSON.stringify(preset)), preset)
})
