import { channelValues, channels, components, number, numericDefaults } from '../controls.js'
import { invalid, parseGroup, parseNumbers } from '../validation.js'

export const levelControls = {
  inputBlack: number('Noir en entrée', 0, 254), gamma: number('Gamma', 0.1, 9.99, 1, 0.01),
  inputWhite: number('Blanc en entrée', 1, 255, 255), outputBlack: number('Noir en sortie', 0, 255),
  outputWhite: number('Blanc en sortie', 0, 255, 255),
}

const clamp = value => Math.max(0, Math.min(1, value))

export function mapLevel(value, settings) {
  const { inputBlack, inputWhite, gamma, outputBlack, outputWhite } = settings
  const input = clamp((value * 255 - inputBlack) / (inputWhite - inputBlack))
  return (outputBlack + (outputWhite - outputBlack) * input ** (1 / gamma)) / 255
}

export function histogramFromPixels(pixels, bins = 64) {
  const result = { rgb: Array(bins).fill(0), red: Array(bins).fill(0), green: Array(bins).fill(0), blue: Array(bins).fill(0) }
  const index = value => Math.min(bins - 1, Math.floor(value * bins / 256))
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i], green = pixels[i + 1], blue = pixels[i + 2]
    result.red[index(red)]++
    result.green[index(green)]++
    result.blue[index(blue)]++
    result.rgb[index(red * 0.2126 + green * 0.7152 + blue * 0.0722)]++
  }
  return result
}

export function buildLevelsLookup(layer) {
  const pixels = new Uint8Array(256 * 4)
  for (let i = 0; i < 256; i++) {
    for (let c = 0; c < 3; c++) {
      pixels[i * 4 + c] = Math.round(255 * mapLevel(mapLevel(i / 255, layer.channels.rgb), layer.channels[components[c]]))
    }
    pixels[i * 4 + 3] = 255
  }
  return pixels
}

export const levels = {
  label: 'Niveaux', icon: 'stacked_bar_chart', group: 'Réglages', mode: 10,
  defaults: () => ({ channels: channelValues(channels, () => numericDefaults(levelControls)) }),
  parse: layer => ({ channels: parseGroup(layer.channels, channels, value => {
    const parsed = parseNumbers(value, levelControls, 'levels')
    if (parsed.inputBlack >= parsed.inputWhite) invalid('levels.input')
    return parsed
  }) }),
  lookup: buildLevelsLookup,
  shader: `
    return vec3(lookup(rgb.r).r, lookup(rgb.g).g, lookup(rgb.b).b);
  `,
}
