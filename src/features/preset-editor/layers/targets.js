export const layerTargets = [
  { target: 'frame', icon: 'image', label: 'Image entière' },
  { target: 'background', icon: 'background_replace', label: 'Arrière-plan' },
  { target: 'person', icon: 'person', label: 'Personne' },
  { target: 'mask', anchor: 'face', icon: 'domino_mask', label: 'Visage' },
  { target: 'mask', anchor: 'frame', icon: 'draw_abstract', label: 'Forme fixe' },
]

export function getLayerTarget(layer) {
  const anchor = layer.target === 'mask' ? layer.mask.anchor : undefined
  return layerTargets.find(choice => choice.target === layer.target && choice.anchor === anchor)
}
