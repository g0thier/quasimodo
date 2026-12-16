import { faceFrame } from './geometry.js'
import { emptyPreset, parsePreset } from './preset.js'
import { createRenderer } from './renderer.js'
import { createVision } from './vision/vision.js'

export { emptyPreset, lightPreset, parsePreset } from './preset.js'

/**
 * Process one browser video track without taking ownership of it.
 * The caller supplies the URL of the served models and WASM files when needed.
 * @param {MediaStreamTrack} inputTrack
 * @param {unknown} config
 * @param {{assetBase?: string, onStatus?: Function, onHistogram?: (sample: {id: string, bins: Record<string, number[]>}) => void, signal?: AbortSignal, createWorker?: Function, trackFace?: boolean}} options
 */
export async function createCameraFilter(inputTrack, config = emptyPreset, {
  assetBase = './vision/', onStatus = () => {}, onHistogram, signal, createWorker, trackFace = false,
} = {}) {
  if (inputTrack?.kind !== 'video' || inputTrack.readyState === 'ended') {
    throw new TypeError('Une piste vidéo active est nécessaire')
  }
  let preset = parsePreset(config)
  signal?.throwIfAborted()

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const canvas = document.createElement('canvas')
  const renderer = createRenderer(canvas)
  const assetURL = new URL(assetBase, document.baseURI).href.replace(/\/?$/, '/')
  let disposed = false
  let output
  let frameId
  let frameTime = 0
  let lastFace = 0
  let lastPerson = 0
  let landmarks
  let mask
  let face
  let faceStrength = 0
  let vision
  let wanted
  let latestStatus
  let histogramLayer
  const errors = {}

  function refreshVision() {
    wanted = {
      face: trackFace || preset.layers.some(layer => layer.enabled && layer.opacity && layer.mask?.anchor === 'face'),
      person: preset.layers.some(layer => layer.enabled && layer.opacity &&
        (layer.target === 'person' || layer.target === 'background')),
    }
    if (!wanted.face) {
      landmarks = face = undefined
      faceStrength = 0
    }
    if (!wanted.person) mask = undefined
    if (!wanted.face && !wanted.person) {
      vision?.dispose()
      vision = undefined
      return
    }
    vision ??= createVision(assetURL, (kind, value, error) => {
      if (!wanted[kind]) return
      errors[kind] = error
      if (kind === 'face' && value) {
        lastFace = performance.now()
        landmarks = value
      }
      if (kind === 'person') {
        mask = value
        if (mask) lastPerson = performance.now()
      }
    }, createWorker)
  }

  function publish(now, state) {
    const current = {
      state,
      face: wanted?.face ? (errors.face ? 'unavailable' : landmarks && now - lastFace < 360 ? 'tracked' : 'searching') : 'off',
      segmentation: wanted?.person ? (mask && now - lastPerson < 850 ? 'ready' : 'fallback') : 'off',
      visionErrors: { ...errors },
    }
    const serialized = JSON.stringify(current)
    if (serialized !== latestStatus) {
      latestStatus = serialized
      onStatus(current)
    }
  }

  function paint(now) {
    if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return
    const scale = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight)
    const width = Math.max(1, Math.round(video.videoWidth * scale))
    const height = Math.max(1, Math.round(video.videoHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const delta = frameTime ? Math.min(100, now - frameTime) : 33
    frameTime = now
    vision?.tick(video, wanted, now)
    const tracked = wanted.face && now - lastFace < 360 ? faceFrame(landmarks, width, height) : null
    if (tracked) {
      const blend = 1 - Math.exp(-delta / 64)
      if (!face) face = tracked
      else {
        const smooth = (a, b) => a + blend * (b - a)
        face = { x: smooth(face.x, tracked.x), y: smooth(face.y, tracked.y),
          u: face.u.map((a, i) => smooth(a, tracked.u[i])),
          v: face.v.map((a, i) => smooth(a, tracked.v[i])) }
      }
      faceStrength = Math.min(1, faceStrength + delta / 180)
    } else {
      faceStrength = Math.max(0, faceStrength - delta / 220)
      if (!faceStrength) face = undefined
    }
    renderer.render(video, preset.layers, {
      face, faceStrength, person: now - lastPerson < 850 ? mask : null, now, histogramLayer, onHistogram,
    })
    publish(now, 'live')
  }

  const supportsVideoCallback = typeof video.requestVideoFrameCallback === 'function'
  function tick(now) {
    if (disposed) return
    try {
      paint(now)
      schedule()
    } catch {
      dispose('error')
    }
  }

  function schedule() {
    frameId = supportsVideoCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick)
  }

  function ended() { dispose('ended') }
  function aborted() { dispose() }
  function contextLost(event) {
    event.preventDefault()
    dispose('error')
  }

  function dispose(state = 'ended') {
    if (disposed) return
    disposed = true
    if (frameId !== undefined) {
      if (supportsVideoCallback) video.cancelVideoFrameCallback(frameId)
      else cancelAnimationFrame(frameId)
    }
    signal?.removeEventListener('abort', aborted)
    inputTrack.removeEventListener('ended', ended)
    canvas.removeEventListener('webglcontextlost', contextLost)
    vision?.dispose()
    output?.stop()
    video.pause()
    video.srcObject = null
    renderer.dispose()
    publish(performance.now(), state)
  }

  inputTrack.addEventListener('ended', ended)
  signal?.addEventListener('abort', aborted)
  canvas.addEventListener('webglcontextlost', contextLost)

  try {
    refreshVision()
    video.srcObject = new MediaStream([inputTrack])
    await video.play()
    signal?.throwIfAborted()
    if (disposed || inputTrack.readyState !== 'live') throw new Error('La piste vidéo a été arrêtée')
    paint(performance.now())
    output = canvas.captureStream(30).getVideoTracks()[0]
    if (!output) throw new Error('Ce navigateur ne peut pas capturer le rendu vidéo')
    schedule()
    return {
      track: output,
      get face() { return face },
      setFaceTracking(enabled) {
        if (disposed || trackFace === enabled) return
        trackFace = enabled
        refreshVision()
      },
      setConfig(value) {
        if (disposed) throw new Error('Le moteur vidéo est arrêté')
        preset = parsePreset(value)
        refreshVision()
      },
      setHistogramLayer(id) { histogramLayer = id },
      dispose: () => dispose(),
    }
  } catch (error) {
    const cause = signal?.aborted ? signal.reason : error
    dispose(signal?.aborted ? 'ended' : 'error')
    throw cause
  }
}
