export function createHistory(document) {
  return { past: [], present: document, future: [] }
}

export function historyReducer(state, action) {
  const { past, present, future } = state
  if (action.type === 'undo' && past.length) {
    return { past: past.slice(0, -1), present: past.at(-1), future: [present, ...future] }
  }
  if (action.type === 'redo' && future.length) {
    return { past: [...past, present], present: future[0], future: future.slice(1) }
  }
  if (action.type === 'commit') {
    const value = typeof action.value === 'function' ? action.value(present) : action.value
    if (JSON.stringify(value) === JSON.stringify(present)) return state
    return { past: [...past.slice(-79), present], present: value, future: [] }
  }
  return state
}
