import { layerTypes } from '../../camera-filter/filters/index.js'
import { edgeModes, edgeWidthControl } from '../../camera-filter/filters/controls.js'
import { NumericFields, ValueControl } from '../Controls.jsx'
import { Icon } from '../toolbar/Tools.jsx'
import { getLayerTarget, layerTargets } from './targets.js'
import { CurveProperties } from '../../camera-filter/filters/curve/Properties.jsx'
import { GradientProperties } from '../../camera-filter/filters/gradient/Gradient.jsx'
import { BalanceProperties } from '../../camera-filter/filters/balance/Properties.jsx'
import { LevelsProperties } from '../../camera-filter/filters/levels/Properties.jsx'
import { SolidProperties } from '../../camera-filter/filters/solid/Properties.jsx'

function LayerProperties({ layer, onChange, onPreview, onCancel, histogram, gradientFrame, gradientDimensions }) {
  switch (layer.effect) {
    case 'blur': return <ValueControl {...layerTypes.blur.fields.radius} value={layer.radius} unit="px"
      onChange={radius => onChange({ radius })} />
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

export function Inspector({ layer, onChange, onPreview, onCancel, onTarget, drawing, histogram, gradientFrame, gradientDimensions }) {
  const selectedTarget = getLayerTarget(layer)
  return <section className="inspector" aria-label="Réglages du calque">
    <div className="section-line panel-heading"><h2>Propriétés</h2><label className="toggle">
      <input type="checkbox" checked={layer.enabled} onChange={event => onChange({ enabled: event.target.checked })} />
      Actif
    </label></div>
    <div className="panel-scroll" tabIndex="0" aria-label="Options du calque">
      <div className="field" role="group" aria-label="Appliquer à">
        <span aria-hidden="true">Appliquer à</span>
        <div className="mask-targets">
          {layerTargets.map(choice =>
            <button key={choice.icon} type="button" title={choice.label} aria-label={choice.label} disabled={drawing}
              aria-pressed={choice === selectedTarget}
              onClick={() => onTarget(choice.target, choice.anchor)}><Icon name={choice.icon} /></button>)}
        </div>
      </div>
      <ValueControl label="Opacité" value={Math.round(layer.opacity * 100)} min={0} max={100} unit="%"
        onChange={opacity => onChange({ opacity: opacity / 100 })} />
      <ValueControl {...edgeWidthControl} value={layer.edgeWidth} unit="px"
        disabled={layer.target === 'frame'} onChange={edgeWidth => onChange({ edgeWidth })} />
      <div className="edge-modes" role="group" aria-label="Position du bord progressif">
        {Object.entries(edgeModes).map(([edgeMode, { label }]) =>
          <button key={edgeMode} type="button" aria-pressed={layer.edgeMode === edgeMode}
            disabled={layer.target === 'frame'} onClick={() => onChange({ edgeMode })}>{label}</button>)}
      </div>
      <div className="layer-properties">
        <LayerProperties layer={layer} onChange={onChange} onPreview={onPreview} onCancel={onCancel} histogram={histogram}
          gradientFrame={gradientFrame} gradientDimensions={gradientDimensions} />
      </div>
    </div>
  </section>
}
