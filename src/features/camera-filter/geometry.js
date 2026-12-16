export const contourPointLimit = 130

export const faceReference = {
  size: [360, 440],
  eyes: [[131, 180], [229, 180]],
  nose: [180, 230],
  mouth: [180, 263],
}

const referenceEyeDistance = faceReference.eyes[1][0] - faceReference.eyes[0][0]
const referenceNoseY = (faceReference.nose[1] - faceReference.eyes[0][1]) / referenceEyeDistance
const referenceMouthY = (faceReference.mouth[1] - faceReference.eyes[0][1]) / referenceEyeDistance

const corners = [[0.36, 0.34], [0.64, 0.34], [0.64, 0.66], [0.36, 0.66]]

export function defaultMask() {
  return {
    anchor: 'frame',
    contours: [corners.map(at => ({ at: [...at], in: [0, 0], out: [0, 0] }))],
  }
}

export function faceFrame(landmarks, width, height) {
  if (!landmarks || landmarks.length < 2) return null
  const [firstEye, secondEye, nose, mouth] = landmarks
  const [left, right] = [firstEye, secondEye].sort(([x], [nextX]) => x - nextX)
  const dx = (right[0] - left[0]) * width
  const dy = (right[1] - left[1]) * height
  const distance = Math.hypot(dx, dy)
  if (distance < 2) return null
  const frame = {
    x: (left[0] + right[0]) / 2, y: (left[1] + right[1]) / 2,
    u: [dx / width, dy / height], v: [-dy / width, dx / height],
  }
  if (!nose || !mouth) return frame

  // Keep both eyes fixed and fit the vertical axis to the nose and mouth in eye coordinates.
  const [noseX, noseY] = transformPoint(nose, frame, true)
  const [mouthX, mouthY] = transformPoint(mouth, frame, true)
  if (![noseX, noseY, mouthX, mouthY].every(Number.isFinite) || !(mouthY > noseY && noseY > 0)) return frame
  const weight = referenceNoseY ** 2 + referenceMouthY ** 2
  const shear = clamp((referenceNoseY * noseX + referenceMouthY * mouthX) / weight, -0.55, 0.55)
  const stretch = clamp((referenceNoseY * noseY + referenceMouthY * mouthY) / weight, 0.65, 1.55)
  frame.v = frame.v.map((value, axis) => value * stretch + frame.u[axis] * shear)
  return frame
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function transformPoint([x, y], frame, inverse = false) {
  if (!frame) return [x, y]
  const { u, v } = frame
  if (!inverse) return [frame.x + x * u[0] + y * v[0], frame.y + x * u[1] + y * v[1]]
  const a = x - frame.x
  const b = y - frame.y
  const determinant = u[0] * v[1] - u[1] * v[0]
  return [(a * v[1] - b * v[0]) / determinant, (b * u[0] - a * u[1]) / determinant]
}

const add = (a, b) => a.map((coordinate, index) => coordinate + b[index])
const sub = (a, b) => a.map((coordinate, index) => coordinate - b[index])

export function transformNodes(points, frame, inverse = false) {
  if (!frame) return points
  return points.map(point => {
    const at = transformPoint(point.at, frame, inverse)
    return {
      at,
      in: sub(transformPoint(add(point.at, point.in), frame, inverse), at),
      out: sub(transformPoint(add(point.at, point.out), frame, inverse), at),
    }
  })
}

export function pathData(points, closed = true) {
  if (!points.length) return ''
  let path = `M ${points[0].at.join(' ')}`
  const count = closed ? points.length : points.length - 1
  for (let i = 0; i < count; i++) {
    const point = points[i]
    const next = points[(i + 1) % points.length]
    path += ` C ${add(point.at, point.out).join(' ')} ${add(next.at, next.in).join(' ')} ${next.at.join(' ')}`
  }
  return closed ? path + ' Z' : path
}
