import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHistory, historyReducer } from '../../../src/features/preset-editor/history.js'
import { constrainedHandle, convertAnchor } from '../../../src/features/preset-editor/pen.js'

test('undo, redo and a new branch retain committed snapshots', () => {
  let state = createHistory('a')
  state = historyReducer(state, { type: 'commit', value: 'b' })
  state = historyReducer(state, { type: 'undo' })
  assert.equal(state.present, 'a')
  assert.equal(historyReducer(state, { type: 'redo' }).present, 'b')
  assert.deepEqual(historyReducer(state, { type: 'commit', value: 'c' }).future, [])
})

test('pen angle constraint uses display aspect ratio and conversion is reversible', () => {
  const handle = constrainedHandle([0.4, 0.7], 2)
  assert(Math.abs(handle[0] * 2 - handle[1]) < 1e-10)
  const points = [[0, 0], [0.4, 0.3], [1, 1]].map(at => ({ at, in: [0, 0], out: [0, 0] }))
  const smooth = convertAnchor(points, 1)
  assert(smooth[1].out[0] > 0)
  assert.deepEqual(convertAnchor(smooth, 1)[1].out, [0, 0])
})
