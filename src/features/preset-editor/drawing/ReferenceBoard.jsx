import { referenceModes, referenceSize } from './reference.js'
import { faceReference } from '../../camera-filter/geometry.js'

function ReferencePortrait() {
  const { eyes, nose, mouth } = faceReference
  return <svg className="reference-art" viewBox={`0 0 ${referenceSize.join(' ')}`} aria-hidden="true">
    <defs>
      <linearGradient id="portrait-paper" x2="1" y2="1">
        <stop stopColor="#292c3d" /><stop offset="1" stopColor="#1a1c29" />
      </linearGradient>
      <linearGradient id="portrait-skin" x2="1" y2="1">
        <stop stopColor="#d9d3e7" /><stop offset="1" stopColor="#a6a0ba" />
      </linearGradient>
      <pattern id="portrait-grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M0 24V0h24" fill="none" stroke="#8f87ab" strokeOpacity=".15" />
      </pattern>
    </defs>
    <rect width="360" height="440" fill="url(#portrait-paper)" />
    <rect width="360" height="440" fill="url(#portrait-grid)" />
    <g stroke="#8c82af" strokeOpacity=".42" strokeDasharray="4 6" fill="none">
      <path d="M180 22v396M18 180h324" />
      <rect x="25" y="25" width="310" height="390" rx="14" />
    </g>
    <g stroke="#3e394e" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M46 415c8-30 22-45 62-56l37-12h70l37 12c40 11 54 26 62 56Z" fill="#555371" />
      <path d="M147 286h66v57c0 10 9 14 23 19-13 18-33 26-56 26s-43-8-56-26c14-5 23-9 23-19Z" fill="url(#portrait-skin)" />
      <path d="M100 189c-16-18-30-11-28 8 2 20 13 38 30 39m158-47c16-18 30-11 28 8-2 20-13 38-30 39" fill="#aaa2bd" />
      <path d="M93 162c0-65 27-98 87-98s87 33 87 98l-5 60c-3 29-12 48-35 70-16 15-32 25-47 25s-31-10-47-25c-23-22-32-41-35-70Z" fill="url(#portrait-skin)" />
      <path d="M90 197c-20-43-14-101 12-126 19-21 46-31 76-27 40-7 73 6 94 36 20 30 17 77-2 112-4-25-3-58-18-77-13-17-40-26-59-51-18 36-51 60-90 64-4 23-4 45-13 69Z" fill="#484359" />
      <path d="M84 137c18-9 29-42 63-56m101 32c-10-29-26-43-56-49m-73 52c26-9 49-34 58-51" fill="none" stroke="#777089" />
      <path d="M110 161c14-10 33-10 45-2m50 0c12-8 31-8 45 2" fill="none" strokeWidth="3" />
      <path d="M110 181q21-18 43 0-22 13-43 0Zm97 0q22-18 43 0-21 13-43 0Z" fill="#eee9f5" />
      {eyes.map(([x, y]) => <circle key={x} cx={x} cy={y} r="6" fill="#625c7a" />)}
      <path transform={`translate(${nose.join(' ')})`} d="M-4-47c-2 22-11 36-10 43 1 4 9 8 14 8s13-4 14-8" fill="none" />
      <g transform={`translate(${mouth.join(' ')})`}>
        <path d="M-26 0c9-3 19-11 26-6 7-5 17 3 26 6-8 13-20 16-26 16S-18 13-26 0Z" fill="#a67f9c" />
        <path d="M-25 0q25 6 50 0M-13 28q13 5 26 0" fill="none" />
      </g>
    </g>
  </svg>
}

const drawingHelp = {
  move: 'Glissez le masque pour le déplacer.',
  select: 'Sélectionnez un point pour déplacer ses poignées.',
  pen: 'Cliquez pour un angle, glissez pour une courbe. Cliquez sur une extrémité pour reprendre un tracé ouvert, puis sur l’autre pour le fermer.',
  scissors: 'Cliquez sur une ancre ou un segment pour couper. Alt ou Option ajoute une ancre.',
  anchor: 'Cliquez sur un point pour le convertir en angle ou en courbe.',
  'add-point': 'Cliquez sur un segment pour y ajouter un point.',
  'remove-point': 'Cliquez sur le point à supprimer.',
  rectangle: 'Glissez pour dessiner un rectangle.',
  ellipse: 'Glissez pour dessiner une ellipse.',
}

export function ReferenceBoard({ mode, onMode, dimensions, draft, hasLayer, editing, tool, onClose, onCancel, children }) {
  const { face, frame } = referenceModes
  let help = hasLayer ? 'Sélectionnez la Plume pour tracer un masque.' : 'Ajoutez un calque pour dessiner un masque.'
  if (editing || (hasLayer && ['pen', 'ellipse', 'rectangle'].includes(tool))) {
    help = drawingHelp[tool]
  }
  return <section className="reference" aria-labelledby="reference-title">
    <header className="pane-header">
      <h2 id="reference-title">{mode === 'face' ? 'Visage de référence' : frame}</h2>
      <div className="mode-tabs" role="group" aria-label="Surface de référence">
        {Object.entries({ face, frame }).map(([id, name]) => <button key={id} type="button"
          aria-pressed={mode === id} disabled={draft !== null && mode !== id} onClick={() => onMode(id)}>{name}</button>)}
      </div>
    </header>
    <div className="reference-body">
      <div className={`reference-stage reference-${mode}`} style={{ aspectRatio: (mode === 'face' ? referenceSize : dimensions).join(' / ') }}>
        {mode === 'face' && <ReferencePortrait />}
        {children}
      </div>
      {draft !== null && <div className="reference-actions">
        <button type="button" className="primary" disabled={draft.length < 2} onClick={onClose}>Fermer le tracé</button>
        <button type="button" onClick={onCancel}>Annuler le tracé</button>
      </div>}
      <p className="hint" id="pen-help">{help}</p>
    </div>
  </section>
}
