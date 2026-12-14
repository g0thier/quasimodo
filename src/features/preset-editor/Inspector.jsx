import { Curve } from './Curve.jsx'
import { defaultMask } from '../camera-filter/geometry.js'

export const effects = { curve: 'Courbe tonale', color: 'Couleur', blur: 'Flou' }
export const targets = { frame: 'Image entière', person: 'Personne', background: 'Arrière-plan', mask: 'Masque Bézier' }
const tools = { pen: ['Plume', 'P'], select: ['Points', 'A'], move: ['Déplacer', 'V'], anchor: ['Convertir', '⇧ C'] }

function Slider({ name, value, min, max, unit = '', scale = 1, onChange }) {
  return <label className="slider">
    <span>{name}<output>{Math.round(value * scale)}{unit}</output></span>
    <input type="range" min={min} max={max} step={1} value={Math.round(value * scale)}
      onChange={event => onChange(Number(event.target.value) / scale)} />
  </label>
}

export function Inspector({ layer, onChange, onPreview, onCancel, tool, setTool, draft, startPath,
  canAnchor, onAnchor, closePath }) {
  return <section className="inspector" aria-label="Réglages du calque">
    <div className="section-line"><h2>{effects[layer.effect]}</h2><label className="toggle">
      <input type="checkbox" checked={layer.enabled} onChange={event => onChange({ enabled: event.target.checked })} />
      Actif
    </label></div>
    <label className="field">Appliquer à
      <select value={layer.target} onChange={event => {
        const { value } = event.target
        onChange({ target: value, ...(value === 'mask' && { mask: layer.mask ?? defaultMask() }) })
      }}>
        {Object.entries(targets).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <Slider name="Intensité" value={layer.opacity} min={0} max={100} unit=" %" scale={100}
      onChange={opacity => onChange({ opacity })} />
    {layer.effect === 'curve' && <>
      <Curve points={layer.points} onPreview={points => onPreview({ points })}
        onCommit={points => onChange({ points })} onCancel={onCancel} />
      <div className="curve-labels"><span>Ombres</span><span>Hautes lumières</span></div>
    </>}
    {layer.effect === 'blur' && <Slider name="Rayon" value={layer.radius} min={0} max={32} unit=" px"
      onChange={radius => onChange({ radius })} />}
    {layer.effect === 'color' && <>
      <Slider name="Teinte" value={layer.hue} min={-180} max={180} unit="°" onChange={hue => onChange({ hue })} />
      <Slider name="Saturation" value={layer.saturation} min={-100} max={100} unit=" %" scale={100}
        onChange={saturation => onChange({ saturation })} />
      <Slider name="Chaleur" value={layer.warmth} min={-100} max={100} unit=" %" scale={100}
        onChange={warmth => onChange({ warmth })} />
      <label className="toggle"><input type="checkbox" checked={layer.shadows}
        onChange={event => onChange({ shadows: event.target.checked })} /> Privilégier les ombres</label>
    </>}
    {layer.target === 'mask' && <div className="mask-controls">
      <div className="section-line"><h3>Tracé</h3><button type="button" onClick={startPath}>Nouveau tracé</button></div>
      <div className="pen-tools" aria-label="Outils de tracé">
        {Object.entries(tools).map(([key, [name, shortcut]]) => <button type="button" key={key}
          aria-pressed={tool === key} title={shortcut} onClick={() => setTool(key)}>
          {name}<kbd>{shortcut}</kbd>
        </button>)}
      </div>
      <label className="field">Ancrage
        <select value={layer.mask.anchor} onChange={event => onAnchor(event.target.value)}
          disabled={!canAnchor && layer.mask.anchor === 'frame' || draft !== null}>
          <option value="frame">Fixe dans le cadre</option><option value="face">Suit le visage</option>
        </select>
      </label>
      {layer.mask.anchor === 'frame' && !canAnchor && <p className="hint">Activez la caméra et placez un visage dans le cadre pour activer le suivi.</p>}
      <Slider name="Bord progressif" value={layer.mask.feather} min={0} max={20} unit=" %" scale={100}
        onChange={feather => onChange({ mask: { ...layer.mask, feather } })} />
      {draft !== null && <button type="button" disabled={draft.length < 2} onClick={closePath}>Fermer le tracé</button>}
      <p className="hint" id="pen-help">Cliquez pour un angle, glissez pour une courbe. Fermez sur le premier point. Maj contraint l’angle, Alt ou Option dissocie les poignées.</p>
    </div>}
  </section>
}
