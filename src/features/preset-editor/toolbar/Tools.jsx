import { Fragment, useEffect, useRef, useState } from 'react'

const tools = [
  { id: 'move', label: 'Déplacer', key: 'v', shortcut: 'V', icon: 'arrow_selector_tool' },
  { id: 'select', label: 'Points', key: 'a', shortcut: 'A', icon: 'near_me' },
  { id: 'pen', label: 'Plume', key: 'p', shortcut: 'P', icon: 'stylus_fountain_pen', draws: true, toolGroup: 'pen' },
  { id: 'add-point', label: 'Ajouter un point', key: '+', shortcut: '+', icon: 'add_circle', toolGroup: 'pen' },
  { id: 'remove-point', label: 'Supprimer un point', key: '-', shortcut: '−', icon: 'do_not_disturb_on', toolGroup: 'pen' },
  { id: 'scissors', label: 'Couper', key: 'c', shortcut: 'C', icon: 'content_cut' },
  { id: 'anchor', label: 'Convertir le point', key: 'c', shortcut: '⇧ C', icon: 'network_ping', toolGroup: 'pen' },
  { id: 'rectangle', label: 'Rectangle', key: 'm', shortcut: 'M', icon: 'rectangle', draws: true, toolGroup: 'rectangle' },
  { id: 'ellipse', label: 'Ellipse', key: 'l', shortcut: 'L', icon: 'circle', draws: true, toolGroup: 'rectangle' },
]

const groupLabels = { pen: 'Outils de la plume', rectangle: 'Formes' }

const adjustmentSections = {
  light: 'Réglages de base', color: 'Réglages de base', clarity: 'Réglages de base',
  levels: 'Tonalité', curve: 'Tonalité', exposure: 'Tonalité',
  hue: 'Couleur', balance: 'Couleur', monochrome: 'Couleur',
  invert: 'Stylisation', posterize: 'Stylisation',
}

export function toolForShortcut(key, shift) {
  return tools.find(tool => tool.key === key && (tool.id === 'anchor' ? shift : key === '+' || !shift))?.id
}

export function Icon({ name }) {
  return <span className="material-icon" aria-hidden="true" translate="no">{name}</span>
}

function ToolbarMenu({ id, label, icon, title = label, menuLabel = label, choices, onSelect, disabled, selected, active, onActivate }) {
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

  return <div className={`toolbar-picker ${grouped ? 'grouped-picker' : 'filter-picker'}`} ref={root} onKeyDown={keydown} onBlur={event => {
    if (open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button type="button" aria-label={label} title={title} aria-haspopup="menu" aria-pressed={active}
      aria-expanded={open} aria-controls={open ? id : undefined}
      disabled={disabled} ref={trigger} onClick={click} onContextMenu={grouped ? event => { event.preventDefault(); setOpen(true) } : undefined}>
      <Icon name={icon} />
    </button>
    {open && <div className="toolbar-menu" id={id} role="menu" aria-label={menuLabel} ref={menu}>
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

function GroupedTools({ group, active, onSelect, canDraw, canEdit }) {
  const choices = tools.filter(tool => tool.toolGroup === group)
  const activeTool = choices.find(tool => tool.id === active)
  const [lastTool, setLastTool] = useState(choices[0])
  useEffect(() => {
    if (activeTool) setLastTool(activeTool)
  }, [activeTool])
  const preferred = activeTool ?? lastTool
  const current = canEdit || preferred.draws ? preferred : choices[0]
  return <ToolbarMenu id={`${group}-menu`} label={current.label} icon={current.icon} menuLabel={groupLabels[group]}
    title={`${current.label} (${current.shortcut}) · Clic droit ou second clic pour choisir un outil`}
    selected={current.id} active={activeTool === current} disabled={!canDraw}
    choices={choices.map(tool => ({ ...tool, disabled: !tool.draws && !canEdit }))}
    onSelect={onSelect} onActivate={() => onSelect(current.id, false)} />
}

function FilterTools({ filters, onAddFilter, disabled }) {
  function choicesFor(group) {
    return filters.filter(filter => filter.group === group).map(({ id, label, icon }) => ({ id, label, icon }))
  }

  const adjustments = choicesFor('Réglages')
    .map(filter => ({ ...filter, group: adjustmentSections[filter.id] ?? 'Autres réglages' }))

  return <div className="filter-tools" role="group" aria-label="Filtres">
    <ToolbarMenu id="fill-menu" label="Remplissage" icon="format_paint"
      choices={choicesFor('Remplissage')} onSelect={onAddFilter} disabled={disabled} />
    <ToolbarMenu id="effects-menu" label="Effets" icon="blur_on"
      choices={choicesFor('Effets')} onSelect={onAddFilter} disabled={disabled} />
    <ToolbarMenu id="adjustment-menu" label="Ajouter un réglage" icon="filter_alt"
      choices={adjustments} onSelect={onAddFilter} disabled={disabled} />
  </div>
}

export function DrawingTools({ active, onSelect, canEdit, canDraw, drawing, filters, onAddFilter, canAddFilter }) {
  return <nav className="drawing-tools" aria-label="Outils de tracé">
    {tools.filter(({ id, toolGroup }) => !toolGroup || id === toolGroup).map(({ id, label, shortcut, icon, toolGroup }) =>
      toolGroup ? <GroupedTools key={id} group={toolGroup} active={active} onSelect={onSelect} canDraw={canDraw} canEdit={canEdit} />
        : <button key={id} type="button"
          aria-label={label} title={`${label} (${shortcut})`} aria-pressed={active === id}
          disabled={!canEdit || (id === 'scissors' && drawing)} onClick={() => onSelect(id)}>
          <Icon name={icon} />
        </button>)}
    <FilterTools filters={filters} onAddFilter={onAddFilter} disabled={!canAddFilter} />
  </nav>
}
