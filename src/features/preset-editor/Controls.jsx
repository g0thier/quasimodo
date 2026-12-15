import { useEffect, useId, useState } from 'react'

export function ValueControl({ label, min, max, step = 1, value, onChange, disabled, unit }) {
  const id = useId()
  const [input, setInput] = useState(String(value))
  useEffect(() => { setInput(String(value)) }, [value])

  const bound = next => Math.min(max, Math.max(min, next))
  function edit(event) {
    const text = event.target.value
    setInput(text)
    const next = event.target.valueAsNumber
    if (Number.isFinite(next) && next >= min && next <= max) onChange(next)
  }
  function finish(event) {
    const next = event.target.valueAsNumber
    if (Number.isFinite(next)) onChange(bound(next))
    setInput(String(Number.isFinite(next) ? bound(next) : value))
  }

  return <div className="slider">
    <div className="slider-heading">
      <label htmlFor={id}>{label}</label>
      <div className="numeric-field">
        <input aria-label={`${label} · valeur`} type="number" min={min} max={max} step={step}
          value={input} disabled={disabled} onChange={edit} onBlur={finish}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
        {unit && <span aria-hidden="true">{unit}</span>}
      </div>
    </div>
    <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
      onChange={event => onChange(Number(event.target.value))} />
  </div>
}

export function NumericFields({ fields, values, onChange }) {
  return Object.entries(fields ?? {}).map(([key, field]) => <ValueControl key={key} {...field}
    value={values[key]} onChange={value => onChange({ ...values, [key]: value })} />)
}

const hex = rgb => '#' + rgb.map(value => value.toString(16).padStart(2, '0')).join('')

export function ColorControls({ value, onChange, label = 'Couleur' }) {
  return <>
    <label className="color-picker">{label}
      <input type="color" value={hex(value)}
        onChange={event => onChange(event.target.value.slice(1).match(/../g).map(char => parseInt(char, 16)))} />
    </label>
    {['Rouge RVB', 'Vert RVB', 'Bleu RVB'].map((label, i) => <ValueControl key={label} label={label}
      min={0} max={255} value={value[i]} onChange={channel => onChange(value.map((item, j) => i === j ? Math.round(channel) : item))} />)}
  </>
}

export function Choice({ label, value, options, onChange }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)}>
      {Object.entries(options).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </div>
}
