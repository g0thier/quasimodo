export const difference = (a, b) => a.map((value, index) => value - b[index])
export const plus = (a, b) => a.map((value, index) => value + b[index])
export const negate = handle => handle.map(value => -value)

export function constrainedHandle(delta, ratio = 1) {
  const [x, y] = delta
  const angle = Math.round(Math.atan2(y, x * ratio) / (Math.PI / 4)) * Math.PI / 4
  const length = Math.hypot(x * ratio, y)
  return [Math.cos(angle) * length / ratio, Math.sin(angle) * length]
}

export function convertAnchor(points, index) {
  const point = points[index]
  let handle = [0, 0]
  if ([...point.in, ...point.out].every(value => value === 0)) {
    const previous = points[(index - 1 + points.length) % points.length].at
    const next = points[(index + 1) % points.length].at
    const direction = difference(next, previous)
    handle = direction.every(value => value === 0)
      ? difference(next, point.at).map(value => value / 3)
      : direction.map(value => value / 6)
  }
  return points.map((candidate, i) => i === index ? { ...candidate, in: negate(handle), out: handle } : candidate)
}
