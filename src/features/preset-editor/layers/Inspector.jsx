import { layerTypes } from '../../camera-filter/filters/index.js'
import { NumericFields, ValueControl } from '../Controls.jsx'
import { CurveProperties } from '../../camera-filter/filters/curve/Properties.jsx'
import { GradientProperties } from '../../camera-filter/filters/gradient/Gradient.jsx'
import { BalanceProperties } from '../../camera-filter/filters/balance/Properties.jsx'
import { LevelsProperties } from '../../camera-filter/filters/levels/Properties.jsx'
import { SolidProperties } from '../../camera-filter/filters/solid/Properties.jsx'

export const targets = { frame: 'Image entière', person: 'Personne', background: 'Arrière-plan', mask: 'Masque Bézier' }

function LayerProperties({ layer, onChange, onPreview, onCancel, histogram, gradientFrame, gradientDimensions }) {
  switch (layer.effect) {
    case 'blur': return null
    case 'solid': return <SolidProperties layer={layer} onChange={onChange} />
    case 'gradient': return <GradientProperties layer={layer} onChange={onChange} onPreview={onPreview} onCancel={onCancel}
      frame={gradientFrame} dimensions={gradientDimensions} />
    case 'curve': return <CurveProperties layer={layer} onChange={onChange} onPreview={onPreview} onCancel={onCancel} />
    case 'levels': return <LevelsProperties layer={layer} onChange={onChange} bins={histogram} />
    case 'balance': return <BalanceProperties layer={layer} onChange={onChange} />
    default: {
      const definition = layerTypes[layer.effect]
      return <>
        <NumericFields fields={definition.fields} values={layer} onChange={onChange} />
        {Object.entries(definition.toggles ?? {}).map(([key, [label]]) => <label key={key} className="toggle">
          <input type="checkbox" checked={layer[key]} onChange={event => onChange({ [key]: event.target.checked })} />
          {label}
        </label>)}
      </>
    }
  }
}

export function Inspector({ layer, onChange, onPreview, onCancel, onTarget, drawing, onAnchor, histogram, gradientFrame, gradientDimensions }) {
  return <section className="inspector" aria-label="Réglages du calque">
    <div className="section-line panel-heading"><h2>Propriétés</h2><label className="toggle">
      <input type="checkbox" checked={layer.enabled} onChange={event => onChange({ enabled: event.target.checked })} />
      Actif
    </label></div>
    <div className="panel-scroll" tabIndex="0" aria-label="Options du calque">
      <label className="field">Appliquer à
        <select value={layer.target} onChange={event => onTarget(event.target.value)} disabled={drawing}>
          {Object.entries(targets).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <ValueControl label="intensité" value={Math.round(layer.opacity * 100)} min={0} max={100} unit="%"
        onChange={opacity => onChange({ opacity: opacity / 100 })} />
      {(layer.target !== 'mask' || layer.effect === 'blur') &&
        <ValueControl label={layer.target === 'mask' ? 'Rayon' : 'flou'}
          value={(layer.effect === 'blur' ? layer.radius : layer.blur) ?? 0} min={0} max={32} unit="px"
          onChange={value => onChange(layer.effect === 'blur' ? { radius: value } : { blur: value })} />}
      {layer.target === 'mask' && <div className="mask-controls">
        <label className="field">Ancrage
          <select value={layer.mask.anchor} onChange={event => onAnchor(event.target.value)} disabled={drawing}>
            <option value="frame">Fixe dans le cadre</option><option value="face">Suit le visage</option>
          </select>
        </label>
        <ValueControl label="Bord progressif" value={Math.round(layer.mask.feather * 100)} min={0} max={20} unit="%"
          onChange={feather => onChange({ mask: { ...layer.mask, feather: feather / 100 } })} disabled={drawing} />
      </div>}
      <LayerProperties layer={layer} onChange={onChange} onPreview={onPreview} onCancel={onCancel} histogram={histogram}
        gradientFrame={gradientFrame} gradientDimensions={gradientDimensions} />
    </div>
  </section>
}
