import { expect, test } from '@playwright/test'

async function corner(page) {
  return page.getByLabel('Flux vidéo').evaluate(video => {
    if (!video.videoWidth || video.readyState < 2) return null
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')
    context.drawImage(video, 100, 100, 1, 1, 0, 0, 1, 1)
    return context.getImageData(0, 0, 1, 1).data[0]
  })
}

test('peer receives live updates to the existing filtered track', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
  await page.getByRole('button', { name: 'Ajouter un réglage' }).click()
  await page.getByRole('menuitem', { name: 'Courbes' }).click()
  await page.getByRole('button', { name: 'Signal de test' }).click()
  await expect(page.getByText('En direct')).toBeVisible()
  await expect.poll(() => corner(page)).toBeGreaterThan(15)
  await page.getByRole('button', { name: 'WebRTC' }).click()
  await expect(page.getByText(/Pair local/)).toBeVisible()
  await expect.poll(() => corner(page), { timeout: 10_000 }).toBeGreaterThan(15)

  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'bright.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Bright',
      layers: [{ id: 'curve', effect: 'curve', target: 'frame', enabled: true, opacity: 1,
        points: [[0, 0.7], [1, 1]] }],
    })),
  })
  await expect.poll(() => corner(page)).toBeGreaterThan(140)
  await page.getByRole('button', { name: 'Arrêter le flux' }).click()
  await expect(page.getByText('Aucune source vidéo')).toBeVisible()
  expect(errors).toEqual([])
})

test('camera denial leaves the studio ready to start again', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => { throw new DOMException('denied', 'NotAllowedError') },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Activer la caméra' }).click()
  await expect(page.getByRole('alert')).toHaveText('Accès à la caméra refusé.')
  await expect(page.getByRole('button', { name: 'Activer la caméra' })).toBeEnabled()
})

test('segmentation recovers from startup and falls back to full blur when the model is missing', async ({ page }) => {
  await page.goto('/')
  const weights = page.waitForResponse(response => response.url().endsWith('/longpipe-medium.bin') && response.ok())
  await page.getByRole('button', { name: 'Signal de test' }).click()
  await expect(page.getByText('En direct')).toBeVisible()
  await weights
  await expect.poll(() => corner(page)).toBeGreaterThan(15)
  await expect(page.getByText(/Segmentation en attente/)).toHaveCount(0, { timeout: 14_000 })

  await page.route('**/longpipe-medium.bin', route => route.abort())
  await page.reload()
  await page.getByRole('button', { name: 'Signal de test' }).click()
  await expect(page.getByText('Segmentation en attente · flou sur toute l’image.')).toBeVisible()
  await expect.poll(() => corner(page)).toBeGreaterThan(15)
})
