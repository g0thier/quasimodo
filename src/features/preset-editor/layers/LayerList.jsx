import { useState } from 'react'
import { layerTypes } from '../../camera-filter/filters/index.js'
import { Icon } from '../toolbar/Tools.jsx'
import { getLayerTarget } from './targets.js'

export function LayerList({ layers, selected, onSelect, onRemove, onReorder }) {
  const [drag, setDrag] = useState(null)

  function boundary(event, index) {
    const rect = event.currentTarget.getBoundingClientRect()
    return index + Number(event.clientY >= rect.top + rect.height / 2)
  }

  return <section className="layers" aria-label="Calques">
    <div className="section-line panel-heading"><h2>Calques</h2></div>
    <div className="panel-scroll" tabIndex="0" aria-label="Liste des calques">
      {!layers.length && <p className="hint">Ajoutez un calque pour commencer.</p>}
      <ol className="layer-list">
        {layers.map((layer, index) => <li key={layer.id}
          className={`${layer.id === selected ? 'active-layer' : ''}${drag?.id === layer.id ? ' dragging-layer' : ''}`}
          data-layer-id={layer.id} data-insert={drag?.at === index ? 'before' :
            index === layers.length - 1 && drag?.at === layers.length ? 'after' : undefined}
          draggable={layers.length > 1} onDragStart={event => {
            event.dataTransfer.setData('text/plain', layer.id)
            event.dataTransfer.effectAllowed = 'move'
            setDrag({ id: layer.id, at: index })
          }} onDragOver={event => {
            if (!drag) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            const at = boundary(event, index)
            if (drag.at !== at) setDrag({ ...drag, at })
          }} onDrop={event => {
            if (!drag) return
            event.preventDefault()
            onReorder(drag.id, boundary(event, index))
            setDrag(null)
          }} onDragEnd={() => setDrag(null)}>
          <button type="button" className="layer-choice" aria-pressed={layer.id === selected}
            onClick={() => onSelect(layer)} onKeyDown={event => {
              if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
                event.preventDefault()
                onReorder(layer.id, event.key === 'ArrowUp' ? index - 1 : index + 2)
              }
            }}>
            <span className="layer-icon"><Icon name={layerTypes[layer.effect].icon} /></span>
            <span>{layerTypes[layer.effect].label}<small>{getLayerTarget(layer).label}{layer.enabled ? '' : ' · désactivé'}</small></span>
          </button>
          {layer.id === selected && <div className="layer-actions">
            <button type="button" aria-label="Supprimer le calque" onClick={() => onRemove(layer.id)}><Icon name="close" /></button>
          </div>}
        </li>)}
      </ol>
    </div>
  </section>
}
