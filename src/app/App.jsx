import { closeResumedPath } from '../features/preset-editor/drawing/pen.js'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { createCameraFilter, emptyPreset, lightPreset, parsePreset } from 'quasimodo'
import { newLayer } from '../features/camera-filter/preset.js'
import { createHistory, historyReducer } from '../features/preset-editor/history.js'
import { spliceContours } from '../features/preset-editor/drawing/contours.js'
import { Inspector } from '../features/preset-editor/layers/Inspector.jsx'
import { layerTypes } from '../features/camera-filter/filters/index.js'
import { transformPoint } from '../features/camera-filter/geometry.js'
import { EditorToolbar } from '../features/preset-editor/toolbar/EditorToolbar.jsx'
import { LayerList } from '../features/preset-editor/layers/LayerList.jsx'
import { GradientGuide } from '../features/camera-filter/filters/gradient/Gradient.jsx'
import { detectKeyboard, keyLabel, usePressedKeys } from '../features/preset-editor/toolbar/shortcuts.js'
import { transformContours } from '../features/preset-editor/drawing/transforms.js'
import { MaskEditor } from '../features/preset-editor/drawing/MaskEditor.jsx'
import { ReferenceBoard } from '../features/preset-editor/drawing/ReferenceBoard.jsx'
import { DrawingTools, Icon } from '../features/preset-editor/toolbar/Tools.jsx'
import { createReferenceMask, reanchorMask, referenceFrame, referenceSize } from '../features/preset-editor/drawing/reference.js'
import { openLoopback } from '../features/webrtc-demo/loopback.js'
import { createTestSource } from '../features/webrtc-demo/source.js'

const filters = Object.entries(layerTypes).map(([id, { label, icon, group }]) => ({ id, label, icon, group }))
const defaultLayer = lightPreset.layers.find(layer => layer.mask?.anchor === 'face').id
const defaultDimensions = [16, 9]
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
  const [selected, selectLayer] = useState(defaultLayer)
  const [patch, transient] = useState(null)
  const [phase, setPhase] = useState('idle')
  const [status, setStatus] = useState(null)
  const [failure, setFailure] = useState('')
  const [message, setMessage] = useState('')
  const [dimensions, setDimensions] = useState(defaultDimensions)
  const [view, setView] = useState('filtered')
  const [peerStatus, setPeerStatus] = useState('')
  const [resumedContour, setResumedContour] = useState(null)
  const [draftHistory, setDraftHistory] = useState(null)
  const [draftPreview, setDraftPreview] = useState(null)
  const [boardChoice, setBoardChoice] = useState(null)
  const [tool, setTool] = useState('select')
  const [node, setNode] = useState(null)
  const [contour, setContour] = useState(0)
  const [selection, setSelection] = useState([])
  const [keyboard, setKeyboard] = useState(() => detectKeyboard(navigator))
  const keys = usePressedKeys()
  const [histogram, setHistogram] = useState(null)
  const current = useRef(null)
  const video = useRef(null)
  const drawingSurface = useRef(null)
  const picker = useRef(null)
  const stored = history.present.layers.find(entry => entry.id === selected) ?? history.present.layers[0]
  const savedMask = stored?.target === 'mask' ? stored.mask : null
  const referenceMode = boardChoice ?? savedMask?.anchor ?? 'face'
  const draft = draftPreview ?? draftHistory?.present ?? null
  const undoStack = draftHistory ?? history
  const drawing = draft !== null
  const baseMask = savedMask ?? { anchor: referenceMode, feather: 0.035, contours: [] }
  const draftIndex = resumedContour ?? baseMask.contours.length
  const draftMask = drawing && draft.length >= 2
    ? spliceContours(baseMask, draftIndex, Number(resumedContour !== null),
      [{ points: resumedContour === null ? draft : closeResumedPath(draft) }])
    : null
  let effective = patch ? layerWithPatch(history.present, patch.id, patch.value) : history.present
  if (draftMask && stored) {
    effective = layerWithPatch(effective, stored.id, maskPatch(draftMask))
  }
  const effectiveRef = useRef(effective)
  effectiveRef.current = effective
  const layer = effective.layers.find(entry => entry.id === stored?.id)
  const editorMask = stored && baseMask.anchor === referenceMode
    ? drawing ? baseMask : layer.mask && layer.target === 'mask' ? layer.mask : baseMask
    : null
  const boardFrame = referenceMode === 'face' ? referenceFrame : null
  const boardDimensions = referenceMode === 'face' ? referenceSize : dimensions
  const shapeSelection = savedMask && editorMask && !drawing
    ? selection.filter(index => index < savedMask.contours.length) : []
  const gradientFrame = layer?.target === 'mask' && layer.mask.anchor === 'face' ? referenceFrame : null
  const showGradient = layer?.effect === 'gradient' && !drawing && Boolean(editorMask) &&
    (layer.target === 'mask' || referenceMode === 'frame')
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
    setHistogram(null)
    setDimensions(defaultDimensions)
    setPeerStatus('')
    setView('filtered')
  }, [])

  useEffect(() => stop, [stop])
  useEffect(() => {
    if (phase !== 'live' || !current.current) return
    try {
      current.current.filter.setConfig(effectiveRef.current)
    } catch {
      setFailure('La configuration du filtre n’a pas pu être appliquée.')
    }
  }, [history.present, patch, draft, referenceMode, phase])
  useEffect(() => {
    const session = current.current
    if (!session || phase !== 'live') return
    bindVideo(video.current, view === 'original' ? session.source.stream
      : view === 'peer' ? session.remote ?? null : session.output)
  }, [view, phase])

  useEffect(() => {
    const filter = current.current?.filter
    if (phase === 'live') filter?.setHistogramLayer(layer?.effect === 'levels' ? layer.id : undefined)
  }, [phase, layer?.id, layer?.effect])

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
        onHistogram(sample) {
          if (current.current === session) setHistogram(sample)
        },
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
    cancelPath()
    setContour(0)
    setSelection([])
    setBoardChoice(null)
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
    if (draftHistory) {
      setDraftPreview(null)
      setNode(null)
      setDraftHistory(current => historyReducer(current, { type }))
      return
    }
    clean()
    dispatch({ type })
  }

  function add(effect) {
    const next = newLayer(effect)
    commit(preset => ({ ...preset, layers: [next, ...preset.layers] }))
    clean()
    setBoardChoice(effect === 'gradient' ? 'frame' : referenceMode)
    selectLayer(next.id)
  }

  function selectEntry(entry) {
    clean()
    if (entry.target !== 'mask') setBoardChoice(entry.effect === 'gradient' ? 'frame' : referenceMode)
    selectLayer(entry.id)
  }

  function reorder(id, boundary) {
    commit(preset => {
      const index = preset.layers.findIndex(entry => entry.id === id)
      if (index < 0) return preset
      const layers = [...preset.layers]
      const [moving] = layers.splice(index, 1)
      layers.splice(Math.max(0, boundary - Number(boundary > index)), 0, moving)
      return { ...preset, layers }
    })
  }

  function reset() {
    if (!window.confirm('Réinitialiser la configuration et retirer tous les calques ?')) return
    clean()
    commit(emptyPreset)
    selectLayer(null)
  }

  function transform(operation) {
    if (!shapeSelection.length) return
    const contours = transformContours(savedMask.contours, shapeSelection, operation, boardFrame, boardDimensions, savedMask.openContours)
    change({ mask: { ...savedMask, contours } })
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
      if (next.layers[0]?.effect === 'gradient' && next.layers[0].target !== 'mask') setBoardChoice('frame')
      selectLayer(next.layers[0]?.id)
      setMessage('Preset importé.')
    } catch (error) {
      setMessage(error instanceof SyntaxError ? 'Le fichier ne contient pas de JSON valide.' : error.message)
    }
  }

  function anchor(value) {
    if (!savedMask || savedMask.anchor === value) return
    setBoardChoice(null)
    setNode(null)
    const patch = { mask: reanchorMask(savedMask, value) }
    if (stored.effect === 'gradient') {
      patch.start = transformPoint(stored.start, referenceFrame, value === 'face')
      patch.end = transformPoint(stored.end, referenceFrame, value === 'face')
    }
    change(patch)
  }

  function changeTarget(target) {
    setNode(null)
    if (target === 'mask' && stored.mask) setBoardChoice(null)
    const mask = target === 'mask' ? stored.mask ?? createReferenceMask(referenceMode) : null
    const patch = mask ? { target, mask } : { target, mask: undefined }
    if (stored.effect === 'gradient' && target !== 'mask') setBoardChoice('frame')
    const toFace = mask?.anchor === 'face'
    const fromFace = savedMask?.anchor === 'face'
    if (stored.effect === 'gradient' && toFace !== fromFace) {
      patch.start = transformPoint(stored.start, referenceFrame, toFace)
      patch.end = transformPoint(stored.end, referenceFrame, toFace)
    }
    change(patch)
  }

  function focusDrawing() {
    if (drawingSurface.current) {
      drawingSurface.current.focus()
    } else {
      const previousFocus = document.activeElement
      requestAnimationFrame(() => {
        if (document.activeElement === previousFocus) drawingSurface.current?.focus()
      })
    }
  }

  function beginPath(points, index = null) {
    transient(null)
    setResumedContour(index)
    setDraftHistory(createHistory(index === null ? [] : points))
    setDraftPreview(index === null ? points : null)
    setNode(points.length - 1)
  }

  function changeTool(next, focus = true) {
    const shape = next === 'ellipse' || next === 'rectangle'
    if (shape) {
      cancelPath()
    }
    if (savedMask && (shape || next === 'pen')) setBoardChoice(null)
    setTool(next)
    if (focus) focusDrawing()
  }

  function maskPatch(mask) {
    if (stored.effect !== 'gradient' || savedMask || mask.anchor !== 'face') return { target: 'mask', mask }
    return {
      target: 'mask', mask,
      start: transformPoint(stored.start, referenceFrame, true),
      end: transformPoint(stored.end, referenceFrame, true),
    }
  }

  function commitMask(mask, index = Math.max(0, mask.contours.length - 1), group = [index]) {
    change(maskPatch(mask))
    setResumedContour(null)
    setDraftHistory(null)
    setDraftPreview(null)
    setBoardChoice(null)
    setContour(index)
    setSelection(group)
  }

  function closePath() {
    if (!draftMask) return
    commitMask(draftMask, draftIndex)
    setNode(null)
    changeTool('select')
  }

  function removeContour(index) {
    if (!savedMask?.contours[index]) return
    const mask = spliceContours(savedMask, index, 1)
    commitMask(mask, Math.max(0, Math.min(index, mask.contours.length - 1)), [])
    setNode(null)
  }

  function loadLightPreset() {
    clean()
    commit(lightPreset)
    selectLayer(defaultLayer)
  }

  function cancelPath() {
    transient(null)
    setResumedContour(null)
    setDraftHistory(null)
    setDraftPreview(null)
    setNode(null)
  }

  function updateDraft(points, commit) {
    setDraftPreview(commit ? null : points)
    if (commit) setDraftHistory(current => current && historyReducer(current, { type: 'commit', value: points }))
  }

  const fallbackBlur = effective.layers.some(entry => entry.enabled && entry.opacity && entry.radius &&
    entry.target === 'background' && entry.effect === 'blur')
  return <main className="studio">
    <header className="topbar">
      <div className="brand"><span className="brand-icon" aria-hidden="true">Q</span><h1>Quasimodo</h1></div>
      <div className="top-actions">
        <div className="history">
          <button type="button" aria-label="Annuler" title={`Annuler (${keyboard === 'mac' ? '⌘' : 'Ctrl'} Z)`} disabled={!undoStack.past.length} onClick={() => historyAction('undo')}>
            <Icon name="undo" />
          </button>
          <button type="button" aria-label="Rétablir" title={`Rétablir (${keyboard === 'mac' ? '⌘ ⇧' : 'Ctrl Maj'} Z)`} disabled={!undoStack.future.length} onClick={() => historyAction('redo')}>
            <Icon name="redo" />
          </button>
        </div>
        <label className="sr-only" htmlFor="preset-name">Nom du preset</label>
        <input id="preset-name" value={history.present.name} maxLength={120}
          onChange={event => commit({ ...history.present, name: event.target.value })} />
        <input type="file" accept=".json,application/json" ref={picker} onChange={upload} hidden aria-label="Importer un preset JSON" />
        <EditorToolbar keyboard={keyboard} onKeyboard={setKeyboard} onExport={download} onImport={() => picker.current.click()}
          onReset={reset} onLightPreset={loadLightPreset} canTransform={shapeSelection.length > 0} onTransform={transform} />
      </div>
      {message && <p className="project-message" role="status">{message}</p>}
    </header>

    <div className="workspace">
      <DrawingTools drawing={drawing} active={tool} onSelect={changeTool} canEdit={Boolean(editorMask?.contours.length) || drawing}
        canDraw={Boolean(layer)} filters={filters} onAddFilter={add} canAddFilter={effective.layers.length < 24} />
      <div className="workbench">
        {keys.length > 0 && <div className="pressed-keys" aria-hidden="true">
          {keys.map(({ code, key }) => <kbd key={code}>{keyLabel(key, keyboard)}</kbd>)}
        </div>}
        <ReferenceBoard mode={referenceMode} onMode={mode => { setBoardChoice(mode); setNode(null); setSelection([]) }}
          dimensions={dimensions} draft={draft} hasLayer={Boolean(layer)} editing={Boolean(editorMask?.contours.length) || drawing}
          tool={tool} onCancel={cancelPath} onClose={closePath}>
          {editorMask && <MaskEditor surface={drawingSurface} mask={editorMask}
            maskFrame={boardFrame} dimensions={boardDimensions}
            draft={draft} resumedContour={resumedContour} onDraftStart={beginPath} onDraftChange={updateDraft} onDraftCancel={cancelPath}
            tool={tool} setTool={next => changeTool(next, false)}
            contour={contour} selectContour={setContour} selection={shapeSelection} onSelection={setSelection} keyboard={keyboard}
            selected={node} setSelected={setNode}
            onPreview={mask => transient({ id: layer.id, value: maskPatch(mask) })}
            onCommit={commitMask} onClosePath={closePath} onRemoveContour={removeContour} onCancel={() => { transient(null); setDraftPreview(null) }}
            onUndo={() => historyAction('undo')} onRedo={() => historyAction('redo')} />}
          {showGradient && <GradientGuide layer={layer} frame={gradientFrame} dimensions={boardDimensions}
            onPreview={value => transient({ id: layer.id, value })}
            onCommit={change} onCancel={() => transient(null)} />}
        </ReferenceBoard>
        <section className="monitor" aria-label="Aperçu caméra">
          <div className="pane-header monitor-bar">
            <div><h2>Aperçu caméra</h2><span className="monitor-status"><i className={phase === 'live' ? 'live' : ''} />
              {phase === 'live' ? 'En direct' : phase === 'opening' ? 'Connexion' : 'En attente'}</span></div>
            <div className="view-tabs" aria-label="Flux affiché">
              <button type="button" aria-pressed={view === 'original'} disabled={phase !== 'live'} onClick={() => setView('original')}>Original</button>
              <button type="button" aria-pressed={view === 'filtered'} onClick={() => setView('filtered')}>Filtré</button>
              <button type="button" aria-pressed={view === 'peer'} disabled={phase !== 'live'} onClick={remote}>WebRTC</button>
            </div>
          </div>

          <div className="monitor-body">
            <div className="stage">
              <div className="frame" style={{ aspectRatio: dimensions.join(' / ') }}>
                <video ref={video} muted playsInline autoPlay data-view={view} aria-label="Flux vidéo"
                  onLoadedMetadata={event => {
                    const { videoWidth, videoHeight } = event.target
                    if (videoWidth && videoHeight) setDimensions([videoWidth, videoHeight])
                  }} />
                {phase !== 'live' && <div className="stage-placeholder">
                  <Icon name="videocam" />
                  <strong>{phase === 'opening' ? 'Ouverture de la source' : 'Aucune source vidéo'}</strong>
                </div>}
                {phase === 'live' && view === 'peer' && !['connected', 'completed'].includes(peerStatus) &&
                  <div className="stage-placeholder"><strong>{peerStatus === 'failed'
                    ? 'Connexion WebRTC indisponible' : 'Connexion au pair local…'}</strong></div>}
              </div>
            </div>

            <div className="monitor-footer">
              <div className="source-actions">
                {phase === 'idle' ? <>
                  <button type="button" className="primary icon-text" onClick={() => start('camera')}>
                    <Icon name="videocam" /> Activer la caméra
                  </button>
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
          </div>
        </section>
      </div>

      <aside className="editor" aria-label="Calques et propriétés">
        <LayerList layers={effective.layers} selected={layer?.id} onSelect={selectEntry}
          onRemove={remove} onReorder={reorder} />

        {layer && <Inspector key={layer.id} layer={layer} onChange={change} onTarget={changeTarget}
          onPreview={value => transient({ id: layer.id, value })} onCancel={() => transient(null)}
          drawing={drawing} onAnchor={anchor} gradientFrame={gradientFrame}
          gradientDimensions={gradientFrame ? referenceSize : dimensions} histogram={histogram?.id === layer.id ? histogram.bins : undefined} />}

      </aside>
    </div>
  </main>
}
