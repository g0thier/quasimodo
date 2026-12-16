import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultMask, faceFrame, faceReference, pathData, transformNodes, transformPoint } from '../../../src/features/camera-filter/geometry.js'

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

test('facial masks follow the nose and mouth while keeping both eyes fixed', () => {
  const [width, height] = [1280, 720]
  const [referenceWidth, referenceHeight] = faceReference.size
  const reference = faceFrame(faceReference.eyes.map(([x, y]) => [x / referenceWidth, y / referenceHeight]),
    referenceWidth, referenceHeight)
  const expected = { x: 0.52, y: 0.34, u: [0.15, 0.06], v: [0.025, 0.32] }
  const points = [...faceReference.eyes, faceReference.nose, faceReference.mouth]
  const local = points.map(([x, y]) => transformPoint([x / referenceWidth, y / referenceHeight], reference, true))
  const landmarks = local.map(point => transformPoint(point, expected))
  const fitted = faceFrame(landmarks, width, height)
  for (const [index, point] of local.entries()) {
    const detected = transformPoint(point, fitted)
    assert(detected.every((value, axis) => Math.abs(value - landmarks[index][axis]) < 1e-10))
  }
  const [left, right, nose, mouth] = landmarks
  assert.deepEqual(faceFrame([left, right, mouth, nose], width, height), faceFrame([left, right], width, height))
})

test('closed paths include the final cubic back to the first point', () => {
  const [points] = defaultMask().contours
  assert.equal(pathData(points).match(/ C /g).length, 4)
  assert(pathData(points).endsWith(' Z'))
  assert.equal(pathData(points, false).match(/ C /g).length, 3)
})
