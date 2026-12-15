import { useEffect, useState } from 'react'

export function detectKeyboard(navigator) {
  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || ''
  return /mac|iphone|ipad|ipod/i.test(platform) ? 'mac' : 'windows'
}

export function usePressedKeys() {
  const [keys, setKeys] = useState([])
  useEffect(() => {
    function down(event) {
      const { code, key, repeat } = event
      if (!repeat) setKeys(previous => previous.some(entry => entry.code === code) ? previous : [...previous, { code, key }])
    }
    function up(event) { setKeys(previous => previous.filter(entry => entry.code !== event.code)) }
    function reset() { setKeys([]) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [])
  return keys
}

export function keyLabel(key, layout) {
  const modifierLabels = layout === 'mac'
    ? { Meta: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧' }
    : { Meta: 'Win', Control: 'Ctrl', Alt: 'Alt', Shift: 'Maj' }
  const commonLabels = { ' ': 'Espace', Escape: 'Échap', Backspace: '⌫', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }
  return modifierLabels[key] ?? commonLabels[key] ?? (key.length === 1 ? key.toUpperCase() : key)
}
