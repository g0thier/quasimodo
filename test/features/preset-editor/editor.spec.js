import { expect, test } from '@playwright/test'

test('edits and exports a Bézier mask and rejects a malformed import', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Preset vide' }).click()
  await page.getByRole('button', { name: '+ Ajouter' }).click()
  await page.getByLabel('Appliquer à').selectOption('mask')
  await page.getByRole('button', { name: 'Nouveau tracé' }).click()
  const surface = page.getByLabel('Surface de dessin Bézier')
  await expect(surface).toBeFocused()
  const box = await surface.boundingBox()
  const click = (x, y) => page.mouse.click(box.x + x * box.width, box.y + y * box.height)
  await click(0.24, 0.25)
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.32)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.68, box.y + box.height * 0.42, { steps: 4 })
  await page.mouse.up()
  await click(0.44, 0.72)
  await click(0.24, 0.25)
  await expect(surface.locator('.mask-path')).toHaveCount(1)
  await expect(surface.locator('.mask-node')).toHaveCount(3)
  await page.keyboard.press('a')
  await expect(page.getByRole('button', { name: 'Points' })).toHaveAttribute('aria-pressed', 'true')
  const name = page.getByLabel('Nom du preset')
  await name.fill('Test plume')
  await name.press('p')
  await expect(name).toHaveValue('Test plumep')
  await expect(page.getByRole('button', { name: 'Points' })).toHaveAttribute('aria-pressed', 'true')

  const completed = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter JSON' }).click()
  const downloaded = await completed
  const buffer = await downloaded.createReadStream()
  const chunks = []
  for await (const chunk of buffer) chunks.push(chunk)
  const exported = Buffer.concat(chunks)
  const preset = JSON.parse(exported.toString())
  expect(preset.layers[0].mask.points).toHaveLength(3)
  expect(preset.layers[0].mask.points[1].out[0]).toBeGreaterThan(0.03)
  const input = page.getByLabel('Importer un preset JSON')
  await input.setInputFiles({ name: 'invalide.json', mimeType: 'application/json', buffer: Buffer.from('{') })
  await expect(page.getByText('Le fichier ne contient pas de JSON valide.')).toBeVisible()
  await expect(name).toHaveValue('Test plumep')
  await page.getByRole('button', { name: 'Preset vide' }).click()
  await input.setInputFiles({ name: 'preset.json', mimeType: 'application/json', buffer: exported })
  await expect(name).toHaveValue('Test plumep')
  await expect(surface.locator('.mask-node')).toHaveCount(3)
})

test('a Bézier mask limits the tone correction to its region', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Preset vide' }).click()
  await page.getByRole('button', { name: 'Signal de test' }).click()
  await expect(page.getByText('En direct')).toBeVisible()

  const sample = () => page.getByLabel('Flux vidéo').evaluate(video => {
    if (video.readyState < 2 || !video.videoWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = 2
    canvas.height = 1
    const context = canvas.getContext('2d')
    context.drawImage(video, video.videoWidth * 0.21, video.videoHeight * 0.37, 1, 1, 0, 0, 1, 1)
    context.drawImage(video, video.videoWidth * 0.08, video.videoHeight * 0.87, 1, 1, 1, 0, 1, 1)
    const data = context.getImageData(0, 0, 2, 1).data
    return [data[0], data[4]]
  })
  await expect.poll(sample).not.toBeNull()
  const baseline = await sample()
  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'masque.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Masque',
      layers: [{ id: 'mask', effect: 'curve', target: 'mask', enabled: true, opacity: 1,
        points: [[0, 0.65], [1, 1]],
        mask: { anchor: 'frame', feather: 0.025,
          points: [[0.10, 0.2], [0.32, 0.2], [0.32, 0.55], [0.1, 0.55]]
            .map(at => ({ at, in: [0, 0], out: [0, 0] })) },
      }],
    })),
  })
  await expect.poll(async () => (await sample())?.[0]).toBeGreaterThan(baseline[0] + 60)
  expect(Math.abs((await sample())[1] - baseline[1])).toBeLessThan(5)
})
