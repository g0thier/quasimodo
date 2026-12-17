import { Fragment, useRef, useState } from 'react'
import { presets } from '../presets/index.js'
import { Icon } from './Tools.jsx'

const actions = [
  ['counterclockwise', 'rotate_90_degrees_ccw', 'Rotation de 90° antihoraire'],
  ['clockwise', 'rotate_90_degrees_cw', 'Rotation de 90° horaire'],
  ['horizontal', 'split_scene', 'Retournement horizontal'],
  ['vertical', 'split_scene_2', 'Retournement vertical'],
]

function ToolbarPopup({ label, title = label, icon, id, children }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  function close() {
    setOpen(false)
    trigger.current.focus()
  }

  return <div className="toolbar-popup" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={event => {
    if (event.key === 'Escape' && open) close()
  }}>
    <button type="button" ref={trigger} title={title} aria-label={label} aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => { trigger.current.focus(); setOpen(!open) }}><Icon name={icon} /></button>
    {/* Keep focus in the popup until click, including in browsers that do not focus clicked buttons. */}
    {open && <div className="toolbar-menu" id={id} role="group" aria-label={label}
      onMouseDown={event => event.preventDefault()}
      onClick={event => { if (event.target.closest('button')) close() }}>{children}</div>}
  </div>
}

export function EditorToolbar({ keyboard, onKeyboard, onExport, onImport, onReset, onPreset, canTransform, onTransform }) {
  return <div className="editor-toolbar" role="group" aria-label="Commandes du projet">
    <ToolbarPopup label="Système de raccourcis clavier" title={`Raccourcis clavier · ${keyboard === 'mac' ? 'macOS' : 'Windows'}`}
      icon="keyboard" id="keyboard-options">
      {[['windows', 'window', 'Windows'], ['mac', 'keyboard_command_key', 'macOS']].map(([id, icon, label]) =>
        <button key={id} type="button" aria-pressed={keyboard === id} onClick={() => onKeyboard(id)}><Icon name={icon} />{label}</button>)}
    </ToolbarPopup>
    <button type="button" title="Exporter JSON" aria-label="Exporter JSON" onClick={onExport}><Icon name="file_export" /></button>
    <button type="button" title="Importer JSON" aria-label="Importer JSON" onClick={onImport}><Icon name="database_upload" /></button>
    <button type="button" title="Réinitialiser la configuration" aria-label="Réinitialiser la configuration" onClick={onReset}><Icon name="select" /></button>
    <ToolbarPopup label="Préréglages" icon="style" id="preset-options">
      {presets.map(({ label, preset }) =>
        <button key={label} type="button" onClick={() => onPreset(preset)}>{label}</button>)}
    </ToolbarPopup>
    {actions.map(([operation, icon, label], i) => <Fragment key={operation}>
      {i % 2 === 0 && <div className="toolbar-divider" aria-hidden="true" />}
      <button type="button" title={label} aria-label={label} disabled={!canTransform} onClick={() => onTransform(operation)}>
        <Icon name={icon} />
      </button>
    </Fragment>)}
  </div>
}
