#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const output = resolve(process.argv[2] ?? 'public/vision')
const packageDir = dirname(fileURLToPath(import.meta.resolve('@mediapipe/tasks-vision')))
const base = 'https://storage.googleapis.com/mediapipe-models'
const models = [
  ['face.tflite', 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f'],
  ['person.tflite', 'image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite',
    '490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e'],
]

await mkdir(output, { recursive: true })
await cp(join(packageDir, 'wasm'), join(output, 'wasm'), { recursive: true })
await cp(fileURLToPath(new URL('./MEDIAPIPE-LICENSE.txt', import.meta.url)), join(output, 'MEDIAPIPE-LICENSE.txt'))

for (const [name, path, expected] of models) {
  const destination = join(output, name)
  const current = await readFile(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  const checksum = data => createHash('sha256').update(data).digest('hex')
  if (current && checksum(current) === expected) continue
  const response = await fetch(`${base}/${path}`)
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.toString('ascii', 4, 8) !== 'TFL3' || checksum(bytes) !== expected) {
    throw new Error(`Modèle invalide : ${name}`)
  }
  await writeFile(destination + '.tmp', bytes)
  await rename(destination + '.tmp', destination)
}
