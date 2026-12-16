export function createFaceTask(assetBase, createCanvas, loadSDK) {
  let model
  let closed = false

  async function open() {
    const sdk = await loadSDK()
    const files = await sdk.FilesetResolver.forVisionTasks(new URL('wasm', assetBase).href)
    const task = await sdk.FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: new URL('face.tflite', assetBase).href, delegate: 'CPU' },
      canvas: createCanvas(),
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.55,
    })
    if (closed) {
      task.close()
      throw new Error('Vision arrêtée')
    }
    return task
  }

  return {
    async detect(frame, time) {
      if (closed) throw new Error('Vision arrêtée')
      model ??= open().catch(error => {
        model = undefined
        throw error
      })
      const task = await model
      if (closed) return null
      const detections = task.detectForVideo(frame, time).detections
      const size = box => box ? box.width * box.height : 0
      const largest = detections.reduce((best, detection) =>
        size(detection.boundingBox) > size(best?.boundingBox) ? detection : best, null)
      // BlazeFace reports the eyes, nose tip and mouth centre before the ear points.
      return largest?.keypoints.slice(0, 4).map(({ x, y }) => [x, y]) ?? null
    },
    async close() {
      closed = true
      const task = await model?.catch(() => null)
      task?.close()
      model = undefined
    },
  }
}
