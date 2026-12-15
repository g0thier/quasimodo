import { pathData, transformNodes } from './geometry.js'
import { effectParameters, layerTypes } from './filters/index.js'
import { effectShader } from './filters/shader.js'
import { histogramFromPixels } from './filters/levels/filter.js'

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
uniform float opacity;
${effectShader}

void main() {
  vec3 rgb = texture(original, uv).rgb;
  if (mode == 0) { pixel = vec4(rgb, 1.0); return; }
  if (mode == 1) {
    pixel = vec4(sampleBlur(rgb), 1.0);
    return;
  }
  float amount = opacity;
  if (region == 1 || region == 2) {
    float person = smoothstep(0.23, 0.77, texture(mask, vec2(uv.x, 1.0 - uv.y)).r);
    amount *= region == 1 ? person : 1.0 - person;
  }
  if (region == 3) amount *= texture(mask, vec2(uv.x, 1.0 - uv.y)).r;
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
    ['original', 'alternate', 'mask', 'curve', 'mode', 'region', 'stepSize', 'p[0]', 'resolution', 'time', 'opacity']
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
  const unionCanvas = document.createElement('canvas')
  const unionContext = unionCanvas.getContext('2d')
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
    maskCanvas.width = Math.max(1, Math.round(width / 3))
    maskCanvas.height = Math.max(1, Math.round(height / 3))
    shapeUploaded = undefined
  }

  function draw(mode, input, target = null, { alternate, mask: maskTexture, region = 0, opacity = 1,
    step = [0, 0], values = [] } = {}) {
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
    if (mode >= 3) {
      parameters.fill(0)
      parameters.set(values)
      gl.uniform1fv(uniforms['p[0]'], parameters)
      gl.uniform2f(uniforms.resolution, width, height)
      gl.uniform1f(uniforms.time, clock / 1000)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  function blurred(input, radius) {
    const distance = radius * height / 720
    draw(1, input, targets[2], { step: [distance / (4 * width), 0] })
    draw(1, targets[2].texture, targets[3], { step: [0, distance / (4 * height)] })
    return targets[3].texture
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
    const scale = new DOMMatrix([w, 0, 0, h, 0, 0])
    const paths = mask.contours.map((points, index) => {
      const path = new Path2D()
      path.addPath(new Path2D(pathData(transformNodes(points, face), !mask.openContours?.includes(index))), scale)
      return path
    })
    if (paths.length > 1) {
      if (unionCanvas.width !== w || unionCanvas.height !== h) {
        unionCanvas.width = w
        unionCanvas.height = h
      }
      unionContext.clearRect(0, 0, w, h)
      unionContext.fillStyle = 'white'
      // Each path keeps its own winding rule. Overlapping paths contribute to one mask.
      for (const path of paths) unionContext.fill(path)
    }
    const blur = Math.min(w, h) * mask.feather
    maskContext.save()
    maskContext.fillStyle = 'white'
    if ('filter' in maskContext) maskContext.filter = `blur(${blur}px)`
    else {
      maskContext.shadowColor = 'white'
      maskContext.shadowBlur = blur
    }
    if (paths.length === 1) maskContext.fill(paths[0])
    else maskContext.drawImage(unionCanvas, 0, 0)
    maskContext.restore()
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

        if (layer.effect === 'blur') {
          if (!layer.radius) continue
          draw(2, current, target, { ...options, alternate: blurred(current, layer.radius) })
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
          draw(filter.mode, current, target, {
            ...options, values: effectParameters(layer, isFace ? face : null),
          })
        }
        current = target.texture
        if (layer.target !== 'mask' && layer.effect !== 'blur' && layer.blur) {
          const destination = targets[1 - index]
          draw(2, current, destination, { ...options, alternate: blurred(current, layer.blur) })
          current = destination.texture
        } else {
          index = 1 - index
        }
      }
      draw(0, current)
    },
    dispose() {
      for (const target of targets) {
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
