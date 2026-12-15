import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCurve, neutralCurve } from '../../../../../src/features/camera-filter/filters/curve/filter.js'

test('neutral tone preserves each 8-bit intensity and raised shadows stay localized on the curve', () => {
  assert.deepEqual([...buildCurve(neutralCurve)], Array.from({ length: 256 }, (_, index) => index))
  const lifted = buildCurve([[0, 0], [0.25, 0.4], [0.75, 0.75], [1, 1]])
  assert(lifted[63] > 63)
  assert.equal(lifted[216], 216)
})
