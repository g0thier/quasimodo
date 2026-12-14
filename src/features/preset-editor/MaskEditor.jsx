import { useRef, useState } from 'react'
import { pathData, transformNodes, transformPoint } from '../camera-filter/geometry.js'
import { constrainedHandle, convertAnchor, difference, negate, plus } from './pen.js'

export function MaskEditor({ mask, face, draft, setDraft, tool, setTool, onPreview, onCommit, onCancel,
  onUndo, onRedo, dimensions, selected, setSelected }) {
  const surface = useRef(null)
  const drag = useRef(null)
  const [frozenFrame, setFrozenFrame] = useState(null)
  const isDraft = draft !== null
  const maskFrame = mask?.anchor === 'face' ? frozenFrame ?? face : null
  const canEdit = mask?.anchor !== 'face' || maskFrame
  const points = isDraft ? draft : mask?.points ?? []
  const screen = transformNodes(points, maskFrame)
  const ratio = dimensions[0] / dimensions[1]

  function cursor(event, frame = maskFrame) {
    const bounds = surface.current.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    return transformPoint([x, y], frame, true)
  }

  function clip(at, limit = false) {
    const [min, max] = limit ? [-4, 4] : mask?.anchor === 'face' ? [-4, 4] : [0, 1]
    return at.map(value => Math.min(max, Math.max(min, value)))
  }

  function update(updated, commit = false) {
    if (isDraft) setDraft(updated)
    else if (commit) onCommit({ ...mask, points: updated })
    else onPreview({ ...mask, points: updated })
  }

  function start(event, index, handle) {
    if (event.button !== 0 || !canEdit) return
    event.stopPropagation()
    surface.current.focus()
    if (isDraft && tool === 'pen' && index === 0 && !handle && points.length >= 2) {
      onCommit({ ...mask, points })
      setDraft(null)
      return
    }
    if (index !== undefined) setSelected(index)
    if (index !== undefined && !handle && (tool === 'anchor' || (tool === 'pen' && event.altKey))) {
      update(convertAnchor(points, index), true)
      return
    }
    const at = cursor(event)
    let operation
    let starting = points
    if (tool === 'pen' && isDraft && index === undefined && points.length < 128) {
      index = points.length
      starting = [...points, { at: clip(at), in: [0, 0], out: [0, 0] }]
      setDraft(starting)
      setSelected(index)
      operation = 'pen'
    } else if (tool === 'select' && index !== undefined) operation = handle ?? 'point'
    else if (tool === 'move' && (index !== undefined || event.target.dataset.shape)) operation = 'move'
    if (!operation) return
    setFrozenFrame(maskFrame)
    surface.current.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, frame: maskFrame, start: at, points: starting,
      index, operation, current: starting }
  }

  function move(event) {
    const action = drag.current
    if (!action || action.id !== event.pointerId) return
    const at = cursor(event, action.frame)
    const delta = difference(at, action.start)
    const { index, operation } = action
    if (operation === 'move') {
      const low = mask?.anchor === 'face' ? -4 : 0
      const high = mask?.anchor === 'face' ? 4 : 1
      const bounded = delta.map((value, axis) => Math.max(
        low - Math.min(...action.points.map(point => point.at[axis])),
        Math.min(high - Math.max(...action.points.map(point => point.at[axis])), value),
      ))
      action.current = action.points.map(point => ({ ...point, at: plus(point.at, bounded) }))
    } else {
      const point = action.points[index]
      let next
      if (operation === 'point') {
        next = { ...point, at: clip(plus(point.at, delta)) }
      } else {
        const key = operation === 'pen' ? 'out' : operation
        const other = key === 'out' ? 'in' : 'out'
        let vector = operation === 'pen' ? delta : difference(at, point.at)
        if (event.shiftKey) {
          const origin = transformPoint(point.at, action.frame)
          const end = transformPoint(plus(point.at, vector), action.frame)
          const stepped = constrainedHandle(difference(end, origin), ratio)
          vector = difference(transformPoint(plus(origin, stepped), action.frame, true), point.at)
        }
        const symmetric = !event.altKey && (operation === 'pen' ||
          point.in.every((value, axis) => Math.abs(value + point.out[axis]) < 1e-6))
        vector = clip(vector, true)
        next = { ...point, [key]: vector, [other]: symmetric ? negate(vector) : point[other] }
      }
      action.current = action.points.map((node, i) => i === index ? next : node)
    }
    update(action.current)
  }

  function end(event, cancel = false) {
    const action = drag.current
    if (!action || action.id !== event.pointerId) return
    drag.current = null
    setFrozenFrame(null)
    if (cancel) {
      if (isDraft) setDraft(action.points)
      else onCancel()
      return
    }
    update(action.current, true)
  }

  function shortcuts(event) {
    const key = event.key.toLowerCase()
    if ((event.metaKey || event.ctrlKey) && key === 'z') {
      event.preventDefault()
      if (isDraft && !event.shiftKey) setDraft(points.slice(0, -1))
      else if (!isDraft) (event.shiftKey ? onRedo : onUndo)()
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const next = { p: 'pen', a: 'select', v: 'move', c: event.shiftKey ? 'anchor' : undefined }[key]
    if (next) { event.preventDefault(); setTool(next) }
    if (key === 'escape' && isDraft) {
      event.preventDefault()
      setDraft(null)
      onCancel()
    }
    if ((key === 'backspace' || key === 'delete') && selected !== null && (isDraft || points.length > 2)) {
      event.preventDefault()
      update(points.filter((_, index) => index !== selected), true)
      setSelected(null)
    }
  }

  const line = pathData(screen, !isDraft)
  const scale = Math.min(...dimensions) / dimensions[0]
  return <svg ref={surface} className={`mask-surface tool-${tool}`} viewBox="0 0 1 1" preserveAspectRatio="none"
    tabIndex="0" aria-label="Surface de dessin Bézier" aria-describedby="pen-help"
    onKeyDown={shortcuts} onPointerDown={event => start(event)} onPointerMove={move}
    onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)}>
    {canEdit && <>
      <path d={line} data-shape="true" className={isDraft ? 'mask-open' : 'mask-path'} vectorEffect="non-scaling-stroke" />
      {screen.map((point, index) => <g key={index}>
        {selected === index && ['in', 'out'].map(handle => {
          const vector = point[handle]
          if (vector.every(value => !value)) return null
          const [x, y] = plus(point.at, vector)
          return <g key={handle}>
            <line x1={point.at[0]} y1={point.at[1]} x2={x} y2={y} className="mask-handle-line" vectorEffect="non-scaling-stroke" />
            <ellipse cx={x} cy={y} rx={0.009 * scale} ry={0.009} data-handle={handle}
              className="mask-handle" vectorEffect="non-scaling-stroke" onPointerDown={event => start(event, index, handle)} />
          </g>
        })}
        <ellipse cx={point.at[0]} cy={point.at[1]} rx={0.012 * scale} ry={0.012} data-point={index}
          className={`mask-node ${selected === index ? 'mask-node-selected' : ''}`}
          vectorEffect="non-scaling-stroke" onPointerDown={event => start(event, index)} />
      </g>)}
    </>}
  </svg>
}
