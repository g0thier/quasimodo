import { expect, test } from '@playwright/test'
import { presets } from '../../../../src/features/preset-editor/presets/index.js'
import cathodique from '../../../../src/features/preset-editor/presets/cathodique.json' with { type: 'json' }
import softbox from '../../../../src/features/preset-editor/presets/softbox.json' with { type: 'json' }

async function install(page, layers) {
  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'layers.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Layers', layers: layers.map(layer => ({ target: 'frame', enabled: true, opacity: 1, ...layer })),
    })),
  })
}

async function addFill(page, name) {
  await page.getByRole('button', { name: 'Remplissage', exact: true }).click()
  await page.getByRole('menu', { name: 'Remplissage' }).getByRole('menuitem', { name, exact: true }).click()
}

test('the filter toolbar groups fills and effects and organizes adjustments', async ({ page }) => {
  await page.goto('/')
  const toolbar = page.getByRole('navigation', { name: 'Outils de tracé' })
  const layers = page.getByRole('region', { name: 'Calques' })
  const effectButton = toolbar.getByRole('button', { name: 'Effets', exact: true })
  const effects = toolbar.getByRole('menu', { name: 'Effets' })
  const layerItems = layers.getByRole('listitem')
  const initialLayerCount = await layerItems.count()
  await effectButton.click()
  await expect(layerItems).toHaveCount(initialLayerCount)
  const choices = effects.getByRole('menuitem')
  await expect(choices).toHaveCount(2)
  await expect(choices.first()).toHaveAccessibleName('Flou')
  await expect(choices.last()).toHaveAccessibleName('Grain')
  await effects.getByRole('menuitem', { name: 'Grain' }).click()
  const grainLayers = layers.getByRole('button', { name: 'Grain Image entière' })
  await expect(grainLayers).toHaveCount(1)
  await effectButton.click()
  await expect(effects).toBeVisible()
  await expect(grainLayers).toHaveCount(1)
  await page.keyboard.press('Escape')

  const adjustments = toolbar.getByRole('button', { name: 'Ajouter un réglage' })
  await adjustments.click()
  const menu = toolbar.getByRole('menu', { name: 'Ajouter un réglage' })
  await expect(menu.locator('.menu-group')).toHaveText(['Réglages de base', 'Tonalité', 'Couleur', 'Stylisation'])
  await expect(menu.getByRole('menuitem')).toHaveCount(11)
  await menu.getByRole('menuitem', { name: 'Courbes' }).click()
  await effectButton.click()
  await expect(effects).toBeVisible()
  await expect(grainLayers).toHaveCount(1)
})

test('stack order changes the live image and Levels measures its input', async ({ page }) => {
  await page.goto('/')
  await install(page, [
    { id: 'levels', effect: 'levels' },
    { id: 'invert', effect: 'invert' },
    { id: 'solid', effect: 'solid', rgb: [255, 0, 0] },
  ])
  await page.getByRole('button', { name: 'Signal de test' }).click()
  await expect(page.getByRole('img', { name: 'Histogramme en direct' })).toBeVisible()
  const blackIn = page.getByRole('spinbutton', { name: 'Noir en entrée · valeur' })
  await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('red')
  await blackIn.fill('20')
  await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('blue')
  await expect(blackIn).toHaveValue('0')
  await page.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('red')
  await expect(blackIn).toHaveValue('20')

  const red = () => page.getByLabel('Flux vidéo').evaluate(video => {
    if (video.readyState < 2) return null
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context = canvas.getContext('2d')
    context.drawImage(video, 0, 0, 1, 1)
    return context.getImageData(0, 0, 1, 1).data[0]
  })
  await expect.poll(red).toBeLessThan(20)
  const solid = page.locator('[data-layer-id="solid"]')
  const invert = page.locator('[data-layer-id="invert"]')
  await solid.dragTo(invert, { targetPosition: { x: 30, y: 8 } })
  await expect(page.locator('.layer-list > li').nth(1)).toHaveAttribute('data-layer-id', 'solid')
  await expect.poll(red).toBeGreaterThan(235)
})

test('keyboard mode, Alt duplication and shared selection transforms', async ({ page }) => {
  await page.goto('/')
  const keyboard = page.getByRole('button', { name: 'Système de raccourcis clavier' })
  await keyboard.click()
  await page.getByRole('button', { name: 'macOS' }).click()
  await page.keyboard.down('Alt')
  await expect(page.locator('.pressed-keys kbd')).toHaveText('⌥')
  await page.keyboard.up('Alt')
  await expect(page.locator('.pressed-keys')).toHaveCount(0)
  const reset = page.getByRole('button', { name: 'Réinitialiser la configuration' })
  page.once('dialog', dialog => dialog.dismiss())
  await reset.click()
  await expect(page.locator('.layer-list > li')).toHaveCount(softbox.layers.length)
  page.once('dialog', dialog => dialog.accept())
  await reset.click()
  await expect(page.locator('.layer-list > li')).toHaveCount(0)

  await addFill(page, 'Couleur unie')
  await page.getByRole('button', { name: 'Cadre vidéo', exact: true }).click()
  const rotate = page.getByRole('button', { name: 'Rotation de 90° horaire', exact: true })
  await expect(rotate).toBeDisabled()
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click()
  const surface = page.getByLabel('Surface de dessin Bézier')
  const box = await surface.boundingBox()
  const move = (x, y) => page.mouse.move(box.x + x * box.width, box.y + y * box.height)
  for (const x of [0.2, 0.55]) {
    await move(x, 0.15)
    await page.mouse.down()
    await move(x + 0.13, 0.35)
    await page.mouse.up()
  }
  const paths = surface.locator('.mask-path')
  await expect(paths).toHaveCount(2)
  const original = await paths.evaluateAll(items => items.map(item => item.getAttribute('d')))
  await page.getByRole('button', { name: 'Déplacer', exact: true }).click()
  await move(0.25, 0.25)
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.mouse.down()
  await page.keyboard.down('Alt')
  await move(0.25, 0.65)
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await expect(paths).toHaveCount(4)
  const duplicate = await paths.evaluateAll(items => items.map(item => item.getAttribute('d')))
  expect(duplicate.slice(0, 2)).toEqual(original)
  await rotate.click()
  const rotated = await paths.evaluateAll(items => items.map(item => item.getAttribute('d')))
  expect(rotated.slice(0, 2)).toEqual(original)
  expect(rotated.slice(2)).not.toEqual(duplicate.slice(2))
})

test('gradient stops and direct guide edits commit to the inspector', async ({ page }) => {
  await page.goto('/')
  await addFill(page, 'Dégradé')
  await page.getByLabel('Type de dégradé').selectOption('radial')
  await page.getByRole('button', { name: 'Ajouter un point de couleur' }).click()
  await page.getByRole('spinbutton', { name: 'Opacité du point · valeur' }).fill('40')
  await page.getByRole('spinbutton', { name: 'Rouge RVB · valeur' }).fill('170')
  await page.getByRole('button', { name: 'Point de couleur 1' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Opacité du point · valeur' })).toHaveValue('100')
  await page.getByRole('button', { name: 'Point de couleur 2' }).click()
  await expect(page.getByRole('spinbutton', { name: 'Opacité du point · valeur' })).toHaveValue('40')
  const handle = page.locator('[data-gradient-handle="end"]')
  const box = await handle.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x - 25, box.y - 25, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('spinbutton', { name: 'Angle · valeur' })).not.toHaveValue('0')
})

test('Gaussian feathering gives a smooth centered ramp on a slanted edge', async ({ page }) => {
  await page.goto('/')
  const contours = [[[0.31, 0.2], [0.8, 0.2], [0.8, 0.8], [0.49, 0.8]]
    .map(at => ({ at, in: [0, 0], out: [0, 0] }))]
  await install(page, [
    { id: 'invert', effect: 'invert', target: 'mask', mask: { anchor: 'frame', contours } },
    { id: 'black', effect: 'solid', rgb: [0, 0, 0] },
  ])
  await page.getByRole('button', { name: 'Signal de test' }).click()
  const edge = page.getByRole('spinbutton', { name: 'Bord progressif · valeur' })
  const modes = page.getByRole('group', { name: 'Position du bord progressif' })
  const centered = modes.getByRole('button', { name: 'Centré', exact: true })
  const inside = modes.getByRole('button', { name: 'Intérieur', exact: true })
  const outside = modes.getByRole('button', { name: 'Extérieur', exact: true })
  await expect(centered).toHaveAttribute('aria-pressed', 'true')
  const sample = () => page.getByLabel('Flux vidéo').evaluate(video => {
    if (video.readyState < 2) return null
    const canvas = document.createElement('canvas')
    canvas.width = 97
    canvas.height = 1
    const context = canvas.getContext('2d')
    context.drawImage(video, Math.floor(video.videoWidth * 0.4) - 48, Math.floor(video.videoHeight / 2),
      canvas.width, 1, 0, 0, canvas.width, 1)
    const { data } = context.getImageData(0, 0, canvas.width, 1)
    return Array.from({ length: canvas.width }, (_, index) => data[index * 4])
  })
  const endpoints = async () => {
    const row = await sample()
    return row && [row[0], row.at(-1)]
  }
  await expect.poll(endpoints).toEqual([0, 255])
  await edge.fill('96')
  await expect.poll(async () => (await sample())?.[48]).toBeGreaterThan(115)
  await expect.poll(async () => (await sample())?.[48]).toBeLessThan(140)
  const row = await sample()
  const middle = row.slice(24, 73)
  const steps = middle.slice(1).map((value, index) => value - middle[index])
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1)
  expect(Math.max(...steps)).toBeLessThan(7)
  expect(new Set(middle).size).toBeGreaterThan(35)

  await inside.click()
  await expect(inside).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await sample())?.[24]).toBe(0)
  await expect.poll(async () => (await sample())?.[72]).toBeLessThan(row[72] - 20)
  await outside.click()
  await expect(outside).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await sample())?.[72]).toBe(255)
  await expect.poll(async () => (await sample())?.[24]).toBeGreaterThan(row[24] + 20)
  await expect(edge).toHaveValue('96')

  await centered.click()
  await page.getByRole('spinbutton', { name: 'Opacité · valeur' }).fill('50')
  await expect.poll(async () => (await sample())?.[48]).toBeLessThan(72)
  await expect.poll(async () => (await sample())?.[48]).toBeGreaterThan(56)
  await edge.fill('0')
  await expect.poll(async () => (await endpoints())?.[0]).toBe(0)
  await page.getByRole('button', { name: 'Couleur unie Image entière', exact: true }).click()
  await expect(edge).toBeDisabled()
  await expect(outside).toBeDisabled()
})

test('only the Blur filter shows a radius control and softens the grain', async ({ page }) => {
  await page.goto('/')
  await install(page, [
    { id: 'grain', effect: 'grain', size: 25, roughness: 50, amount: 0 },
    { id: 'gray', effect: 'solid', rgb: [128, 128, 128] },
  ])
  await page.getByRole('button', { name: 'Signal de test' }).click()
  const variation = () => page.getByLabel('Flux vidéo').evaluate(video => {
    if (video.readyState < 2) return null
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const context = canvas.getContext('2d')
    context.drawImage(video, video.videoWidth / 2 - 16, video.videoHeight / 2 - 16, 32, 32, 0, 0, 32, 32)
    const rgba = context.getImageData(0, 0, 32, 32).data
    let difference = 0
    for (let y = 0; y < 32; y++) {
      for (let x = 1; x < 32; x++) {
        const index = 4 * (y * 32 + x)
        difference += Math.abs(rgba[index] - rgba[index - 4])
      }
    }
    return difference / (32 * 31)
  })
  await expect.poll(variation).toBe(0)
  await page.getByRole('spinbutton', { name: 'Quantité · valeur' }).fill('90')
  const blurControl = page.getByRole('spinbutton', { name: /^(flou|rayon) · valeur$/i })
  await expect(blurControl).toHaveCount(0)

  const target = page.getByRole('group', { name: 'Appliquer à' })
  const frame = target.getByRole('button', { name: 'Image entière' })
  const fixed = target.getByRole('button', { name: 'Forme fixe' })
  await expect(target.getByRole('button')).toHaveCount(5)
  await expect(frame).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('slider', { name: 'Opacité', exact: true })).toHaveValue('100')
  await fixed.click()
  await expect(fixed).toHaveAttribute('aria-pressed', 'true')
  await expect(blurControl).toHaveCount(0)
  await expect(page.getByRole('slider', { name: 'Bord progressif' })).toBeEnabled()
  await expect.poll(variation).toBeGreaterThan(8)
  await frame.click()
  await expect.poll(variation).toBeGreaterThan(8)

  await page.getByRole('button', { name: 'Effets', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Flou', exact: true }).click()
  const radius = page.getByRole('spinbutton', { name: 'Rayon · valeur', exact: true })
  await expect(radius).toHaveValue('10')
  await radius.fill('32')
  await expect.poll(variation).toBeLessThan(2)
  await fixed.click()
  await expect(radius).toHaveValue('32')
})

test('Softbox opens by default and the preset buttons switch the editor in both directions', async ({ page }) => {
  await page.goto('/')
  const toolbar = page.getByRole('group', { name: 'Commandes du projet' })
  const trigger = toolbar.getByRole('button', { name: 'Préréglages' })
  const menu = toolbar.getByRole('group', { name: 'Préréglages' })
  const name = page.getByRole('textbox', { name: 'Nom du preset' })
  const layers = page.locator('.layer-list > li')
  const expectPreset = async preset => {
    await expect(name).toHaveValue(preset.name)
    await expect(layers).toHaveCount(preset.layers.length)
    expect(await layers.evaluateAll(items => items.map(item => item.dataset.layerId)))
      .toEqual(preset.layers.map(layer => layer.id))
  }
  const choose = async label => {
    await trigger.click()
    await expect(menu.getByRole('button')).toHaveText(presets.map(({ label }) => label))
    await menu.getByRole('button', { name: label, exact: true }).click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  }

  await expectPreset(softbox)
  await choose('Cathodique')
  await expectPreset(cathodique)
  for (let i = 0; i < 2; i++) {
    await choose('Preset vide')
    await expect(name).toHaveValue('Sans titre')
    await expect(layers).toHaveCount(0)
    await choose('Softbox')
    await expectPreset(softbox)
  }

  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(layers).toHaveCount(0)
  await page.getByRole('button', { name: 'Rétablir', exact: true }).click()
  await expectPreset(softbox)
})

test('deleting the last contour keeps the layer', async ({ page }) => {
  await page.goto('/')
  const surface = page.getByLabel('Surface de dessin Bézier')
  await expect(surface.locator('[data-contour]')).toHaveCount(1)
  await surface.press('Delete')
  await expect(surface.locator('[data-contour]')).toHaveCount(0)
  await expect(page.locator('.layer-list > li')).toHaveCount(softbox.layers.length)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(surface.locator('[data-contour]')).toHaveCount(1)
})
