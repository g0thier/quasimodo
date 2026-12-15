export const difference = (a, b) => a.map((value, index) => value - b[index])
export const plus = (a, b) => a.map((value, index) => value + b[index])
export const negate = handle => handle.map(value => -value)

export function constrainedHandle(delta, ratio = 1) {
  const [x, y] = delta
  const angle = Math.round(Math.atan2(y, x * ratio) / (Math.PI / 4)) * Math.PI / 4
  const length = Math.hypot(x * ratio, y)
  return [Math.cos(angle) * length / ratio, Math.sin(angle) * length]
}

export function convertAnchor(points, index, closed = true) {
  const point = points[index]
  let handle = [0, 0]
  if ([...point.in, ...point.out].every(value => value === 0)) {
    const previous = (closed ? points[(index - 1 + points.length) % points.length] : points[index - 1])?.at ?? point.at
    const next = (closed ? points[(index + 1) % points.length] : points[index + 1])?.at ?? point.at
    const direction = difference(next, previous)
    handle = direction.every(value => value === 0)
      ? difference(next, point.at).map(value => value / 3)
      : direction.map(value => value / 6)
  }
  return points.map((candidate, i) => i === index ? {
    ...candidate,
    in: closed || index > 0 ? negate(handle) : [0, 0],
    out: closed || index < points.length - 1 ? handle : [0, 0],
  } : candidate)
}

function interpolate(a, b, t) {
  return a.map((value, axis) => value + (b[axis] - value) * t)
}

function splitCubic([a, b, c, d], t) {
  const ab = interpolate(a, b, t)
  const bc = interpolate(b, c, t)
  const cd = interpolate(c, d, t)
  const abc = interpolate(ab, bc, t)
  const bcd = interpolate(bc, cd, t)
  const middle = interpolate(abc, bcd, t)
  return { ab, abc, middle, bcd, cd }
}

function controls(first, last) {
  return [first.at, plus(first.at, first.out), plus(last.at, last.in), last.at]
}

export function splitSegment(points, index, t) {
  const next = (index + 1) % points.length
  const first = points[index]
  const last = points[next]
  const { ab, abc, middle, bcd, cd } = splitCubic(controls(first, last), t)
  const updated = [...points]
  updated[index] = { ...first, out: difference(ab, first.at) }
  updated[next] = { ...last, in: difference(cd, last.at) }
  updated.splice(index + 1, 0, { at: middle, in: difference(abc, middle), out: difference(bcd, middle) })
  return updated
}

export function cutPath(points, closed, index, t) {
  const nodes = t === undefined ? points : splitSegment(points, index, t)
  const cut = t === undefined ? index : index + 1
  if (!closed && (cut === 0 || cut === nodes.length - 1)) return []
  const start = { ...nodes[cut], in: [0, 0] }
  const end = { ...nodes[cut], out: [0, 0] }
  if (closed) return [[start, ...nodes.slice(cut + 1), ...nodes.slice(0, cut), end]]
  return [[...nodes.slice(0, cut), end], [start, ...nodes.slice(cut + 1)]]
}

export function nearestSegment(points, cursor, dimensions, closed) {
  const steps = 32
  let nearest
  let best = 12
  const count = closed ? points.length : points.length - 1
  for (let index = 0; index < count; index++) {
    const segment = controls(points[index], points[(index + 1) % points.length])
    function distance(t) {
      const [x, y] = difference(splitCubic(segment, t).middle, cursor)
      return Math.hypot(x * dimensions[0], y * dimensions[1])
    }
    let sample = 0
    for (let i = 1; i <= steps; i++) {
      if (distance(i / steps) < distance(sample / steps)) sample = i
    }
    let low = Math.max(0, (sample - 1) / steps)
    let high = Math.min(1, (sample + 1) / steps)
    for (let i = 0; i < 14; i++) {
      const a = (2 * low + high) / 3
      const b = (low + 2 * high) / 3
      if (distance(a) < distance(b)) high = b
      else low = a
    }
    const t = (low + high) / 2
    const gap = distance(t)
    if (gap < best && t > 0.005 && t < 0.995) {
      nearest = { index, t, distance: gap }
      best = gap
    }
  }
  return nearest
}

export function resumePath(points, endpoint) {
  const oriented = endpoint === 0
    ? [...points].reverse().map(point => ({ at: point.at, in: point.out, out: point.in }))
    : [...points]
  oriented[0] = { ...oriented[0], in: [0, 0] }
  oriented[oriented.length - 1] = { ...oriented.at(-1), out: [0, 0] }
  return oriented
}

export function closeResumedPath(points) {
  const first = points[0]
  const last = points.at(-1)
  if (points.length < 3 || Math.hypot(...difference(first.at, last.at)) > 1e-9) return points
  return [{ ...first, in: last.in }, ...points.slice(1, -1)]
}
