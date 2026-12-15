import { pathData, transformNodes } from './geometry.js'
import { effectParameters, layerTypes } from './filters/index.js'
import { effectShader } from './filters/shader.js'
import { histogramFromPixels } from './filters/levels/filter.js'
import { edgeModes } from './filters/controls.js'

const maxGaussianRadius = 16

function gaussianTaps(radius) {
  radius = Math.min(radius, maxGaussianRadius)
  const sigma = radius / 3
  const weights = Array.from({ length: Math.ceil(radius) + 1 },
    (_, offset) => offset === 0 ? 1 : Math.exp(-0.5 * (offset / sigma) ** 2))
  const total = weights[0] + 2 * weights.slice(1).reduce((sum, weight) => sum + weight, 0)
  const taps = [0, weights[0] / total]
  // Pair adjacent texels using linear interpolation so the kernel covers every pixel.
  for (let offset = 1; offset < weights.length; offset += 2) {
    const next = weights[offset + 1] ?? 0
    const pair = weights[offset] + next
    if (pair > 0) taps.push(offset + next / pair, pair / total)
  }
  return new Float32Array(taps)
}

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
uniform sampler2D original, alternate, mask, curve, softMask;
uniform int mode, region, edgeMode;
uniform int gaussianTapCount;
uniform vec2 gaussianTaps[${Math.ceil(maxGaussianRadius / 2) + 1}];
uniform vec2 stepSize;
uniform float opacity;
${effectShader}

float personCoverage(float value) {
  return smoothstep(0.23, 0.77, value);
}

void main() {
  vec3 rgb = texture(original, uv).rgb;
  if (mode == -2) {
    pixel = vec4(personCoverage(rgb.r), 0.0, 0.0, 1.0);
    return;
  }
  if (mode == -1) {
    float coverage = rgb.r * gaussianTaps[0].y;
    for (int i = 1; i < gaussianTapCount; i++) {
      vec2 offset = gaussianTaps[i].x * stepSize;
      coverage += gaussianTaps[i].y * (texture(original, uv - offset).r + texture(original, uv + offset).r);
    }
    pixel = vec4(coverage, 0.0, 0.0, 1.0);
    return;
  }
  if (mode == 0) { pixel = vec4(rgb, 1.0); return; }
  if (mode == 1) {
    pixel = vec4(sampleBlur(rgb), 1.0);
    return;
  }
  float amount = opacity;
  if (region != 0) {
    vec2 maskUV = vec2(uv.x, 1.0 - uv.y);
    float coverage = texture(mask, maskUV).r;
    if (region != 3) coverage = personCoverage(coverage);
    if (region == 2) coverage = 1.0 - coverage;
    if (edgeMode != 0) {
      float softened = texture(softMask, maskUV).r;
      if (region == 2) softened = 1.0 - softened;
      if (edgeMode == ${edgeModes.outside.value}) coverage = max(coverage, smoothstep(0.0, 0.5, softened));
      else if (edgeMode == ${edgeModes.inside.value}) coverage = min(coverage, smoothstep(0.5, 1.0, softened));
      else coverage = softened;
    }
    amount *= coverage;
  }
  vec3 adjusted = applyEffect(rgb, amount);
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
    ['original', 'alternate', 'mask', 'curve', 'softMask', 'mode', 'region', 'edgeMode', 'stepSize', 'p[0]',
      'resolution', 'time', 'opacity', 'gaussianTapCount', 'gaussianTaps[0]']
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
  const maskTargets = new Map()
  const maskCanvas = document.createElement('canvas')
  const maskContext = maskCanvas.getContext('2d', { alpha: false })
  let width = 0
  let height = 0
  let videoWidth = 0
  let videoHeight = 0
  let maskUploaded
  let curveUploaded
  const histogramTarget = { texture: texture(0), frame: gl.createFramebuffer(), width: 96, height: 54 }
  const histogramPixels = new Uint8Array(histogramTarget.width * histogramTarget.height * 4)
  let lastHistogram
  let histogramTime = -Infinity
  let clock = 0
  const parameters = new Float32Array(12)
  bind(0, histogramTarget.texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, histogramTarget.width, histogramTarget.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.bindFramebuffer(gl.FRAMEBUFFER, histogramTarget.frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, histogramTarget.texture, 0)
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
    maskCanvas.width = width
    maskCanvas.height = height
    shapeUploaded = undefined
  }

  function draw(mode, input, target = null, { alternate, mask: maskTexture, region = 0, opacity = 1,
    step = [0, 0], values = [], softMask, edgeMode = 0, taps } = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null)
    gl.viewport(0, 0, target?.width ?? width, target?.height ?? height)
    bind(0, input)
    bind(1, alternate ?? input)
    bind(2, maskTexture ?? shapeTexture)
    bind(3, curveTexture)
    bind(4, softMask ?? shapeTexture)
    gl.uniform1i(uniforms.original, 0)
    gl.uniform1i(uniforms.alternate, 1)
    gl.uniform1i(uniforms.mask, 2)
    gl.uniform1i(uniforms.curve, 3)
    gl.uniform1i(uniforms.softMask, 4)
    gl.uniform1i(uniforms.mode, mode)
    gl.uniform1i(uniforms.region, region)
    gl.uniform1i(uniforms.edgeMode, edgeMode)
    gl.uniform1f(uniforms.opacity, opacity)
    gl.uniform2fv(uniforms.stepSize, step)
    if (taps) {
      gl.uniform1i(uniforms.gaussianTapCount, taps.length / 2)
      gl.uniform2fv(uniforms['gaussianTaps[0]'], taps)
    }
    if (mode >= 3) {
      parameters.fill(0)
      parameters.set(values)
      gl.uniform1fv(uniforms['p[0]'], parameters)
      gl.uniform2f(uniforms.resolution, width, height)
      gl.uniform1f(uniforms.time, clock / 1000)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function blurred(input, distance) {
    draw(1, input, targets[2], { step: [distance / (4 * width), 0] })
    draw(1, targets[2].texture, targets[3], { step: [0, distance / (4 * height)] })
    return targets[3].texture
  }

  function maskTarget(scale, pass) {
    const key = `${scale}:${pass}`
    if (!maskTargets.has(key)) maskTargets.set(key, { texture: texture(0), frame: gl.createFramebuffer() })
    const target = maskTargets.get(key)
    const passWidth = Math.max(1, Math.floor(width / scale))
    const passHeight = Math.max(1, Math.floor(height / scale))
    if (target.width === passWidth && target.height === passHeight) return target
    target.width = passWidth
    target.height = passHeight
    bind(0, target.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, passWidth, passHeight, 0, gl.RED, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0)
    return target
  }

  function featheredMask(input, radius, segmented) {
    // Halve the resolution in steps for wider edges while keeping the samples adjacent.
    const scale = Math.max(1, 2 ** Math.ceil(Math.log2(radius / maxGaussianRadius)))
    let source = input
    for (let level = 2; level <= scale; level *= 2) {
      const reduced = maskTarget(level, 'source')
      draw(level === 2 && segmented ? -2 : 0, source, reduced)
      source = reduced.texture
    }
    if (scale === 1 && segmented) {
      const coverage = maskTarget(1, 'source')
      draw(-2, source, coverage)
      source = coverage.texture
    }

    const horizontal = maskTarget(scale, 'horizontal')
    const vertical = maskTarget(scale, 'vertical')
    draw(-1, source, horizontal, {
      step: [1 / horizontal.width, 0], taps: gaussianTaps(radius * horizontal.width / width),
    })
    draw(-1, horizontal.texture, vertical, {
      step: [0, 1 / vertical.height], taps: gaussianTaps(radius * vertical.height / height),
    })
    return vertical.texture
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
    maskContext.fillStyle = 'white'
    const scale = new DOMMatrix([w, 0, 0, h, 0, 0])
    // Fill each path independently so opposite winding directions still contribute to one mask.
    mask.contours.forEach((points, index) => {
      const path = new Path2D()
      path.addPath(new Path2D(pathData(transformNodes(points, face), !mask.openContours?.includes(index))), scale)
      maskContext.fill(path)
    })
    bind(2, shapeTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas)
  }

  return {
    render(video, layers, { face, faceStrength, person, now = 0, histogramLayer, onHistogram }) {
      clock = now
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
      for (let i = layers.length - 1; i >= 0; i--) {
        const layer = layers[i]
        if (layer.id === histogramLayer && onHistogram &&
          (lastHistogram !== histogramLayer || now - histogramTime >= 250)) {
          draw(0, current, histogramTarget)
          gl.readPixels(0, 0, histogramTarget.width, histogramTarget.height, gl.RGBA, gl.UNSIGNED_BYTE, histogramPixels)
          onHistogram({ id: layer.id, bins: histogramFromPixels(histogramPixels) })
          lastHistogram = histogramLayer
          histogramTime = now
        }
        if (!layer.enabled || !layer.opacity) continue
        const target = targets[index]
        const isFace = layer.mask?.anchor === 'face'
        const segmented = layer.target === 'person' || layer.target === 'background'
        const fallback = !person && layer.target === 'background' && layer.effect === 'blur'
        if (layer.target === 'mask' && !layer.mask.contours.length) continue
        if ((segmented && !person && !fallback) || (isFace && !face)) continue
        if (layer.target === 'mask') shape(layer.mask, isFace ? face : null)
        const options = {
          region: fallback ? 0 : ['frame', 'person', 'background', 'mask'].indexOf(layer.target),
          mask: segmented ? personTexture : shapeTexture,
          opacity: fallback ? 1 : layer.opacity * (isFace ? faceStrength : 1),
        }
        if (options.region !== 0 && layer.edgeWidth > 0) {
          options.softMask = featheredMask(options.mask, layer.edgeWidth, segmented)
          options.edgeMode = edgeModes[layer.edgeMode].value
        }

        if (layer.effect === 'blur') {
          if (!layer.radius) continue
          draw(2, current, target, { ...options, alternate: blurred(current, layer.radius * height / 720) })
        } else {
          const filter = layerTypes[layer.effect]
          if (filter.lookup) {
            if (!curves.has(layer)) curves.set(layer, filter.lookup(layer))
            const lookup = curves.get(layer)
            if (curveUploaded !== lookup) {
              bind(3, curveTexture)
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lookup)
              curveUploaded = lookup
            }
          }
          draw(filter.mode, current, target, { ...options, values: effectParameters(layer, isFace ? face : null) })
        }
        current = target.texture
        index = 1 - index
      }
      draw(0, current)
    },
    dispose() {
      for (const target of [...targets, ...maskTargets.values()]) {
        gl.deleteFramebuffer(target.frame)
        gl.deleteTexture(target.texture)
      }
      for (const value of [videoTexture, personTexture, shapeTexture, curveTexture]) gl.deleteTexture(value)
      gl.deleteFramebuffer(histogramTarget.frame)
      gl.deleteTexture(histogramTarget.texture)
      gl.deleteBuffer(vertices)
      gl.deleteProgram(program)
    },
  }
}
