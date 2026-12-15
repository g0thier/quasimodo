import { expect, test } from '@playwright/test'

test('edits and exports a Bézier mask and rejects a malformed import', async ({ page }) => {
  await page.goto('/')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
  await page.getByRole('button', { name: 'Ajouter un réglage' }).click()
  await page.getByRole('menuitem', { name: 'Courbes' }).click()
  const pen = page.getByRole('button', { name: 'Plume', exact: true })
  await pen.click()
  await expect(pen).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Nouveau tracé', exact: true })).toHaveCount(0)
  const surface = page.getByLabel('Surface de dessin Bézier')
  const targets = page.getByRole('group', { name: 'Appliquer à' })
  const face = targets.getByRole('button', { name: 'Visage', exact: true })
  const fixed = targets.getByRole('button', { name: 'Forme fixe' })
  const reference = page.getByRole('region', { name: 'Visage de référence' })
  const monitor = page.getByRole('region', { name: 'Aperçu caméra' })
  await expect(reference.getByLabel('Surface de dessin Bézier')).toBeVisible()
  await expect(monitor.getByLabel('Surface de dessin Bézier')).toHaveCount(0)
  await expect(monitor.getByText('Aucune source vidéo')).toBeVisible()
  const referenceBounds = await reference.boundingBox()
  const monitorBounds = await monitor.boundingBox()
  expect(referenceBounds.x + referenceBounds.width).toBeLessThanOrEqual(monitorBounds.x)
  const box = await surface.boundingBox()
  const click = (x, y) => page.mouse.click(box.x + x * box.width, box.y + y * box.height)
  await click(0.24, 0.25)
  await expect(surface).toBeFocused()
  await expect(fixed).toBeDisabled()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.32)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.68, box.y + box.height * 0.42, { steps: 4 })
  await page.mouse.up()
  await click(0.44, 0.72)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(surface.locator('.mask-node')).toHaveCount(2)
  await page.getByRole('button', { name: 'Rétablir', exact: true }).click()
  await expect(surface.locator('.mask-node')).toHaveCount(3)
  await click(0.24, 0.25)
  await expect(surface.locator('.mask-path')).toHaveCount(1)
  await expect(surface.locator('.mask-node')).toHaveCount(3)
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  const layers = page.getByRole('region', { name: 'Calques' })
  await expect(layers.getByRole('button', { name: 'Courbes Visage', exact: true })).toBeVisible()
  await fixed.click()
  await expect(fixed).toHaveAttribute('aria-pressed', 'true')
  await expect(layers.getByRole('button', { name: 'Courbes Forme fixe', exact: true })).toBeVisible()
  await expect(surface.locator('.mask-node')).toHaveCount(3)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('a')
  await expect(page.getByRole('button', { name: 'Points' })).toHaveAttribute('aria-pressed', 'true')
  const name = page.getByLabel('Nom du preset')
  await name.fill('Test plume')
  await name.focus()
  await name.evaluate(input => input.setSelectionRange(input.value.length, input.value.length))
  await page.keyboard.press('p')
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
  expect(preset.layers[0].mask.anchor).toBe('face')
  expect(preset.layers[0].mask.contours[0]).toHaveLength(3)
  expect(preset.layers[0].mask.contours[0][1].out[0]).toBeGreaterThan(0.03)
  const input = page.getByLabel('Importer un preset JSON')
  await input.setInputFiles({ name: 'invalide.json', mimeType: 'application/json', buffer: Buffer.from('{') })
  await expect(page.getByText('Le fichier ne contient pas de JSON valide.')).toBeVisible()
  await expect(name).toHaveValue('Test plumep')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
  await input.setInputFiles({ name: 'preset.json', mimeType: 'application/json', buffer: exported })
  await expect(name).toHaveValue('Test plumep')
  await expect(face).toHaveAttribute('aria-pressed', 'true')
  await expect(surface.locator('.mask-node')).toHaveCount(3)
})

test('a Bézier mask limits the tone correction to its region', async ({ page }) => {
  await page.goto('/')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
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
          contours: [[[0.10, 0.2], [0.32, 0.2], [0.32, 0.55], [0.1, 0.55]]
            .map(at => ({ at, in: [0, 0], out: [0, 0] }))] },
      }],
    })),
  })
  await expect.poll(async () => (await sample())?.[0]).toBeGreaterThan(baseline[0] + 60)
  expect(Math.abs((await sample())[1] - baseline[1])).toBeLessThan(5)
  const surface = page.getByLabel('Surface de dessin Bézier')
  await expect(page.getByRole('region', { name: 'Cadre vidéo' }).getByLabel('Surface de dessin Bézier')).toBeVisible()
  await page.getByRole('group', { name: 'Surface de référence' }).getByRole('button', { name: 'Visage', exact: true }).click()
  await expect(surface).toHaveCount(0)
  expect((await sample())[0]).toBeGreaterThan(baseline[0] + 60)

  await page.getByRole('button', { name: 'Cadre vidéo', exact: true }).click()
  await page.getByRole('button', { name: 'Déplacer' }).click()
  const bounds = await surface.boundingBox()
  const x = bounds.x + bounds.width * 0.21
  const y = bounds.y + bounds.height * 0.37
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + bounds.width * 0.24, y, { steps: 4 })
  // The camera reflects the edit before the pointer is released.
  await expect.poll(async () => (await sample())?.[0]).toBeLessThan(baseline[0] + 5)
  await page.mouse.up()
})

test('creates multiple shapes and edits anchors using Illustrator shortcuts', async ({ page }) => {
  await page.goto('/')
  const iconWidths = await page.evaluate(async () => {
    await document.fonts.load('20px "Material Symbols Outlined"')
    const context = document.createElement('canvas').getContext('2d')
    context.font = '20px "Material Symbols Outlined"'
    return ['add_circle', 'do_not_disturb_on', 'rectangle', 'circle', 'filter_alt', 'keyboard', 'window', 'keyboard_command_key',
      'file_export', 'database_upload', 'select', 'rotate_90_degrees_ccw', 'rotate_90_degrees_cw',
      'split_scene', 'split_scene_2', 'format_paint', 'gradient', 'grain', 'brightness_6', 'details',
      'ev_shadow', 'exposure', 'filter_vintage', 'looks', 'filter_b_and_w', 'invert_colors', 'motion_mode', 'network_ping', 'stylus_fountain_pen', 'style', 'content_cut',
      'image', 'background_replace', 'person', 'domino_mask', 'draw_abstract']
      .map(ligature => context.measureText(ligature).width)
  })
  expect(iconWidths.every(width => width >= 19 && width <= 21)).toBe(true)
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
  const fills = page.getByRole('button', { name: 'Remplissage', exact: true })
  const fillMenu = page.getByRole('menu', { name: 'Remplissage' })
  await fills.press('Enter')
  await expect(fillMenu.getByRole('menuitem', { name: 'Couleur unie' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(fillMenu.getByRole('menuitem', { name: 'Dégradé' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Type de dégradé')).toBeVisible()
  await expect(fills).toBeFocused()
  await fills.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)

  await page.getByRole('button', { name: 'Cadre vidéo', exact: true }).click()
  const surface = page.getByLabel('Surface de dessin Bézier')
  const bounds = await surface.boundingBox()
  const at = (x, y) => [bounds.x + bounds.width * x, bounds.y + bounds.height * y]
  async function drag(x1, y1, x2, y2) {
    await page.mouse.move(...at(x1, y1))
    await page.mouse.down()
    await page.mouse.move(...at(x2, y2), { steps: 4 })
    await page.mouse.up()
  }
  await surface.press('m')
  await drag(0.15, 0.2, 0.48, 0.55)
  const contours = surface.locator('[data-contour]')
  await expect(contours).toHaveCount(1)
  await surface.press('l')
  await page.keyboard.down('Shift')
  await drag(0.55, 0.23, 0.73, 0.50)
  await page.keyboard.up('Shift')
  await expect(contours).toHaveCount(2)
  const circle = await contours.nth(1).evaluate(path => {
    const bounds = path.ownerSVGElement.getBoundingClientRect()
    const { width, height } = path.getBBox()
    return { width: width * bounds.width, height: height * bounds.height }
  })
  expect(Math.abs(circle.width - circle.height)).toBeLessThan(2)
  const ellipse = page.getByRole('button', { name: 'Ellipse', exact: true })
  const rectangle = page.getByRole('button', { name: 'Rectangle', exact: true })
  const shapes = page.getByRole('menu', { name: 'Formes' })
  await expect(ellipse).toHaveAttribute('aria-pressed', 'true')
  await expect(rectangle).toHaveCount(0)
  await ellipse.click()
  await expect(shapes.getByRole('menuitemradio', { name: 'Ellipse' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(shapes.getByRole('menuitemradio', { name: 'Rectangle' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(rectangle).toHaveAttribute('aria-pressed', 'true')
  await rectangle.click({ button: 'right' })
  await expect(shapes.getByRole('menuitemradio')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await surface.press('+')
  await expect(rectangle).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.click(...at(0.31, 0.2))
  await expect(surface.locator('.mask-node')).toHaveCount(5)
  await surface.press('-')
  await page.mouse.click(...at(0.31, 0.2))
  await expect(surface.locator('.mask-node')).toHaveCount(4)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(surface.locator('.mask-node')).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Supprimer le contour' })).toHaveCount(0)
  await surface.press('Delete')
  await expect(contours).toHaveCount(1)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(contours).toHaveCount(2)
  await expect(page.locator('.drawing-tools kbd')).toHaveCount(0)
})

test('the pen slot opens by right click, repeated click and keyboard', async ({ page }) => {
  await page.goto('/')
  const pen = page.getByRole('button', { name: 'Plume', exact: true })
  await expect(pen.locator('.material-icon')).toHaveText('stylus_fountain_pen')
  await pen.click({ button: 'right' })
  const menu = page.getByRole('menu', { name: 'Outils de la plume' })
  await expect(menu.getByRole('menuitemradio')).toHaveCount(4)
  await expect(menu.getByRole('menuitemradio', { name: 'Plume' })).toBeFocused()
  await menu.getByRole('menuitemradio', { name: 'Ajouter un point' }).click()
  const add = page.getByRole('button', { name: 'Ajouter un point', exact: true })
  await expect(add).toHaveAttribute('aria-pressed', 'true')
  await expect(menu).toHaveCount(0)

  await page.getByLabel('Surface de dessin Bézier').press('-')
  const remove = page.getByRole('button', { name: 'Supprimer un point', exact: true })
  await expect(remove).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Points', exact: true }).click()
  await remove.click()
  await expect(remove).toHaveAttribute('aria-pressed', 'true')
  await remove.click()
  await expect(menu.getByRole('menuitemradio', { name: 'Convertir le point' }).locator('.material-icon')).toHaveText('network_ping')
  await page.keyboard.press('Escape')
  await remove.press('ArrowDown')
  await expect(menu.getByRole('menuitemradio', { name: 'Supprimer un point' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(remove).toBeFocused()
})

test('the pen starts each contour directly on an existing mask', async ({ page }) => {
  await page.goto('/')
  const surface = page.getByLabel('Surface de dessin Bézier')
  const contours = surface.locator('[data-contour]')
  await expect(contours).toHaveCount(1)
  await surface.press('p')
  const box = await surface.boundingBox()
  const point = (x, y) => [box.x + box.width * x, box.y + box.height * y]
  await page.mouse.move(...point(0.18, 0.22))
  await page.mouse.down()
  await page.mouse.move(...point(0.22, 0.27), { steps: 4 })
  await page.mouse.up()
  await expect(surface.locator('[data-handle="out"]')).toBeVisible()
  await page.mouse.click(...point(0.34, 0.29))
  await page.mouse.click(...point(0.22, 0.40))
  await page.mouse.click(...point(0.18, 0.22))
  await expect(contours).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Fermer le tracé' })).toHaveCount(0)

  await expect(page.getByRole('button', { name: 'Points', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await surface.press('p')
  await page.mouse.click(...point(0.65, 0.24))
  await page.mouse.click(...point(0.78, 0.29))
  await page.mouse.click(...point(0.71, 0.42))
  await page.getByRole('button', { name: 'Fermer le tracé' }).click()
  await expect(contours).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Points', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(contours).toHaveCount(2)
})

test('layers and properties scroll independently below their headers on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 })
  await page.goto('/')
  const filters = page.getByRole('button', { name: 'Ajouter un réglage' })
  for (let i = 0; i < 6; i++) {
    await filters.click()
    await page.getByRole('menuitem', { name: 'Courbes' }).click()
  }
  const layers = page.getByLabel('Liste des calques')
  const properties = page.getByLabel('Options du calque')
  const heading = page.getByRole('heading', { name: 'Propriétés', exact: true })
  const headingBeforeScroll = await heading.boundingBox()
  await layers.evaluate(element => { element.scrollTop = 100 })
  expect(await layers.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  expect(await properties.evaluate(element => element.scrollTop)).toBe(0)
  const before = await layers.evaluate(element => element.scrollTop)
  await properties.evaluate(element => { element.scrollTop = 100 })
  expect(await properties.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
  expect(await layers.evaluate(element => element.scrollTop)).toBe(before)
  expect(await heading.boundingBox()).toEqual(headingBeforeScroll)
  const scrollTop = await properties.evaluate(element => element.getBoundingClientRect().top)
  expect(scrollTop).toBeGreaterThan(headingBeforeScroll.y + headingBeforeScroll.height)
  const headerOverlapsScroller = await heading.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return document.elementsFromPoint(x + width / 2, y + height / 2)
      .some(item => item.closest('.panel-scroll'))
  })
  expect(headerOverlapsScroller).toBe(false)
})

test('opposite-winding contours apply one correction across their union', async ({ page }) => {
  await page.goto('/')
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Réinitialiser la configuration' }).click()
  await page.getByRole('button', { name: 'Signal de test' }).click()
  const sample = () => page.getByLabel('Flux vidéo').evaluate(video => {
    if (video.readyState < 2 || !video.videoWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 1
    const context = canvas.getContext('2d')
    for (const [index, x] of [0.075, 0.175, 0.245, 0.29].entries()) {
      context.drawImage(video, video.videoWidth * x, video.videoHeight * 0.26, 1, 1, index, 0, 1, 1)
    }
    const { data } = context.getImageData(0, 0, 4, 1)
    return [data[0], data[4], data[8], data[12]]
  })
  await expect.poll(sample).not.toBeNull()
  const original = await sample()
  const box = (x1, x2) => [[x1, 0.16], [x2, 0.16], [x2, 0.36], [x1, 0.36]]
    .map(at => ({ at, in: [0, 0], out: [0, 0] }))
  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'contours.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Masque multizone',
      layers: [{ id: 'mask', effect: 'curve', target: 'mask', enabled: true, opacity: 1,
        points: [[0, 0.32], [1, 1]],
        mask: { anchor: 'frame', feather: 0.02, contours: [box(0.04, 0.21), box(0.15, 0.27).reverse()] },
      }],
    })),
  })
  await expect.poll(async () => (await sample())?.[1], { timeout: 8000 }).toBeGreaterThan(original[1] + 45)
  const result = await sample()
  for (let i = 0; i < 3; i++) {
    const expected = 255 * 0.32 + original[i] * 0.68
    expect(Math.abs(result[i] - expected)).toBeLessThan(9)
  }
  expect(Math.abs(result[3] - original[3])).toBeLessThan(5)
})

test('scissors open a closed Bézier path, split it at a second cut and undo both cuts', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'rectangle.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Rectangle',
      layers: [{ id: 'fill', effect: 'solid', target: 'mask', enabled: true, opacity: 1,
        mask: { anchor: 'frame', feather: 0, contours: [[[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]
          .map(at => ({ at, in: [0, 0], out: [0, 0] }))] } }],
    })),
  })
  const surface = page.getByLabel('Surface de dessin Bézier')
  await expect(page.getByRole('region', { name: 'Cadre vidéo' })).toBeVisible()
  const paths = surface.locator('[data-contour]')
  const { x, y, width, height } = await surface.boundingBox()
  const click = (u, v) => page.mouse.click(x + u * width, y + v * height)
  await surface.press('c')
  const scissors = page.getByRole('button', { name: 'Couper', exact: true })
  await expect(scissors).toHaveAttribute('aria-pressed', 'true')
  await expect(scissors.locator('.material-icon')).toHaveText('content_cut')
  await click(0.5, 0.5)
  await expect(paths.first()).toHaveAttribute('d', / Z$/)
  await click(0.5, 0.2)
  await expect(paths).toHaveCount(1)
  await expect(paths.first()).not.toHaveAttribute('d', / Z$/)
  await expect(surface.locator('.mask-node')).toHaveCount(6)
  await click(0.8, 0.8)
  await expect(paths).toHaveCount(2)
  await expect(paths.last()).not.toHaveAttribute('d', / Z$/)
  await page.keyboard.down('Alt')
  await click(0.5, 0.8)
  await page.keyboard.up('Alt')
  await expect(paths).toHaveCount(2)
  await expect(surface.locator('.mask-node')).toHaveCount(5)
  const undo = page.getByRole('button', { name: 'Annuler', exact: true })
  await undo.click()
  await undo.click()
  await expect(paths).toHaveCount(1)
  await expect(paths.first()).not.toHaveAttribute('d', / Z$/)
  await undo.click()
  await expect(paths.first()).toHaveAttribute('d', / Z$/)
})

test('the pen resumes either endpoint of an open contour and closes it in place', async ({ page }) => {
  await page.goto('/')
  const node = at => ({ at, in: [0, 0], out: [0, 0] })
  await page.getByLabel('Importer un preset JSON').setInputFiles({
    name: 'open.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1, name: 'Open',
      layers: [{ id: 'fill', effect: 'solid', target: 'mask', enabled: true, opacity: 1,
        mask: { anchor: 'frame', feather: 0, openContours: [1],
          contours: [[[0.05, 0.05], [0.17, 0.05], [0.08, 0.25]].map(node),
            [[0.7, 0.3], [0.35, 0.28], [0.33, 0.75]].map(node)] } }],
    })),
  })
  const surface = page.getByLabel('Surface de dessin Bézier')
  const paths = surface.locator('[data-contour]')
  await expect(paths).toHaveCount(2)
  const other = await paths.first().getAttribute('d')
  const original = await paths.last().getAttribute('d')
  const { x, y, width, height } = await surface.boundingBox()
  const click = (u, v) => page.mouse.click(x + u * width, y + v * height)
  await surface.press('p')
  await click(0.7, 0.3)
  await expect(surface.locator('.mask-open')).toHaveCount(1)
  await expect(paths).toHaveCount(1)
  await click(0.78, 0.65)
  await click(0.33, 0.75)
  await expect(paths).toHaveCount(2)
  await expect(paths.first()).toHaveAttribute('d', other)
  await expect(paths.last()).toHaveAttribute('d', / Z$/)
  await expect(surface.locator('.mask-node')).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'Points', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(paths.last()).toHaveAttribute('d', original)
  await surface.press('p')
  await click(0.33, 0.75)
  await expect(surface.locator('.mask-open')).toHaveCount(1)
  await surface.press('Escape')
  await expect(paths.last()).toHaveAttribute('d', original)
  await click(0.33, 0.75)
  await click(0.7, 0.3)
  await expect(paths.last()).toHaveAttribute('d', / Z$/)
})
