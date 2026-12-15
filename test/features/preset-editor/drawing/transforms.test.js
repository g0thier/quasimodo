import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shapeContour } from '../../../../src/features/preset-editor/drawing/shapes.js'
import { contourBounds, transformContours } from '../../../../src/features/preset-editor/drawing/transforms.js'

test('a 90-degree turn uses the combined bounds and preserves sizes in display pixels', () => {
  const dimensions = [200, 100]
  const shapes = [
    shapeContour('rectangle', [0.1, 0.1], [0.2, 0.3], dimensions, {}),
    shapeContour('rectangle', [0.5, 0.1], [0.6, 0.3], dimensions, {}),
    shapeContour('rectangle', [0.4, 0.4], [0.5, 0.6], dimensions, {}),
  ]
  const rotated = transformContours(shapes, [0, 1], 'clockwise', null, dimensions)
  const first = contourBounds([rotated[0]])
  const second = contourBounds([rotated[1]])
  assert.ok(Math.abs((first.max[0] - first.min[0]) * dimensions[0] - 20) < 1e-9)
  assert.ok(Math.abs(second.min[1] - first.min[1] - 0.8) < 1e-9)
  assert.equal(rotated[2], shapes[2])
})
