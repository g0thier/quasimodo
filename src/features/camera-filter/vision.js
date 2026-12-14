import { createVisionTasks } from './vision-tasks.js'

export function createVision(assetBase, report, createWorker) {
  const tasks = createVisionTasks(assetBase, () => document.createElement('canvas'),
    () => import('@mediapipe/tasks-vision'))
  const periods = { face: 100, person: 142 }
  const next = { face: 0, person: 0 }
  let worker
  let pending
  let busy = false
  let closed = false
  let last
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: false })

  function disableWorker(error) {
    worker?.terminate()
    worker = undefined
    pending?.(error)
    pending = undefined
  }

  if (typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      worker = createWorker
        ? createWorker()
        : new Worker(new URL('./vision-worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => pending?.(data.error, data.result)
      worker.onerror = event => disableWorker(event.message || 'Worker indisponible')
      worker.postMessage({ config: assetBase })
    } catch (error) {
      disableWorker(error.message)
    }
  }

  async function detect(kind, time) {
    if (worker) {
      let timer
      try {
        const image = await createImageBitmap(canvas)
        if (!worker || closed) {
          image.close()
          if (closed) return null
          return await tasks.detect(kind, canvas, time)
        }
        return await new Promise((resolve, reject) => {
          pending = (error, result) => error ? reject(new Error(error)) : resolve(result)
          timer = setTimeout(() => disableWorker('Délai de réponse dépassé'), 6000)
          try {
            worker.postMessage({ kind, image, time }, [image])
          } catch (error) {
            image.close()
            reject(error)
          }
        })
      } catch {
        disableWorker('Worker indisponible')
      } finally {
        clearTimeout(timer)
        pending = undefined
      }
    }
    return closed ? null : tasks.detect(kind, canvas, time)
  }

  return {
    tick(video, wanted, now) {
      if (busy || closed) return
      const available = Object.keys(periods).filter(kind => wanted[kind] && now >= next[kind])
      const kind = available.find(candidate => candidate !== last) ?? available[0]
      if (!kind) return
      next[kind] = now + periods[kind]
      last = kind
      const scale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight))
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      if (!context || !canvas.width || !canvas.height) return
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      busy = true

      void detect(kind, now).then(result => {
        if (!closed) report(kind, result)
      }, error => {
        next[kind] = performance.now() + 2000
        if (!closed) report(kind, null, error.message)
      }).finally(() => { busy = false })
    },
    dispose() {
      closed = true
      disableWorker('Vision arrêtée')
      void tasks.close()
    },
  }
}
