import { WebGLBackend, TierModel, TIER_CONFIG, loadWeightsFromBinary } from 'longpipe/model'

let segment

async function open(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Poids Longpipe indisponibles (HTTP ${response.status})`)
  const parameters = loadWeightsFromBinary(await response.arrayBuffer())
  const { canvasRes: { w: width, h: height }, wrapper, base } = TIER_CONFIG.medium
  const backend = WebGLBackend.create({ canvas: new OffscreenCanvas(width, height), dtype: 'f32' })
  try {
    const input = backend.ops.Input(height, width)
    const network = new TierModel(backend, input.output, parameters.base, parameters.wrapper, wrapper, base)
    return async frame => {
      input.setSource(frame)
      input.run()
      network.run()
      const output = await backend.readback(network.output)
      const bytes = new Uint8ClampedArray(width * height)
      for (let pixel = 0; pixel < bytes.length; pixel++) bytes[pixel] = output[pixel * 4] * 255
      return { width, height, bytes: new Uint8Array(bytes.buffer) }
    }
  } catch (error) {
    backend.destroy()
    throw error
  }
}

self.onmessage = async ({ data: { url, frame } }) => {
  try {
    segment ??= await open(url)
    const mask = await segment(frame)
    self.postMessage({ mask }, [mask.bytes.buffer])
  } catch (error) {
    self.postMessage({ error: error.message })
  } finally {
    frame.close()
  }
}
