import { createVisionTasks } from './vision-tasks.js'
import * as sdk from '@mediapipe/tasks-vision'

let tasks
self.onmessage = async ({ data: { config, kind, image, time } }) => {
  if (config) {
    tasks = createVisionTasks(config, () => new OffscreenCanvas(1, 1), async () => sdk)
    return
  }
  try {
    const result = await tasks.detect(kind, image, time)
    const transfer = kind === 'person' && result ? [result.bytes.buffer] : []
    self.postMessage({ result }, transfer)
  } catch (error) {
    self.postMessage({ error: error.message })
  } finally {
    image.close()
  }
}
