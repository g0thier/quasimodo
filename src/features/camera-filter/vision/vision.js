import { createFaceTask } from './vision-tasks.js'
import { createPersonSegmenter } from './person-segmenter.js'

export function createVision(assetBase, report, createWorker) {
  const faceTask = createFaceTask(assetBase, () => document.createElement('canvas'),
    () => import('@mediapipe/tasks-vision'))
  let nextFace = 0
  let nextPerson = 0
  let worker
  let pending
  let faceBusy = false
  let closed = false
  let personSegmenter
  let personBusy = false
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

  async function detectFace(time) {
    if (worker) {
      let timer
      try {
        const image = await createImageBitmap(canvas)
        if (!worker || closed) {
          image.close()
          if (closed) return null
          return await faceTask.detect(canvas, time)
        }
        return await new Promise((resolve, reject) => {
          pending = (error, result) => error ? reject(new Error(error)) : resolve(result)
          timer = setTimeout(() => disableWorker('Délai de réponse dépassé'), 6000)
          try {
            worker.postMessage({ kind: 'face', image, time }, [image])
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
    return closed ? null : faceTask.detect(canvas, time)
  }

  async function detectPerson(video, now) {
    personBusy = true
    nextPerson = now + 50
    try {
      personSegmenter ??= createPersonSegmenter(assetBase)
      const result = await personSegmenter.detect(video)
      if (!closed) report('person', result)
    } catch (error) {
      nextPerson = performance.now() + 2000
      if (!closed) report('person', null, error.message)
    } finally {
      personBusy = false
    }
  }

  return {
    tick(video, wanted, now) {
      if (closed) return
      if (wanted.person && !personBusy && now >= nextPerson) {
        void detectPerson(video, now)
      }
      if (!wanted.face || faceBusy || now < nextFace) return
      nextFace = now + 100
      const scale = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight))
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      if (!context || !canvas.width || !canvas.height) return
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      faceBusy = true

      void detectFace(now).then(result => {
        if (!closed) report('face', result)
      }, error => {
        nextFace = performance.now() + 2000
        if (!closed) report('face', null, error.message)
      }).finally(() => { faceBusy = false })
    },
    dispose() {
      closed = true
      personSegmenter?.dispose()
      disableWorker('Vision arrêtée')
      void faceTask.close()
    },
  }
}
