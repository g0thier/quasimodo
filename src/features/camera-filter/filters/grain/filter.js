import { number } from '../controls.js'

const grainShaderHelpers = `
float randomValue(vec2 at) {
  vec3 seed = fract(vec3(at.x, at.y, at.x) * .1031 + floor(time * 24.0) * .01371);
  seed += dot(seed, seed.yzx + 33.33);
  return fract((seed.x + seed.y) * seed.z) - .5;
}

float grainNoise(vec2 at) {
  vec2 cell = floor(at);
  vec2 weight = smoothstep(vec2(0.0), vec2(1.0), fract(at));
  float top = mix(randomValue(cell), randomValue(cell + vec2(1.0, 0.0)), weight.x);
  float bottom = mix(randomValue(cell + vec2(0.0, 1.0)), randomValue(cell + vec2(1.0, 1.0)), weight.x);
  return mix(top, bottom, weight.y);
}
`

export const grain = {
  label: 'Grain', icon: 'grain', group: 'Effets', mode: 7, fields: {
    amount: number('Quantité', 0, 100, 25), size: number('Taille', 0, 100, 25), roughness: number('Cassure', 0, 100, 50),
  },
  shaderHelpers: grainShaderHelpers,
  shader: `
    float y = dot(rgb, luma);
    float size = max(1.0, mix(1.2, 6.0, p[1] * .01) * resolution.y / 720.0);
    vec2 at = gl_FragCoord.xy / size;
    float broad = grainNoise(at);
    float sharp = grainNoise(at * 2.7 + vec2(17.0, 38.0));
    float noise = (broad + sharp * p[2] * .012) * .007 * p[0];
    return rgb + vec3(noise * (1.0 - y * .48));
  `,
}
