import { transformNodes } from '../../camera-filter/geometry.js'

function extremes(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d
  const B = 2 * (a - 2 * b + c)
  const C = b - a
  const discriminant = B * B - 4 * A * C
  const roots = Math.abs(A) < 1e-12
    ? Math.abs(B) < 1e-12 ? [] : [-C / B]
    : discriminant >= 0 ? [(-B + Math.sqrt(discriminant)) / (2 * A), (-B - Math.sqrt(discriminant)) / (2 * A)] : []
  return [a, d, ...roots.filter(t => t > 0 && t < 1).map(t => {
    const u = 1 - t
    return u ** 3 * a + 3 * u ** 2 * t * b + 3 * u * t ** 2 * c + t ** 3 * d
  })]
}

export function contourBounds(contours, openContours = []) {
  const min = [Infinity, Infinity]
  const max = [-Infinity, -Infinity]
  for (const [index, nodes] of contours.entries()) {
    const segmentCount = nodes.length - Number(openContours.includes(index))
    for (let i = 0; i < segmentCount; i++) {
      const point = nodes[i]
      const next = nodes[(i + 1) % nodes.length]
      for (const axis of [0, 1]) {
        const a = point.at[axis], d = next.at[axis]
        const values = extremes(a, a + point.out[axis], d + next.in[axis], d)
        min[axis] = Math.min(min[axis], ...values)
        max[axis] = Math.max(max[axis], ...values)
      }
    }
  }
  return { min, max }
}

export function transformContours(contours, selection, operation, frame, dimensions, openContours = []) {
  if (!selection.length) return contours
  const selected = new Set(selection)
  const boardContours = contours.map(points => transformNodes(points, frame))
  const indices = [...selected]
  const { min, max } = contourBounds(indices.map(i => boardContours[i]),
    indices.flatMap((index, i) => openContours.includes(index) ? [i] : []))
  const center = min.map((value, axis) => (value + max[axis]) / 2)
  const ratio = dimensions[0] / dimensions[1]
  function vector([x, y]) {
    switch (operation) {
      case 'clockwise': return [-y / ratio, x * ratio]
      case 'counterclockwise': return [y / ratio, -x * ratio]
      case 'horizontal': return [-x, y]
      case 'vertical': return [x, -y]
      default: return [x, y]
    }
  }
  return contours.map((nodes, i) => {
    if (!selected.has(i)) return nodes
    return transformNodes(boardContours[i].map(point => {
      const delta = vector(point.at.map((value, axis) => value - center[axis]))
      return { at: delta.map((value, axis) => value + center[axis]), in: vector(point.in), out: vector(point.out) }
    }), frame, true)
  })
}
