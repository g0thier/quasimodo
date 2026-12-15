/** @typedef {{label: string, min: number, max: number, value: number, step: number}} NumberControl */

export const number = (label, min, max, value = 0, step = 1) => ({ label, min, max, value, step })
export const signed = label => number(label, -100, 100)
export const edgeWidthControl = number('Bord progressif', 0, 128)
export const edgeModes = {
  outside: { label: 'Extérieur', value: 1 },
  centered: { label: 'Centré', value: 2 },
  inside: { label: 'Intérieur', value: 3 },
}
export const channels = { rgb: 'RVB', red: 'Rouge', green: 'Vert', blue: 'Bleu' }
export const numericDefaults = fields => Object.fromEntries(
  Object.entries(fields ?? {}).map(([key, field]) => [key, field.value]),
)
export const channelValues = (labels, make) => Object.fromEntries(
  Object.keys(labels).map(key => [key, make()]),
)

export const components = ['red', 'green', 'blue']
