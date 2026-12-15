import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shapeContour } from '../../../../src/features/preset-editor/drawing/shapes.js'

test('shapes constrain in display pixels and can grow from their center', () => {
  const dimensions = [500, 200]
  const circle = shapeContour('ellipse', [0.5, 0.5], [0.67, 0.68], dimensions, { square: true, centered: true })
  const width = (circle[1].at[0] - circle[3].at[0]) * dimensions[0]
  const height = (circle[2].at[1] - circle[0].at[1]) * dimensions[1]
  assert(Math.abs(width - height) < 1e-10)
  assert.equal(circle[0].at[0], 0.5)
  assert.equal(circle[1].at[1], 0.5)
  assert(circle.every(point => point.out.some(Boolean)))

  const rectangle = shapeContour('rectangle', [0.8, 0.7], [0.3, 0.2], dimensions, {})
  assert.deepEqual(rectangle.map(point => point.at.map(value => Number(value.toFixed(2)))),
    [[0.3, 0.2], [0.8, 0.2], [0.8, 0.7], [0.3, 0.7]])
  assert.deepEqual(shapeContour('rectangle', [0.5, 0.5], [0.5, 0.5], dimensions, {}), [])
})
