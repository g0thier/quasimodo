import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHistory, historyReducer } from '../../../src/features/preset-editor/history.js'

test('undo, redo and a new branch retain committed snapshots', () => {
  let state = createHistory('a')
  state = historyReducer(state, { type: 'commit', value: 'b' })
  state = historyReducer(state, { type: 'undo' })
  assert.equal(state.present, 'a')
  assert.equal(historyReducer(state, { type: 'redo' }).present, 'b')
  assert.deepEqual(historyReducer(state, { type: 'commit', value: 'c' }).future, [])
})
