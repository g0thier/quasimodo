export function createPersonSegmenter(assetBase) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: false })
  const url = new URL('longpipe-medium.bin', assetBase).href
  let worker
  let finish
  let disposed = false

  function closeWorker(error) {
    worker?.terminate()
    worker = undefined
    finish?.(error)
  }

  return {
    async detect(video) {
      if (!context || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
        throw new Error('Détourage indisponible dans ce navigateur')
      }
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
      const width = Math.max(1, Math.round(video.videoWidth * scale))
      const height = Math.max(1, Math.round(video.videoHeight * scale))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      context.drawImage(video, 0, 0, width, height)
      const frame = await createImageBitmap(canvas)
      if (disposed) {
        frame.close()
        throw new Error('Détourage arrêté')
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => closeWorker('Le modèle ne répond pas'), 20_000)
        finish = (error, mask) => {
          clearTimeout(timer)
          finish = undefined
          if (error) reject(new Error(error))
          else resolve(mask)
        }
        try {
          if (!worker) {
            worker = new Worker(new URL('./person-worker.js', import.meta.url), { type: 'module' })
            worker.onmessage = ({ data }) => finish?.(data.error, data.mask)
            worker.onerror = event => closeWorker(event.message || 'Worker du détourage indisponible')
          }
          worker.postMessage({ url, frame }, [frame])
        } catch (error) {
          frame.close()
          closeWorker(error.message)
        }
      })
    },
    dispose() {
      disposed = true
      closeWorker('Détourage arrêté')
    },
  }
}
