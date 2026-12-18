import { parsePreset } from 'quasimodo'
import cathodique from './cathodique.json' with { type: 'json' }
import empty from './empty.json' with { type: 'json' }
import softbox from './softbox.json' with { type: 'json' }

export const defaultPreset = parsePreset(softbox)
export const emptyPreset = parsePreset(empty)

export const presets = [
  { label: 'Softbox', preset: defaultPreset },
  { label: 'Cathodique', preset: parsePreset(cathodique) },
  { label: 'Preset vide', preset: emptyPreset },
]
