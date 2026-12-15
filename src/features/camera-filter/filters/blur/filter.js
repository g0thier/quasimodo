import { number } from '../controls.js'

export const blurPassShader = `
vec3 sampleBlur(vec3 rgb) {
  vec3 sum = rgb * 0.204164;
  sum += (texture(original, uv + stepSize).rgb + texture(original, uv - stepSize).rgb) * 0.180174;
  sum += (texture(original, uv + stepSize * 2.0).rgb +
          texture(original, uv - stepSize * 2.0).rgb) * 0.123832;
  sum += (texture(original, uv + stepSize * 3.0).rgb +
          texture(original, uv - stepSize * 3.0).rgb) * 0.066282;
  sum += (texture(original, uv + stepSize * 4.0).rgb +
          texture(original, uv - stepSize * 4.0).rgb) * 0.027630;
  return sum;
}
`

export const blur = {
  label: 'Flou', icon: 'blur_on', group: 'Effets', mode: 2, fields: { radius: number('Rayon', 0, 32, 10) },
  shader: 'return texture(alternate, uv).rgb;',
}
