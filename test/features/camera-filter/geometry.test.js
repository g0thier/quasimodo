import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultMask, faceFrame, pathData, transformNodes, transformPoint } from '../../../src/features/camera-filter/geometry.js'

test('rotated eye basis retains its scale and can round trip points and handles', () => {
  const frame = faceFrame([[0.6, 0.45], [0.4, 0.4]], 1920, 1080)
  const local = [0.24, -0.31]
  const again = transformPoint(transformPoint(local, frame), frame, true)
  assert(again.every((coordinate, i) => Math.abs(coordinate - local[i]) < 1e-10))
  const point = { at: local, in: [0.2, 0.02], out: [-0.2, 0.1] }
  const back = transformNodes(transformNodes([point], frame), frame, true)[0]
  for (const field of ['at', 'in', 'out']) {
    assert(back[field].every((coordinate, i) => Math.abs(coordinate - point[field][i]) < 1e-10))
  }
})

test('closed paths include the final cubic back to the first point', () => {
  const [points] = defaultMask().contours
  assert.equal(pathData(points).match(/ C /g).length, 4)
  assert(pathData(points).endsWith(' Z'))
  assert.equal(pathData(points, false).match(/ C /g).length, 3)
})
