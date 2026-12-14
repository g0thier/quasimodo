import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { createCameraFilter, emptyPreset, lightPreset, parsePreset } from 'quasimodo'
import { defaultMask, faceFrame, transformNodes } from '../features/camera-filter/geometry.js'
import { newLayer } from '../features/camera-filter/preset.js'
import { createHistory, historyReducer } from '../features/preset-editor/history.js'
import { Inspector, effects, targets } from '../features/preset-editor/Inspector.jsx'
import { MaskEditor } from '../features/preset-editor/MaskEditor.jsx'
import { openLoopback } from '../features/webrtc-demo/loopback.js'
import { createTestSource } from '../features/webrtc-demo/source.js'

const effectGlyph = { curve: '⌁', color: '◐', blur: '◌' }
const layerWithPatch = (preset, id, patch) => ({
  ...preset, layers: preset.layers.map(layer => layer.id === id ? { ...layer, ...patch } : layer),
})

function bindVideo(element, stream) {
  if (!element || element.srcObject === stream) return
  element.srcObject = stream
  if (stream) void element.play().catch(() => {})
}

export function App() {
  const [history, dispatch] = useReducer(historyReducer, lightPreset, createHistory)
  const [selected, selectLayer] = useState(lightPreset.layers[0].id)
  const [patch, transient] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [status, setStatus] = useState(null)
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  const [face, setFace] = useState(null)
  const [dimensions, setDimensions] = useState([16, 9])
  const [view, setView] = useState('filtered')
  const [peerStatus, setPeerStatus] = useState('')
  const [draft, setDraft] = useState(null)
  const [tool, setTool] = useState('select')
  const [node, setNode] = useState(null)
  const [newType, setNewType] = useState('curve')
  const current = useRef(null)
  const video = useRef(null)
  const picker = useRef(null)
  const effective = patch ? layerWithPatch(history.present, patch.id, patch.value) : history.present
  const effectiveRef = useRef(effective)
  effectiveRef.current = effective
  const layer = effective.layers.find(entry => entry.id === selected) ?? effective.layers[0]
  const filtered = phase === 'live' && view === 'filtered'

  const stop = useCallback(() => {
    const session = current.current
    current.current = null
    if (session) {
      session.abort.abort()
      session.peer?.close()
      session.filter?.dispose()
      session.source?.dispose()
    }
    bindVideo(video.current, null)
    setPhase('idle')
    setStatus(null)
    setFace(null)
    setPeerStatus('')
    setView('filtered')
  }, [])

  useEffect(() => stop, [stop])
  useEffect(() => {
    if (phase !== 'live') return
    const poll = setInterval(() => setFace(current.current?.filter.face ?? null), 90)
    return () => clearInterval(poll)
  }, [phase])
  useEffect(() => {
    if (phase !== 'live' || !current.current) return
    try {
      current.current.filter.setConfig(effectiveRef.current)
    } catch {
      setFailure('La configuration du filtre n’a pas pu être appliquée.')
    }
  }, [history.present, patch, phase])
  useEffect(() => {
    if (phase === 'live') current.current?.filter.setFaceTracking(layer?.target === 'mask')
  }, [layer?.target, phase])
  useEffect(() => {
    const session = current.current
    if (!session || phase !== 'live') return
    bindVideo(video.current, view === 'original' ? session.source.stream
      : view === 'peer' ? session.remote ?? null : session.output)
  }, [view, phase])

  async function start(kind) {
    if (current.current) return
    const session = { abort: new AbortController() }
    current.current = session
    setPhase('opening')
    setFailure('')
    try {
      if (kind === 'camera') {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ouvrez Quasimodo via HTTPS ou localhost.')
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        })
        session.source = { stream, dispose: () => stream.getTracks().forEach(track => track.stop()) }
      } else session.source = createTestSource()
      if (current.current !== session) {
        session.source.dispose()
        return
      }
      session.filter = await createCameraFilter(session.source.stream.getVideoTracks()[0], effectiveRef.current, {
        assetBase: new URL(`${import.meta.env.BASE_URL}vision/`, location.origin).href,
        signal: session.abort.signal,
        onStatus(update) {
          if (current.current !== session) return
          setStatus(update)
          if (update.state === 'ended') stop()
          if (update.state === 'error') {
            setFailure('Le rendu vidéo s’est arrêté.')
            stop()
          }
        },
      })
      if (current.current !== session) {
        session.filter.dispose()
        return
      }
      session.output = new MediaStream([session.filter.track])
      setPhase('live')
    } catch (error) {
      if (current.current !== session) return
      setFailure(error.name === 'NotAllowedError' ? 'Accès à la caméra refusé.' : error.message)
      stop()
    }
  }

  async function remote() {
    const session = current.current
    if (!session?.filter) return
    if (session.peer) {
      setView('peer')
      return
    }
    setView('peer')
    setPeerStatus('connecting')
    try {
      session.peer = openLoopback(session.filter.track, {
        onStream(stream) {
          session.remote = stream
          if (current.current === session && video.current?.dataset.view === 'peer') bindVideo(video.current, stream)
        },
        onStatus(state) {
          if (current.current !== session) return
          if (state === 'failed') {
            session.peer?.close()
            session.peer = null
          }
          setPeerStatus(state)
        },
      })
      await session.peer.ready
    } catch {
      if (current.current !== session) return
      session.peer = null
      setPeerStatus('failed')
    }
  }

  function clean() {
    transient(null)
    setDraft(null)
    setNode(null)
  }

  function commit(value) {
    transient(null)
    setMessage('')
    dispatch({ type: 'commit', value })
  }

  function change(value) {
    if (layer) commit(preset => layerWithPatch(preset, layer.id, value))
  }

  function historyAction(type) {
    clean()
    dispatch({ type })
  }

  function add() {
    const next = newLayer(newType)
    commit(preset => ({ ...preset, layers: [...preset.layers, next] }))
    clean()
    selectLayer(next.id)
  }

  function reorder(index, delta) {
    commit(preset => {
      const layers = [...preset.layers]
      const [moving] = layers.splice(index, 1)
      layers.splice(index + delta, 0, moving)
      return { ...preset, layers }
    })
  }

  function remove(id) {
    clean()
    commit(preset => ({ ...preset, layers: preset.layers.filter(entry => entry.id !== id) }))
  }

  function download() {
    const data = new Blob([JSON.stringify(history.present, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = `${history.present.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quasimodo'}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function upload(event) {
    const [file] = event.target.files
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > 1024 * 1024) throw new Error('Le fichier dépasse 1 Mo.')
      const next = parsePreset(await file.text())
      clean()
      commit(next)
      selectLayer(next.layers[0]?.id)
      setMessage('Preset importé.')
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'Le fichier ne contient pas de JSON valide.' : error.message)
    }
  }

  function anchor(value) {
    if (!layer?.mask || layer.mask.anchor === value) return
    const reference = face ?? faceFrame([[0.41, 0.42], [0.59, 0.42]], ...dimensions)
    const points = transformNodes(layer.mask.points, reference, value === 'face')
      .map(point => {
        if (value === 'face') return { ...point, at: point.at.map(item => Math.min(4, Math.max(-4, item))) }
        return { ...point, at: point.at.map(item => Math.max(0, Math.min(1, item))) }
      })
    change({ mask: { ...layer.mask, anchor: value, points } })
  }

  function startPath() {
    setView('filtered')
    setTool('pen')
    setNode(null)
    setDraft([])
    requestAnimationFrame(() => document.querySelector('.mask-surface')?.focus())
  }

  const fallbackBlur = effective.layers.some(entry => entry.enabled && entry.opacity && entry.radius &&
    entry.target === 'background' && entry.effect === 'blur')
  return <main className="studio">
    <header className="topbar">
      <div className="brand"><span className="brand-icon" aria-hidden="true">Q</span><h1>Quasimodo</h1></div>
      <div className="top-actions">
        <button type="button" onClick={() => picker.current.click()}>Importer JSON</button>
        <input type="file" accept=".json,application/json" ref={picker} onChange={upload} hidden aria-label="Importer un preset JSON" />
        <button type="button" className="primary" onClick={download}>Exporter JSON</button>
      </div>
    </header>

    <div className="workspace">
      <aside className="editor">
        <section className="preset">
          <div className="section-line"><h2>Preset</h2><div className="history">
            <button type="button" aria-label="Annuler" title="Annuler" disabled={!history.past.length} onClick={() => historyAction('undo')}>↶</button>
            <button type="button" aria-label="Rétablir" title="Rétablir" disabled={!history.future.length} onClick={() => historyAction('redo')}>↷</button>
          </div></div>
          <label className="sr-only" htmlFor="preset-name">Nom du preset</label>
          <input id="preset-name" value={history.present.name} maxLength={120}
            onChange={event => commit({ ...history.present, name: event.target.value })} />
          <div className="preset-buttons">
            <button type="button" onClick={() => { clean(); commit(lightPreset); selectLayer(lightPreset.layers[0].id) }}>Lumière douce</button>
            <button type="button" onClick={() => { clean(); commit(emptyPreset); selectLayer(null) }}>Preset vide</button>
          </div>
          {message && <p className="hint" role="status">{message}</p>}
        </section>

        <section className="layers" aria-label="Calques">
          <div className="section-line"><h2>Calques</h2></div>
          {effective.layers.length === 0 && <p className="hint">Ajoutez un calque pour commencer.</p>}
          <ol className="layer-list">
            {effective.layers.map((entry, index) => <li key={entry.id} className={layer?.id === entry.id ? 'active-layer' : ''}>
              <button type="button" onClick={() => { clean(); selectLayer(entry.id) }} className="layer-choice"
                aria-pressed={layer?.id === entry.id}>
                <span className="layer-icon" aria-hidden="true">{effectGlyph[entry.effect]}</span>
                <span>{effects[entry.effect]}<small>{targets[entry.target]}{entry.enabled ? '' : ' · désactivé'}</small></span>
              </button>
              {layer?.id === entry.id && <div className="layer-actions">
                <button type="button" aria-label="Monter le calque" onClick={() => reorder(index, -1)} disabled={!index}>↑</button>
                <button type="button" aria-label="Descendre le calque" onClick={() => reorder(index, 1)} disabled={index === effective.layers.length - 1}>↓</button>
                <button type="button" aria-label="Supprimer le calque" onClick={() => remove(entry.id)}>×</button>
              </div>}
            </li>)}
          </ol>
          <div className="add-layer">
            <select aria-label="Type de calque" value={newType} onChange={event => setNewType(event.target.value)}>
              {Object.entries(effects).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </select>
            <button type="button" onClick={add} disabled={effective.layers.length >= 24}>+ Ajouter</button>
          </div>
        </section>

        {layer && <Inspector key={layer.id} layer={layer} onChange={change}
          onPreview={value => transient({ id: layer.id, value })} onCancel={() => transient(null)}
          tool={tool} setTool={setTool} draft={draft} startPath={startPath} onAnchor={anchor}
          canAnchor={Boolean(face)} closePath={() => {
            change({ mask: { ...layer.mask, points: draft } }); setDraft(null)
          }} />}
      </aside>

      <section className="monitor" aria-label="Aperçu caméra">
        <div className="monitor-bar">
          <div><h2>Aperçu caméra</h2><span className="monitor-status"><i className={phase === 'live' ? 'live' : ''} />
            {phase === 'live' ? 'En direct' : phase === 'opening' ? 'Connexion' : 'En attente'}</span></div>
          <div className="view-tabs" aria-label="Flux affiché">
            <button type="button" aria-pressed={view === 'original'} disabled={phase !== 'live'} onClick={() => setView('original')}>Original</button>
            <button type="button" aria-pressed={view === 'filtered'} onClick={() => setView('filtered')}>Filtré</button>
            <button type="button" aria-pressed={view === 'peer'} disabled={phase !== 'live'} onClick={remote}>WebRTC</button>
          </div>
        </div>

        <div className="stage">
          <div className="frame" style={{ aspectRatio: dimensions.join(' / ') }}>
            <video ref={video} muted playsInline autoPlay data-view={view} aria-label="Flux vidéo"
              onLoadedMetadata={event => {
                const { videoWidth, videoHeight } = event.target
                if (videoWidth && videoHeight) setDimensions([videoWidth, videoHeight])
              }} />
            {phase !== 'live' && <div className="stage-placeholder">
              <svg viewBox="0 0 56 56" aria-hidden="true"><path d="M20 9H9v11M36 9h11v11M47 36v11H36M20 47H9V36" />
                <circle cx="28" cy="28" r="8" /></svg>
              <strong>{phase === 'opening' ? 'Ouverture de la source' : 'Aucune source vidéo'}</strong>
            </div>}
            {phase === 'live' && view === 'peer' && !['connected', 'completed'].includes(peerStatus) &&
              <div className="stage-placeholder"><strong>{peerStatus === 'failed'
                ? 'Connexion WebRTC indisponible' : 'Connexion au pair local…'}</strong></div>}
            {layer?.target === 'mask' && view === 'filtered' && <MaskEditor mask={layer.mask} face={face}
              draft={draft} setDraft={setDraft} tool={tool} setTool={setTool} dimensions={dimensions}
              selected={node} setSelected={setNode} onPreview={mask => transient({ id: layer.id, value: { mask } })}
              onCommit={mask => change({ mask })} onCancel={() => transient(null)}
              onUndo={() => historyAction('undo')} onRedo={() => historyAction('redo')} />}
          </div>
        </div>

        <div className="monitor-footer">
          <div className="source-actions">
            {phase === 'idle' ? <>
              <button type="button" className="primary" onClick={() => start('camera')}>Activer la caméra</button>
              <button type="button" onClick={() => start('test')}>Signal de test</button>
            </> : <button type="button" onClick={stop}>{phase === 'opening' ? 'Annuler' : 'Arrêter le flux'}</button>}
          </div>
          {phase === 'live' && <span className="video-size">{dimensions[0]} × {dimensions[1]}{view === 'peer' ? ' · Pair local' : ''}</span>}
        </div>
        {failure && <p className="alert" role="alert">{failure}</p>}
        {filtered && status?.segmentation === 'fallback' &&
          <p className="alert" role="status">{fallbackBlur
            ? 'Segmentation en attente · flou sur toute l’image.'
            : 'Segmentation en attente · effets de zone suspendus.'}</p>}
        {filtered && status?.face === 'unavailable' && <p className="alert" role="status">Suivi du visage indisponible.</p>}
      </section>
    </div>
  </main>
}
