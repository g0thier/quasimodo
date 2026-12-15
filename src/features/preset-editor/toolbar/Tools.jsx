import { Fragment, useEffect, useRef, useState } from 'react'

const tools = [
  { id: 'move', label: 'Déplacer', key: 'v', shortcut: 'V', icon: 'arrow_selector_tool' },
  { id: 'select', label: 'Points', key: 'a', shortcut: 'A', icon: 'near_me' },
  { id: 'pen', label: 'Plume', key: 'p', shortcut: 'P', icon: 'stylus_fountain_pen', draws: true },
  { id: 'add-point', label: 'Ajouter un point', key: '+', shortcut: '+', icon: 'add_circle' },
  { id: 'remove-point', label: 'Supprimer un point', key: '-', shortcut: '−', icon: 'do_not_disturb_on' },
  { id: 'scissors', label: 'Couper', key: 'c', shortcut: 'C', icon: 'content_cut' },
  { id: 'anchor', label: 'Convertir le point', key: 'c', shortcut: '⇧ C', icon: 'network_ping' },
  { id: 'rectangle', label: 'Rectangle', key: 'm', shortcut: 'M', icon: 'rectangle', draws: true },
  { id: 'ellipse', label: 'Ellipse', key: 'l', shortcut: 'L', icon: 'circle', draws: true },
]

const penIds = ['pen', 'add-point', 'remove-point', 'anchor']
const penTools = tools.filter(tool => penIds.includes(tool.id))

export function toolForShortcut(key, shift) {
  return tools.find(tool => tool.key === key && (tool.id === 'anchor' ? shift : key === '+' || !shift))?.id
}

export function Icon({ name }) {
  return <span className="material-icon" aria-hidden="true" translate="no">{name}</span>
}

function ToolbarMenu({ id, label, icon, title = label, choices, onSelect, disabled, selected, active, onActivate }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)
  const menu = useRef(null)
  const grouped = Boolean(onActivate)

  useEffect(() => {
    if (!open) return
    const initial = menu.current.querySelector('[aria-checked="true"]:not(:disabled)')
      ?? menu.current.querySelector('button:not(:disabled)')
    initial?.focus()
  }, [open])

  useEffect(() => {
    function outside(event) {
      if (!root.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
    }
  }, [])

  function close() {
    setOpen(false)
    trigger.current.focus()
  }

  function keydown(event) {
    if (!open && grouped && event.target === trigger.current && event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      return
    }
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const choices = [...menu.current.querySelectorAll('button:not(:disabled)')]
      const current = choices.indexOf(document.activeElement)
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1
        : current === -1 ? event.key === 'ArrowUp' ? choices.length - 1 : 0
          : (current + (event.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length
      choices[index]?.focus()
    }
  }

  function click(event) {
    if (open) close()
    else if (!grouped || active || event.detail === 0) setOpen(true)
    else onActivate()
  }

  return <div className={`toolbar-picker ${grouped ? 'pen-picker' : 'filter-picker'}`} ref={root} onKeyDown={keydown} onBlur={event => {
    if (open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button type="button" aria-label={label} title={title} aria-haspopup="menu" aria-pressed={active}
      aria-expanded={open} aria-controls={open ? id : undefined}
      disabled={disabled} ref={trigger} onClick={click} onContextMenu={grouped ? event => { event.preventDefault(); setOpen(true) } : undefined}>
      <Icon name={icon} />
    </button>
    {open && <div className="toolbar-menu" id={id} role="menu" aria-label={grouped ? 'Outils de la plume' : label} ref={menu}>
      {choices.map((choice, index) => <Fragment key={choice.id}>
        {choice.group && choice.group !== choices[index - 1]?.group && <div role="presentation" className="menu-group">{choice.group}</div>}
        <button type="button" role={grouped ? 'menuitemradio' : 'menuitem'}
        aria-checked={grouped ? choice.id === selected : undefined} title={choice.shortcut}
        disabled={choice.disabled} tabIndex={-1} onClick={() => { close(); onSelect(choice.id) }}>
        <Icon name={choice.icon} />{choice.label}
      </button></Fragment>)}
    </div>}
  </div>
}

export function DrawingTools({ active, onSelect, canEdit, canDraw, drawing, filters, onAddFilter, canAddFilter }) {
  const [lastPen, setLastPen] = useState('pen')
  const activePen = penIds.includes(active) ? active : null
  useEffect(() => {
    if (activePen) setLastPen(activePen)
  }, [activePen])
  const current = penTools.find(tool => tool.id === (canEdit ? activePen ?? lastPen : 'pen'))

  return <nav className="drawing-tools" aria-label="Outils de tracé">
    {tools.filter(tool => !penIds.includes(tool.id) || tool.id === 'pen').map(({ id, label, shortcut, icon, draws }) =>
      id === 'pen' ? <ToolbarMenu key={id} id="pen-menu" label={current.label} icon={current.icon}
        title={`${current.label} (${current.shortcut}) · Clic droit ou second clic pour choisir un outil`}
        selected={current.id} active={activePen === current.id} disabled={!canDraw}
        choices={penTools.map(tool => ({ ...tool, disabled: !tool.draws && !canEdit }))}
        onSelect={onSelect} onActivate={() => onSelect(current.id, false)} /> : <button key={id} type="button"
      aria-label={label} title={`${label} (${shortcut})`} aria-pressed={active === id}
      disabled={draws ? !canDraw : !canEdit || (id === 'scissors' && drawing)} onClick={() => onSelect(id)}>
      <Icon name={icon} />
    </button>)}
    <ToolbarMenu id="filter-menu" label="Ajouter un filtre" icon="filter_alt"
      choices={filters} onSelect={onAddFilter} disabled={!canAddFilter} />
  </nav>
}
