import { layerTypes } from './index.js'
import { blurPassShader } from './blur/filter.js'

const definitions = Object.entries(layerTypes)
const helpers = definitions.map(([, filter]) => filter.shaderHelpers ?? '').join('\n')
const cases = definitions.map(([name, filter]) => `  if (mode == ${filter.mode}) return filter_${name}(rgb, alpha);`).join('\n')
const functions = definitions.map(([name, filter]) => `
vec3 filter_${name}(vec3 rgb, inout float alpha) {
${filter.shader}
}`).join('\n')

export const effectShader = `
uniform float p[12];
uniform vec2 resolution;
uniform float time;
const vec3 luma = vec3(0.2126, 0.7152, 0.0722);

vec3 toHSV(vec3 c) {
  vec4 k = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 q = c.g < c.b ? vec4(c.bg, k.wz) : vec4(c.gb, k.xy);
  vec4 r = c.r < q.x ? vec4(q.xyw, c.r) : vec4(c.r, q.yzx);
  float d = r.x - min(r.w, r.y);
  return vec3(abs(r.z + (r.w - r.y) / (6.0 * d + 1e-7)), d / (r.x + 1e-7), r.x);
}

vec3 fromHSV(vec3 hsv) {
  vec3 shape = abs(fract(hsv.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return hsv.z * mix(vec3(1.0), clamp(shape - 1.0, 0.0, 1.0), hsv.y);
}

vec4 lookup(float value) {
  return texture(curve, vec2((clamp(value, 0.0, 1.0) * 255.0 + 0.5) / 256.0, 0.5));
}

${helpers}
${blurPassShader}
${functions}

vec3 applyEffect(vec3 rgb, inout float alpha) {
${cases}
  return rgb;
}
`
