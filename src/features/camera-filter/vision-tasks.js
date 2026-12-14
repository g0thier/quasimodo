export function createVisionTasks(assetBase, createCanvas, loadSDK) {
  let runtime
  const models = new Map()
  let closed = false

  async function open(kind) {
    runtime ??= loadSDK().then(async sdk => ({
      sdk,
      files: await sdk.FilesetResolver.forVisionTasks(new URL('wasm', assetBase).href),
    })).catch(error => { runtime = undefined; throw error })
    const { sdk, files } = await runtime
    const options = {
      baseOptions: { modelAssetPath: new URL(kind + '.tflite', assetBase).href, delegate: 'CPU' },
      canvas: createCanvas(),
      runningMode: 'VIDEO',
    }
    const task = kind === 'face'
      ? await sdk.FaceDetector.createFromOptions(files, { ...options, minDetectionConfidence: 0.55 })
      : await sdk.ImageSegmenter.createFromOptions(files, { ...options, outputConfidenceMasks: true })
    if (closed) {
      task.close()
      throw new Error('Vision arrêtée')
    }
    return task
  }

  return {
    async detect(kind, frame, time) {
      if (closed) throw new Error('Vision arrêtée')
      if (!models.has(kind)) models.set(kind, open(kind).catch(error => {
        models.delete(kind)
        throw error
      }))
      const task = await models.get(kind)
      if (closed) return null

      if (kind === 'face') {
        const detections = task.detectForVideo(frame, time).detections
        const largest = detections.reduce((best, detection) => {
          const size = box => box ? box.width * box.height : 0
          return size(detection.boundingBox) > size(best?.boundingBox) ? detection : best
        }, null)
        return largest?.keypoints.slice(0, 2).map(({ x, y }) => [x, y]) ?? null
      }

      let mask
      task.segmentForVideo(frame, time, result => {
        // The pinned landscape model outputs a single person-confidence channel.
        const confidence = result.confidenceMasks?.[0]
        if (confidence) {
          const { width, height } = confidence
          const bytes = Uint8Array.from(confidence.getAsFloat32Array(), value => Math.round(255 * value))
          mask = { width, height, bytes }
        }
      })
      if (!mask) throw new Error('Masque personne indisponible')
      return mask
    },
    async close() {
      closed = true
      await Promise.allSettled([...models.values()].map(async model => {
        const task = await model
        task.close()
      }))
      models.clear()
    },
  }
}
