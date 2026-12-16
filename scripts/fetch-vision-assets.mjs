#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const output = resolve(process.argv[2] ?? 'public/vision')
const packageDir = dirname(fileURLToPath(import.meta.resolve('@mediapipe/tasks-vision')))
const models = [
  ['face.tflite', 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f'],
  ['longpipe-medium.bin', 'https://cdn.longpipe.dev/models/v/0.0.5/model_medium.bin',
    'd6684cecaa1cf0570626872b89eef3690e41e3b861fc67f8916732b549d50945'],
]

await mkdir(output, { recursive: true })
await cp(join(packageDir, 'wasm'), join(output, 'wasm'), { recursive: true })
for (const license of ['MEDIAPIPE-LICENSE.txt', 'LONGPIPE-LICENSE.txt', 'LONGPIPE-WEIGHTS-LICENSE.txt']) {
  await cp(fileURLToPath(new URL(license, import.meta.url)), join(output, license))
}

for (const [name, url, expected] of models) {
  const destination = join(output, name)
  const current = await readFile(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  const checksum = data => createHash('sha256').update(data).digest('hex')
  if (current && checksum(current) === expected) continue
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (checksum(bytes) !== expected) {
    throw new Error(`Modèle invalide : ${name}`)
  }
  await writeFile(destination + '.tmp', bytes)
  await rename(destination + '.tmp', destination)
}
