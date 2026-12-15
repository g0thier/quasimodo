import { useRef } from 'react'

const plot = 212
const margin = 12
const size = plot + margin * 2
const position = ([x, y]) => [margin + x * plot, margin + (1 - y) * plot]
const normalized = ({ clientX, clientY }, bounds) => [
  Math.max(0, Math.min(1, ((clientX - bounds.left) * size / bounds.width - margin) / plot)),
  Math.max(0, Math.min(1, 1 - ((clientY - bounds.top) * size / bounds.height - margin) / plot)),
]

export function Curve({ points, onPreview, onCommit, onCancel }) {
  const pointer = useRef(null)
  const current = useRef(null)
  const plotRef = useRef(null)

  function start(event, index) {
    if (event.button !== 0) return
    const root = plotRef.current
    const [x, y] = normalized(event, root.getBoundingClientRect())
    let updated = points
    if (index === undefined) {
      index = points.findIndex(point => point[0] > x)
      if (points.length >= 16 || index < 1 ||
          x < points[index - 1][0] + 0.015 || x > points[index][0] - 0.015) return
      updated = [...points.slice(0, index), [x, y], ...points.slice(index)]
    }
    current.current = updated
    pointer.current = { index, id: event.pointerId }
    root.setPointerCapture(event.pointerId)
    onPreview(updated)
  }

  function move(event) {
    if (pointer.current?.id !== event.pointerId) return
    const { index } = pointer.current
    const currentPoints = current.current
    const [x, y] = normalized(event, plotRef.current.getBoundingClientRect())
    const bounded = index === 0 ? 0 : index === currentPoints.length - 1 ? 1
      : Math.max(currentPoints[index - 1][0] + 0.005, Math.min(currentPoints[index + 1][0] - 0.005, x))
    current.current = currentPoints.map((point, i) => i === index ? [bounded, y] : point)
    onPreview(current.current)
  }

  function end(event) {
    if (pointer.current?.id !== event.pointerId) return
    pointer.current = null
    onCommit(current.current)
  }

  function cancel() {
    pointer.current = null
    onCancel()
  }

  function key(event, index) {
    const [x, y] = points[index]
    if (['Backspace', 'Delete'].includes(event.key) && index > 0 && index < points.length - 1) {
      event.preventDefault()
      onCommit(points.filter((_, i) => i !== index))
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const step = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 0.05 : 0.01)
      onCommit(points.map((point, i) => i === index ? [x, Math.max(0, Math.min(1, y + step))] : point))
    }
  }

  return <svg ref={plotRef} className="curve-plot" viewBox={`0 0 ${size} ${size}`} aria-label="Courbe tonale"
    onPointerDown={event => start(event)} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel}>
    <rect x={margin} y={margin} width={plot} height={plot} className="curve-grid" />
    {[0.25, 0.5, 0.75].map(value => <g key={value} className="curve-grid">
      <line x1={margin + value * plot} y1={margin} x2={margin + value * plot} y2={size - margin} />
      <line x1={margin} y1={margin + value * plot} x2={size - margin} y2={margin + value * plot} />
    </g>)}
    <line x1={margin} y1={size - margin} x2={size - margin} y2={margin} className="curve-identity" />
    <polyline points={points.map(point => position(point).join(',')).join(' ')} className="curve-line" />
    {points.map((point, index) => {
      const [cx, cy] = position(point)
      return <circle key={index} cx={cx} cy={cy} r="5" tabIndex="0" role="button"
        aria-label={`Point de courbe ${index + 1}`}
        onPointerDown={event => { event.stopPropagation(); start(event, index) }}
        onKeyDown={event => key(event, index)} className="curve-point" />
    })}
  </svg>
}
