import { useState } from 'react'
import { Choice, NumericFields } from '../../../preset-editor/Controls.jsx'
import { channels } from '../controls.js'
import { levelControls } from './filter.js'
import './styles.css'

function Histogram({ bins }) {
  const peak = Math.max(1, ...(bins ?? []))
  const outline = bins?.map((count, index) => `L ${index + 0.5} ${60 - count * 57 / peak}`).join(' ')
  return <svg className="levels-histogram" viewBox="0 0 64 60" preserveAspectRatio="none" role="img"
    aria-label={bins ? 'Histogramme en direct' : 'Histogramme en attente de vidéo'}>
    {outline && <path d={`M 0 60 ${outline} L 64 60 Z`} />}
    <path d="M0 59H64" className="histogram-baseline" />
  </svg>
}

export function LevelsProperties({ layer, onChange, bins }) {
  const [channel, setChannel] = useState('rgb')
  const value = layer.channels[channel]
  return <>
    <Choice label="Canal" value={channel} options={channels} onChange={setChannel} />
    <Histogram bins={bins?.[channel]} />
    <NumericFields fields={{
      ...levelControls, inputBlack: { ...levelControls.inputBlack, max: value.inputWhite - 1 },
      inputWhite: { ...levelControls.inputWhite, min: value.inputBlack + 1 },
    }} values={value} onChange={changed => onChange({ channels: { ...layer.channels, [channel]: changed } })} />
  </>
}
