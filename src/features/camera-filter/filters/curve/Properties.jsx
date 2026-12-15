import { useState } from 'react'
import { Choice } from '../../../preset-editor/Controls.jsx'
import { channels } from '../controls.js'
import { Curve } from './Curve.jsx'
import './styles.css'

export function CurveProperties({ layer, onChange, onPreview, onCancel }) {
  const [channel, setChannel] = useState('rgb')
  const value = channel === 'rgb' ? layer.points : layer.curves[channel]
  const patch = points => channel === 'rgb' ? { points } : { curves: { ...layer.curves, [channel]: points } }
  return <>
    <Choice label="Canal" value={channel} options={channels} onChange={setChannel} />
    <Curve key={channel} points={value} onPreview={points => onPreview(patch(points))}
      onCommit={points => onChange(patch(points))} onCancel={onCancel} />
    <div className="curve-labels"><span>Ombres</span><span>Hautes lumières</span></div>
  </>
}
