export function invalid(field) {
  throw new TypeError(`Preset invalide · ${field}`)
}

export function number(value, [min, max], field) {
  if (!Number.isFinite(value) || value < min || value > max) invalid(field)
  return value
}

export function pair(value, range, field) {
  if (!Array.isArray(value) || value.length !== 2) invalid(field)
  return value.map(coordinate => number(coordinate, range, field))
}

export function requireFlag(value, field) {
  if (typeof value !== 'boolean') invalid(field)
  return value
}

export function parseNumbers(value, fields, prefix) {
  return Object.fromEntries(Object.entries(fields ?? {}).map(([key, field]) => [
    key, number(value?.[key] ?? field.value, [field.min, field.max], prefix + '.' + key),
  ]))
}

export function parseGroup(value, labels, parse) {
  return Object.fromEntries(Object.keys(labels).map(key => [key, parse(value?.[key])]))
}

export function parseRGB(value) {
  if (!Array.isArray(value) || value.length !== 3) invalid('rgb')
  return value.map(channel => Math.round(number(channel, [0, 255], 'rgb')))
}

