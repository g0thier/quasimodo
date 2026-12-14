import { pathData, transformNodes } from './geometry.js'
import { buildCurve } from './preset.js'

const vertexSource = `#version 300 es
layout(location = 0) in vec2 corner;
out vec2 uv;
void main() {
  uv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`

const fragmentSource = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D original, alternate, mask, curve;
uniform int mode, region;
uniform vec2 stepSize;
uniform vec4 color;
uniform float opacity;
const vec3 luma = vec3(0.2126, 0.7152, 0.0722);

vec3 colorGrade(vec3 rgb) {
  float y = dot(rgb, luma);
  float hue = radians(color.x);
  float u = rgb.b - y;
  float v = rgb.r - y;
  float c = cos(hue), s = sin(hue);
  float b = (c * u - s * v) * (1.0 + color.y);
  float r = (s * u + c * v) * (1.0 + color.y);
  vec3 shifted = vec3(r, -(luma.r * r + luma.b * b) / luma.g, b);
  float shadows = mix(1.0, 1.0 - smoothstep(0.16, 0.7, y), color.w);
  return y + shifted + color.z * shadows * vec3(0.13, 0.028, -0.13);
}

void main() {
  vec3 rgb = texture(original, uv).rgb;
  if (mode == 0) { pixel = vec4(rgb, 1.0); return; }
  if (mode == 1) {
    vec3 sum = rgb * 0.204164;
    sum += (texture(original, uv + stepSize).rgb + texture(original, uv - stepSize).rgb) * 0.180174;
    sum += (texture(original, uv + stepSize * 2.0).rgb +
            texture(original, uv - stepSize * 2.0).rgb) * 0.123832;
    sum += (texture(original, uv + stepSize * 3.0).rgb +
            texture(original, uv - stepSize * 3.0).rgb) * 0.066282;
    sum += (texture(original, uv + stepSize * 4.0).rgb +
            texture(original, uv - stepSize * 4.0).rgb) * 0.027630;
    pixel = vec4(sum, 1.0);
    return;
  }
  float amount = opacity;
  if (region == 1 || region == 2) {
    float person = smoothstep(0.23, 0.77, texture(mask, vec2(uv.x, 1.0 - uv.y)).r);
    amount *= region == 1 ? person : 1.0 - person;
  }
  if (region == 3) amount *= texture(mask, vec2(uv.x, 1.0 - uv.y)).r;
  vec3 adjusted = texture(alternate, uv).rgb;
  if (mode == 3) {
    float y = dot(rgb, luma);
    float next = texture(curve, vec2((y * 255.0 + 0.5) / 256.0, 0.5)).r;
    adjusted = rgb + (next - y);
  }
  if (mode == 4) adjusted = colorGrade(rgb);
  pixel = vec4(mix(rgb, clamp(adjusted, 0.0, 1.0), amount), 1.0);
}`

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false,
    depth: false, stencil: false, preserveDrawingBuffer: true })
  if (!gl) throw new Error('WebGL 2 est indisponible')
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    const error = gl.getShaderInfoLog(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(error)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const vertices = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.enableVertexAttribArray(0)
  const uniforms = Object.fromEntries(
    ['original', 'alternate', 'mask', 'curve', 'mode', 'region', 'stepSize', 'color', 'opacity']
      .map(name => [name, gl.getUniformLocation(program, name)]),
  )

  function texture(unit) {
    const value = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, value)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
    return value
  }

  const videoTexture = texture(0)
  const personTexture = texture(2)
  const shapeTexture = texture(2)
  const curveTexture = texture(3)
  const targets = Array.from({ length: 4 }, (_, index) => ({
    texture: texture(0), frame: gl.createFramebuffer(), scale: index < 2 ? 1 : 0.5,
  }))
  const maskCanvas = document.createElement('canvas')
  const maskContext = maskCanvas.getContext('2d', { alpha: false })
  let width = 0
  let height = 0
  let videoWidth = 0
  let videoHeight = 0
  let maskUploaded
  let curveUploaded
  let shapeUploaded
  let shapeFace
  const curves = new WeakMap()
  const maskKeys = new WeakMap()

  function bind(unit, value) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, value)
  }

  function resize() {
    width = canvas.width
    height = canvas.height
    for (const target of targets) {
      bind(0, target.texture)
      target.width = Math.max(1, Math.ceil(width * target.scale))
      target.height = Math.max(1, Math.ceil(height * target.scale))
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0)
    }
    maskCanvas.width = Math.max(1, Math.round(width / 3))
    maskCanvas.height = Math.max(1, Math.round(height / 3))
    shapeUploaded = undefined
  }

  function draw(mode, input, target = null, { alternate, mask: maskTexture, region = 0, opacity = 1,
    step = [0, 0], color = [0, 0, 0, 0] } = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
    gl.viewport(0, 0, target?.width ?? width, target?.height ?? height)
    bind(0, input)
    bind(1, alternate ?? input)
    bind(2, maskTexture ?? shapeTexture)
    bind(3, curveTexture)
    gl.uniform1i(uniforms.original, 0)
    gl.uniform1i(uniforms.alternate, 1)
    gl.uniform1i(uniforms.mask, 2)
    gl.uniform1i(uniforms.curve, 3)
    gl.uniform1i(uniforms.mode, mode)
    gl.uniform1i(uniforms.region, region)
    gl.uniform1f(uniforms.opacity, opacity)
    gl.uniform2fv(uniforms.stepSize, step)
    gl.uniform4fv(uniforms.color, color)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function shape(mask, face) {
    if (!maskKeys.has(mask)) maskKeys.set(mask, JSON.stringify(mask))
    const key = maskKeys.get(mask)
    if (key === shapeUploaded && face === shapeFace) return
    shapeUploaded = key
    shapeFace = face
    const { width: w, height: h } = maskCanvas
    maskContext.fillStyle = 'black'
    maskContext.fillRect(0, 0, w, h)
    const points = transformNodes(mask.points, face)
    const path = new Path2D()
    path.addPath(new Path2D(pathData(points)), new DOMMatrix([w, 0, 0, h, 0, 0]))
    const blur = Math.min(w, h) * mask.feather
    maskContext.save()
    maskContext.fillStyle = 'white'
    if ('filter' in maskContext) maskContext.filter = `blur(${blur}px)`
    else {
      maskContext.shadowColor = 'white'
      maskContext.shadowBlur = blur
    }
    maskContext.fill(path)
    maskContext.restore()
    bind(2, shapeTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas)
  }

  return {
    render(video, layers, { face, faceStrength, person }) {
      if (canvas.width !== width || canvas.height !== height) resize()
      bind(0, videoTexture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      if (videoWidth !== video.videoWidth || videoHeight !== video.videoHeight) {
        videoWidth = video.videoWidth
        videoHeight = video.videoHeight
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      if (person && person !== maskUploaded) {
        bind(2, personTexture)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, person.width, person.height, 0, gl.RED, gl.UNSIGNED_BYTE, person.bytes)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
        maskUploaded = person
      }

      let current = videoTexture
      let index = 0
      for (const layer of layers) {
        if (!layer.enabled || !layer.opacity) continue
        const target = targets[index]
        const isFace = layer.mask?.anchor === 'face'
        const segmented = layer.target === 'person' || layer.target === 'background'
        const fallback = !person && layer.target === 'background' && layer.effect === 'blur'
        if ((segmented && !person && !fallback) || (isFace && !face)) continue
        if (layer.target === 'mask') shape(layer.mask, isFace ? face : null)
        const options = {
          region: fallback ? 0 : ['frame', 'person', 'background', 'mask'].indexOf(layer.target),
          mask: segmented ? personTexture : shapeTexture,
          opacity: fallback ? 1 : layer.opacity * (isFace ? faceStrength : 1),
        }

        if (layer.effect === 'blur') {
          if (!layer.radius) continue
          const radius = layer.radius * height / 720
          draw(1, current, targets[2], { step: [radius / (4 * width), 0] })
          draw(1, targets[2].texture, targets[3], { step: [0, radius / (4 * height)] })
          draw(2, current, target, { ...options, alternate: targets[3].texture })
        } else if (layer.effect === 'curve') {
          if (!curves.has(layer.points)) curves.set(layer.points, buildCurve(layer.points))
          const lookup = curves.get(layer.points)
          if (curveUploaded !== lookup) {
            bind(3, curveTexture)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 1, 0, gl.RED, gl.UNSIGNED_BYTE, lookup)
            curveUploaded = lookup
          }
          draw(3, current, target, options)
        } else {
          const { hue, saturation, warmth, shadows } = layer
          draw(4, current, target, { ...options, color: [hue, saturation, warmth, Number(shadows)] })
        }
        current = target.texture
        index = 1 - index
      }
      draw(0, current)
    },
    dispose() {
      for (const target of targets) {
        gl.deleteFramebuffer(target.frame)
        gl.deleteTexture(target.texture)
      }
      for (const value of [videoTexture, personTexture, shapeTexture, curveTexture]) gl.deleteTexture(value)
      gl.deleteBuffer(vertices)
      gl.deleteProgram(program)
    },
  }
}
