import { difference, negate } from './pen.js'

const ellipseHandle = 4 * (Math.sqrt(2) - 1) / 3

export function shapeContour(shape, origin, pointer, dimensions, { square, centered }) {
  const delta = difference(pointer, origin)
  const limit = delta.map((value, axis) => {
    const space = value < 0 ? origin[axis] : 1 - origin[axis]
    return centered ? Math.min(origin[axis], 1 - origin[axis]) : space
  })
  const size = delta.map((value, axis) => Math.min(Math.abs(value), limit[axis]))
  if (square) {
    const side = Math.min(...limit.map((value, axis) => value * dimensions[axis]),
      Math.max(...delta.map((value, axis) => Math.abs(value * dimensions[axis]))))
    size[0] = side / dimensions[0]
    size[1] = side / dimensions[1]
  }
  if (size.some((value, axis) => value * dimensions[axis] < 2)) return []

  const other = origin.map((value, axis) => value + Math.sign(delta[axis] || 1) * size[axis])
  const [left, top] = origin.map((value, axis) => centered ? value - size[axis] : Math.min(value, other[axis]))
  const [right, bottom] = origin.map((value, axis) => centered ? value + size[axis] : Math.max(value, other[axis]))
  if (shape === 'rectangle') {
    return [[left, top], [right, top], [right, bottom], [left, bottom]]
      .map(at => ({ at, in: [0, 0], out: [0, 0] }))
  }
  const x = (left + right) / 2
  const y = (top + bottom) / 2
  const horizontal = (right - left) * ellipseHandle / 2
  const vertical = (bottom - top) * ellipseHandle / 2
  return [
    { at: [x, top], out: [horizontal, 0] }, { at: [right, y], out: [0, vertical] },
    { at: [x, bottom], out: [-horizontal, 0] }, { at: [left, y], out: [0, -vertical] },
  ].map(point => ({ ...point, in: negate(point.out) }))
}
