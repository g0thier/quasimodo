import { useRef, useState } from 'react'
import { transformPoint } from '../../geometry.js'
import { ColorControls, Choice, ValueControl } from '../../../preset-editor/Controls.jsx'
import './styles.css'

const rgba = stop => `rgba(${stop.color.join(',')},${stop.opacity}) ${stop.position * 100}%`

export function GradientProperties({ layer, onChange, onPreview, onCancel, frame, dimensions }) {
  const [selected, setSelected] = useState(0)
  const index = Math.min(selected, layer.stops.length - 1)
  const stop = layer.stops[index]
  const bar = useRef(null)
  const drag = useRef(null)
  const [width, height] = dimensions
  const [x, y] = transformPoint(layer.start, frame)
  const [endX, endY] = transformPoint(layer.end, frame)
  const dx = (endX - x) * width
  const dy = (endY - y) * height
  const angleValue = Math.round(Math.atan2(dy, dx) * 180 / Math.PI)

  function updateStop(stops, at, patch) {
    const position = patch.position
    if (position !== undefined) {
      patch = { ...patch, position: Math.max(stops[at - 1]?.position ?? 0,
        Math.min(stops[at + 1]?.position ?? 1, position)) }
    }
    return { stops: stops.map((item, i) => i === at ? { ...item, ...patch } : item) }
  }

  function edit(patch) {
    onChange(updateStop(layer.stops, index, patch))
  }

  function setPosition(event, commit = false) {
    const action = drag.current
    if (action?.pointer !== event.pointerId) return
    const bounds = bar.current.getBoundingClientRect()
    if (event.clientX !== action.x || action.moved) {
      action.moved = true
      const patch = updateStop(action.stops, action.index, { position: (event.clientX - bounds.left) / bounds.width })
      if (commit) onChange(patch)
      else onPreview(patch)
    }
    if (commit) drag.current = null
  }

  function add() {
    const neighbor = index < layer.stops.length - 1 ? index + 1 : index - 1
    const position = (stop.position + layer.stops[neighbor].position) / 2
    const at = Math.max(index, neighbor)
    const stops = [...layer.stops]
    stops.splice(at, 0, { ...stop, position })
    setSelected(at)
    onChange({ stops })
  }

  return <>
    <Choice label="Type de dégradé" value={layer.gradientType} options={{ linear: 'Linéaire', radial: 'Radial' }}
      onChange={gradientType => onChange({ gradientType })} />
    <div className="gradient-bar" ref={bar}
      style={{ backgroundImage: `linear-gradient(to right, ${layer.stops.map(rgba).join(', ')})` }}
      onPointerMove={setPosition} onPointerUp={event => setPosition(event, true)} onPointerCancel={() => { drag.current = null; onCancel() }}>
      {layer.stops.map((marker, i) => <button key={i} type="button" aria-label={`Point de couleur ${i + 1}`}
        aria-pressed={index === i} style={{ left: `${marker.position * 100}%`, backgroundColor: `rgb(${marker.color.join(',')})` }}
        onClick={() => setSelected(i)} onPointerDown={event => {
          setSelected(i)
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = { pointer: event.pointerId, index: i, x: event.clientX, stops: layer.stops }
        }} />)}
    </div>
    <div className="gradient-actions">
      <button type="button" onClick={add} disabled={layer.stops.length >= 32}>Ajouter un point de couleur</button>
      <button type="button" disabled={layer.stops.length <= 2} onClick={() => {
        onChange({ stops: layer.stops.filter((_, i) => i !== index) })
        setSelected(Math.max(0, index - 1))
      }}>Supprimer le point</button>
    </div>
    <ValueControl label="Position du point" min={0} max={100} unit="%" value={Math.round(stop.position * 100)}
      onChange={position => edit({ position: position / 100 })} />
    <ValueControl label="Opacité du point" min={0} max={100} unit="%" value={Math.round(stop.opacity * 100)}
      onChange={opacity => edit({ opacity: opacity / 100 })} />
    <ColorControls value={stop.color} onChange={color => edit({ color })} label="Couleur du point" />
    <ValueControl label="Angle" min={-180} max={180} unit="°" value={angleValue} onChange={degrees => {
      const length = Math.hypot(dx, dy) || width / 2
      const radians = degrees * Math.PI / 180
      onChange({ end: transformPoint([x + Math.cos(radians) * length / width,
        y + Math.sin(radians) * length / height], frame, true) })
    }} />
    <button type="button" onClick={() => onChange({
      stops: [...layer.stops].reverse().map(item => ({ ...item, position: 1 - item.position })),
    })}>Inverser le sens</button>
  </>
}

export function GradientGuide({ layer, frame, dimensions, onPreview, onCommit, onCancel }) {
  const root = useRef(null)
  const drag = useRef(null)
  const start = transformPoint(layer.start, frame)
  const end = transformPoint(layer.end, frame)
  const center = start.map((value, i) => (value + end[i]) / 2)
  const ratio = dimensions[0] / dimensions[1]

  function move(event, commit = false) {
    if (event.pointerId !== drag.current?.pointer) return
    const bounds = root.current.getBoundingClientRect()
    const position = transformPoint([(event.clientX - bounds.left) / bounds.width,
      (event.clientY - bounds.top) / bounds.height], frame, true)
    const action = drag.current
    const delta = position.map((value, i) => value - action.origin[i])
    const shift = point => point.map((value, i) => Math.max(-16, Math.min(16, value + delta[i])))
    const patch = action.handle === 'center' ? { start: shift(action.start), end: shift(action.end) }
      : { [action.handle]: shift(action[action.handle]) }
    if (commit) {
      drag.current = null
      onCommit(patch)
    } else onPreview(patch)
  }

  function capture(event, handle) {
    if (event.button !== 0) return
    event.stopPropagation()
    const bounds = root.current.getBoundingClientRect()
    const origin = transformPoint([(event.clientX - bounds.left) / bounds.width,
      (event.clientY - bounds.top) / bounds.height], frame, true)
    root.current.setPointerCapture(event.pointerId)
    drag.current = { handle, origin, start: layer.start, end: layer.end, pointer: event.pointerId }
  }

  return <svg className="gradient-guide" ref={root} viewBox="0 0 1 1" preserveAspectRatio="none" aria-label="Guide du dégradé"
    onPointerMove={move} onPointerUp={event => move(event, true)}
    onPointerCancel={() => { drag.current = null; onCancel() }}>
    {layer.gradientType === 'radial' && <ellipse cx={start[0]} cy={start[1]}
      rx={Math.hypot((end[0] - start[0]) * ratio, end[1] - start[1]) / ratio}
      ry={Math.hypot((end[0] - start[0]) * ratio, end[1] - start[1])}
      vectorEffect="non-scaling-stroke" className="gradient-radius" />}
    <line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} vectorEffect="non-scaling-stroke" />
    {Object.entries({ start, center, end }).map(([name, [cx, cy]]) => <ellipse key={name} cx={cx} cy={cy}
      rx={0.014 / ratio} ry={0.014} data-gradient-handle={name} vectorEffect="non-scaling-stroke"
      onPointerDown={event => capture(event, name)} />)}
  </svg>
}
