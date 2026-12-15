import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectKeyboard, keyLabel } from '../../../../src/features/preset-editor/toolbar/shortcuts.js'

test('keyboard layouts use browser platform information and map their modifiers', () => {
  assert.equal(detectKeyboard({ platform: 'MacIntel' }), 'mac')
  assert.equal(detectKeyboard({ userAgentData: { platform: 'Windows' }, platform: 'MacIntel' }), 'windows')
  assert.equal(keyLabel('Alt', 'mac'), '⌥')
  assert.equal(keyLabel('Alt', 'windows'), 'Alt')
  assert.equal(keyLabel('Meta', 'mac'), '⌘')
  assert.equal(keyLabel('Control', 'windows'), 'Ctrl')
})
