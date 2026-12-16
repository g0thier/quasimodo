import { defaultMask, faceFrame, faceReference, transformNodes } from '../../camera-filter/geometry.js'

export const referenceSize = faceReference.size
export const referenceEyes = faceReference.eyes.map(([x, y]) => [x / referenceSize[0], y / referenceSize[1]])
export const referenceFrame = faceFrame(referenceEyes, ...referenceSize)

export const referenceModes = { face: 'Visage', frame: 'Cadre vidéo' }

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function reanchorMask(mask, anchor) {
  if (mask.anchor === anchor) return mask
  const toFace = anchor === 'face'
  const contours = mask.contours.map(points => transformNodes(points, referenceFrame, toFace).map(point => ({
    at: point.at.map(value => clamp(value, -16, 16)),
    in: point.in.map(value => clamp(value, -16, 16)),
    out: point.out.map(value => clamp(value, -16, 16)),
  })))
  return { ...mask, anchor, contours }
}

export function createReferenceMask(anchor) {
  return reanchorMask(defaultMask(), anchor)
}
