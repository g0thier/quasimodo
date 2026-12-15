export const invert = {
  label: 'Inverser', icon: 'invert_colors', group: 'Réglages', mode: 15,
  shader: `
    return 1.0 - rgb;
  `,
}
