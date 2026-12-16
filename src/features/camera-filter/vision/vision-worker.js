import { createFaceTask } from './vision-tasks.js'
import * as sdk from '@mediapipe/tasks-vision'

let task
self.onmessage = async ({ data: { config, image, time } }) => {
  if (config) {
    task = createFaceTask(config, () => new OffscreenCanvas(1, 1), async () => sdk)
    return
  }
  try {
    const result = await task.detect(image, time)
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: error.message })
  } finally {
    image.close()
  }
}
