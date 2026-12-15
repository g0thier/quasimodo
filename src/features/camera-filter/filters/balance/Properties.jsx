import { useState } from 'react'
import { Choice, NumericFields } from '../../../preset-editor/Controls.jsx'
import { balanceControls, toneRanges } from './filter.js'

export function BalanceProperties({ layer, onChange }) {
  const [range, setRange] = useState('midtones')
  return <>
    <Choice label="Plage tonale" value={range} options={toneRanges} onChange={setRange} />
    <NumericFields fields={balanceControls} values={layer.ranges[range]}
      onChange={value => onChange({ ranges: { ...layer.ranges, [range]: value } })} />
  </>
}
