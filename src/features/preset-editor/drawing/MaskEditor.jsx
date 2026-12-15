import { useRef } from 'react'
import { contourPointLimit, pathData, transformNodes, transformPoint } from '../../camera-filter/geometry.js'
import { constrainedHandle, convertAnchor, cutPath, difference, nearestSegment, negate, plus, resumePath, splitSegment } from './pen.js'
import { spliceContours } from './contours.js'
import { shapeContour } from './shapes.js'
import { toolForShortcut } from '../toolbar/Tools.jsx'

const coordinateRange = [-16, 16]
const clip = (values, [min, max]) => values.map(value => Math.min(max, Math.max(min, value)))
const validNodes = nodes => nodes.length <= contourPointLimit && nodes.every(point => [...point.at, ...point.in, ...point.out]
  .every(value => value >= coordinateRange[0] && value <= coordinateRange[1]))
const isShape = tool => tool === 'ellipse' || tool === 'rectangle'

export function MaskEditor({ surface, mask, maskFrame, draft, resumedContour, onDraftStart, onDraftChange, onDraftCancel, tool, setTool, onPreview, onCommit, onClosePath, onRemoveContour, onCancel,
  onUndo, onRedo, dimensions, contour, selectContour, selected, setSelected, selection, onSelection, keyboard }) {
  const drag = useRef(null)
  const drawing = draft !== null
  const active = Math.min(contour, Math.max(0, mask.contours.length - 1))
  const points = drawing ? draft : mask.contours[active] ?? []
  const ratio = dimensions[0] / dimensions[1]
  const openEndpoints = tool === 'pen' && !drawing ? (mask.openContours ?? []).flatMap(outline => {
    const nodes = mask.contours[outline]
    return [0, nodes.length - 1].map(index => ({ outline, index, at: transformPoint(nodes[index].at, maskFrame) }))
  }) : []

  function cursor(event) {
    const bounds = surface.current.getBoundingClientRect()
    return [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height]
  }

  function update(updated, commit, base = mask, index = active) {
    if (drawing) {
      onDraftChange(updated, commit)
    } else {
      const contours = base.contours.map((points, i) => i === index ? updated : points)
      const next = { ...base, contours }
      if (commit) onCommit(next, index)
      else onPreview(next)
    }
  }

  function removePoint(nodes, index, outline) {
    if (index === null || index === undefined || index >= nodes.length || (!drawing && nodes.length <= 2)) return
    update(nodes.filter((_, i) => i !== index), true, mask, outline)
    setSelected(null)
  }

  function capture(event, action) {
    surface.current.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, ...action }
  }

  function cutAt(screen, direct, addPoint) {
    const { width, height } = surface.current.getBoundingClientRect()
    const open = mask.openContours ?? []
    let hit = direct
    if (!hit) {
      for (const [outline, nodes] of mask.contours.entries()) {
        const points = transformNodes(nodes, maskFrame)
        const match = nearestSegment(points, screen, [width, height], !open.includes(outline))
        if (match && (!hit || (hit.t !== undefined && match.distance < hit.distance))) hit = { ...match, outline }
        if (addPoint) continue
        points.forEach(({ at }, index) => {
          const [x, y] = difference(at, screen)
          const distance = Math.hypot(x * width, y * height)
          if (distance < 5 && (hit?.t !== undefined || distance < (hit?.distance ?? Infinity))) {
            hit = { outline, index, distance }
          }
        })
      }
    }
    if (!hit) return

    const { outline, index, t } = hit
    const nodes = mask.contours[outline]
    if (addPoint) {
      if (t === undefined || nodes.length >= contourPointLimit) return
      const updated = splitSegment(nodes, index, t)
      if (!validNodes(updated)) return
      update(updated, true, mask, outline)
      setSelected(index + 1)
      return
    }
    const paths = cutPath(nodes, !open.includes(outline), index, t)
    if (!paths.length || !paths.every(validNodes)) return
    const next = spliceContours(mask, outline, 1, paths.map(points => ({ points, open: true })))
    onCommit(next, outline + paths.length - 1)
    setSelected(0)
  }

  function start(event, outline = active, index, handle, hitPath = false) {
    if (event.button !== 0 || drag.current) return
    event.stopPropagation()
    surface.current.focus()
    const screen = cursor(event)
    if (tool === 'scissors') {
      if (!drawing && !handle) cutAt(screen, index === undefined ? null : { outline, index }, event.altKey)
      return
    }
    if (isShape(tool) && !drawing) {
      capture(event, { shape: tool, base: mask, origin: clip(screen, [0, 1]) })
      return
    }
    if (tool === 'move' && !drawing) {
      if (!hitPath && index === undefined) {
        if (!event.shiftKey) onSelection([])
        return
      }
      const group = selection.includes(outline) ? selection : [outline]
      if (event.shiftKey) {
        onSelection(selection.includes(outline) ? selection.filter(i => i !== outline) : [...selection, outline])
        selectContour(outline)
        return
      }
      onSelection(group)
      selectContour(outline)
      setSelected(null)
      capture(event, { base: mask, group, outline, start: transformPoint(screen, maskFrame, true), duplicate: false })
      return
    }
    if (!drawing && hitPath && outline !== active) {
      selectContour(outline)
      setSelected(null)
    }
    if (!drawing && tool === 'select') onSelection(hitPath || index !== undefined ? [outline] : [])
    const nodes = drawing ? draft : mask.contours[outline] ?? []
    const closed = !drawing && !mask.openContours?.includes(outline)
    const range = coordinateRange
    const at = transformPoint(screen, maskFrame, true)
    if (tool === 'pen' && !drawing && !(index !== undefined && !handle && event.altKey)) {
      if (!event.altKey && !handle) {
        const { width, height } = surface.current.getBoundingClientRect()
        const direct = openEndpoints.find(endpoint => endpoint.outline === outline && endpoint.index === index)
        const closest = openEndpoints.reduce((nearest, endpoint) => {
          const [x, y] = difference(endpoint.at, screen)
          const distance = Math.hypot(x * width, y * height)
          return distance < (nearest?.distance ?? 7) ? { ...endpoint, distance } : nearest
        }, null)
        const endpoint = direct ?? closest
        if (endpoint) {
          onDraftStart(resumePath(mask.contours[endpoint.outline], endpoint.index), endpoint.outline)
          return
        }
      }
      const starting = [{ at: clip(at, range), in: [0, 0], out: [0, 0] }]
      onDraftStart(starting)
      capture(event, { start: at, nodes: starting, index: 0, operation: 'pen', current: starting })
      return
    }
    if (tool === 'add-point' && index === undefined && nodes.length >= 2 && nodes.length < contourPointLimit) {
      const { width, height } = surface.current.getBoundingClientRect()
      const match = nearestSegment(transformNodes(nodes, maskFrame), screen, [width, height], closed)
      if (match) {
        const updated = splitSegment(nodes, match.index, match.t)
        if (!validNodes(updated)) return
        update(updated, true, mask, outline)
        setSelected(match.index + 1)
      }
      return
    }
    if (tool === 'remove-point') {
      if (!handle) removePoint(nodes, index, outline)
      return
    }
    if (drawing && tool === 'pen' && index === 0 && !handle && nodes.length >= 2) {
      onClosePath()
      return
    }
    if (index !== undefined) setSelected(index)
    if (index !== undefined && !handle && (tool === 'anchor' || (tool === 'pen' && event.altKey))) {
      update(convertAnchor(nodes, index, closed), true, mask, outline)
      return
    }
    let operation
    let starting = nodes
    if (tool === 'pen' && drawing && index === undefined && nodes.length < contourPointLimit) {
      index = nodes.length
      starting = [...nodes, { at: clip(at, range), in: [0, 0], out: [0, 0] }]
      onDraftChange(starting, false)
      setSelected(index)
      operation = 'pen'
    } else if (tool === 'select' && index !== undefined) operation = handle ?? 'point'
    if (operation) capture(event, { base: mask, outline, start: at, nodes: starting,
      index, operation, current: starting })
  }

  function paintShape(action, event, commit = false) {
    const { width, height } = surface.current.getBoundingClientRect()
    const outline = shapeContour(action.shape, action.origin, cursor(event), [width, height], {
      square: event.shiftKey, centered: event.altKey,
    })
    if (!outline.length) {
      onCancel()
      return
    }
    const nodes = transformNodes(outline, maskFrame, true)
    const { base } = action
    const next = { ...base, contours: [...base.contours, nodes] }
    if (commit) onCommit(next, base.contours.length)
    else onPreview(next)
  }

  function move(event) {
    const action = drag.current
    if (!action || action.id !== event.pointerId) return
    if (action.shape) {
      paintShape(action, event)
      return
    }
    const at = transformPoint(cursor(event), maskFrame, true)
    const delta = difference(at, action.start)
    const { index, nodes, operation } = action
    const range = coordinateRange
    if (action.group) {
      if (!action.current && Math.hypot(...difference(cursor(event), transformPoint(action.start, maskFrame))) < 0.003) return
      const group = new Set(action.group)
      const translated = action.base.contours.map((contour, i) => group.has(i)
        ? contour.map(point => ({ ...point, at: clip(plus(point.at, delta), range) })) : contour)
      action.duplicate = event.altKey
      action.current = action.duplicate
        ? spliceContours(action.base, translated.length, 0, translated.flatMap((points, i) =>
          group.has(i) ? [{ points, open: action.base.openContours?.includes(i) }] : []))
        : { ...action.base, contours: translated }
      onPreview(action.current)
      return
    }
    const point = nodes[index]
    let next
    if (operation === 'point') {
      next = { ...point, at: clip(plus(point.at, delta), range) }
    } else {
      const key = operation === 'pen' ? 'out' : operation
      const other = key === 'out' ? 'in' : 'out'
      let vector = operation === 'pen' ? delta : difference(at, point.at)
      if (event.shiftKey) {
        const origin = transformPoint(point.at, maskFrame)
        const end = transformPoint(plus(point.at, vector), maskFrame)
        const stepped = constrainedHandle(difference(end, origin), ratio)
        vector = difference(transformPoint(plus(origin, stepped), maskFrame, true), point.at)
      }
      const symmetric = !event.altKey && (operation === 'pen' ||
        point.in.every((value, axis) => Math.abs(value + point.out[axis]) < 1e-6))
      vector = clip(vector, range)
      next = { ...point, [key]: vector, [other]: symmetric ? negate(vector) : point[other] }
    }
    action.current = nodes.map((node, i) => i === index ? next : node)
    if (operation === 'pen') onDraftChange(action.current, false)
    else update(action.current, false, action.base, action.outline)
  }

  function end(event, cancel = false) {
    const action = drag.current
    if (!action || action.id !== event.pointerId) return
    drag.current = null
    if (cancel) {
      onCancel()
    } else if (action.group) {
      if (!action.current) return
      const group = action.duplicate
        ? action.group.map((_, i) => action.base.contours.length + i) : action.group
      onCommit(action.current, group[0], group)
    } else if (action.shape) paintShape(action, event, true)
    else if (action.operation === 'pen') onDraftChange(action.current, true)
    else update(action.current, true, action.base, action.outline)
  }

  function shortcuts(event) {
    const key = event.key.toLowerCase()
    if (key === 'escape' && drag.current) {
      event.preventDefault()
      end({ pointerId: drag.current.id }, true)
      return
    }
    if ((keyboard === 'mac' ? event.metaKey : event.ctrlKey) && key === 'z') {
      event.preventDefault()
      if (!drag.current) (event.shiftKey ? onRedo : onUndo)()
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const next = toolForShortcut(key, event.shiftKey)
    if (next && !drag.current && (next !== 'scissors' || !drawing)) {
      event.preventDefault()
      setTool(next)
    }
    if (key === 'escape' && drawing) {
      event.preventDefault()
      onDraftCancel()
    } else if (key === 'escape') onSelection([])
    if (key === 'backspace' || key === 'delete') {
      event.preventDefault()
      if (drag.current || event.repeat) return
      if (drawing) onDraftCancel()
      else if (points.length) onRemoveContour(active)
    }
  }

  const scale = 1 / ratio
  const screen = transformNodes(points, maskFrame)
  const anchored = [...screen.entries()]
  if (selected !== null && anchored[selected]) anchored.push(...anchored.splice(selected, 1))
  if (drawing && tool === 'pen' && anchored.length > 1) {
    anchored.push(...anchored.splice(anchored.findIndex(([index]) => index === 0), 1))
  }
  return <svg ref={surface} className={`mask-surface tool-${tool}`} viewBox="0 0 1 1" preserveAspectRatio="none"
    tabIndex="0" aria-label="Surface de dessin Bézier" aria-describedby="pen-help"
    onKeyDown={shortcuts} onPointerDown={event => start(event)} onPointerMove={move}
    onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)}>
    {mask.contours.map((nodes, index) => index === resumedContour ? null : <path key={index} data-contour={index}
      d={pathData(transformNodes(nodes, maskFrame), !mask.openContours?.includes(index))}
      className={`mask-path ${!drawing && (index === active || selection.includes(index)) ? 'mask-path-active' : ''}`}
      vectorEffect="non-scaling-stroke" onPointerDown={event => start(event, index, undefined, undefined, true)} />)}
    {drawing && <path d={pathData(screen, false)} className="mask-open" vectorEffect="non-scaling-stroke"
      onPointerDown={event => start(event, active, undefined, undefined, true)} />}
    {openEndpoints.filter(({ outline }) => outline !== active).map(({ outline, index, at }) => <ellipse
      key={`${outline}:${index}`} cx={at[0]} cy={at[1]} rx={0.012 * scale} ry={0.012}
      className="mask-node mask-endpoint" vectorEffect="non-scaling-stroke"
      onPointerDown={event => start(event, outline, index)} />)}
    {anchored.map(([index, point]) => <g key={index}>
      {selected === index && ['in', 'out'].map(handle => {
        const vector = point[handle]
        if (vector.every(value => !value)) return null
        const [x, y] = plus(point.at, vector)
        return <g key={handle}>
          <line x1={point.at[0]} y1={point.at[1]} x2={x} y2={y} className="mask-handle-line" vectorEffect="non-scaling-stroke" />
          <ellipse cx={x} cy={y} rx={0.009 * scale} ry={0.009} data-handle={handle}
            className="mask-handle" vectorEffect="non-scaling-stroke" onPointerDown={event => start(event, active, index, handle)} />
        </g>
      })}
      <ellipse cx={point.at[0]} cy={point.at[1]} rx={0.012 * scale} ry={0.012} data-point={index}
        className={`mask-node ${selected === index ? 'mask-node-selected' : ''}${
          (tool === 'pen' && drawing && index === 0) || openEndpoints.some(endpoint => endpoint.outline === active && endpoint.index === index)
            ? ' mask-endpoint' : ''}`}
        vectorEffect="non-scaling-stroke" onPointerDown={event => start(event, active, index)} />
    </g>)}
  </svg>
}
