import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closeResumedPath, constrainedHandle, convertAnchor, cutPath, nearestSegment, resumePath, splitSegment } from '../../../../src/features/preset-editor/drawing/pen.js'

function evaluate(first, last, t) {
  return first.at.map((a, axis) => {
    const d = last.at[axis]
    const b = a + first.out[axis]
    const c = d + last.in[axis]
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t ** 2 * (1 - t) + d * t ** 3
  })
}

test('inserting an anchor on a curved segment preserves all sampled positions', () => {
  const points = [{ at: [0.1, 0.5], in: [0, 0], out: [0.2, -0.4] },
    { at: [0.9, 0.5], in: [-0.2, 0.4], out: [0, 0] }]
  const hit = nearestSegment(points, evaluate(...points, 0.37), [500, 300], false)
  assert.equal(hit.index, 0)
  assert(Math.abs(hit.t - 0.37) < 0.001)
  const [first, added, last] = splitSegment(points, hit.index, hit.t)
  for (let step = 0; step <= 20; step++) {
    const t = step / 20
    const original = evaluate(...points, t)
    const split = t < hit.t ? evaluate(first, added, t / hit.t) : evaluate(added, last, (t - hit.t) / (1 - hit.t))
    assert(split.every((value, axis) => Math.abs(value - original[axis]) < 1e-10))
  }
  assert.equal(nearestSegment(points, [0.5, 0.95], [500, 300], false), undefined)
  const closed = splitSegment(points, 1, 0.5)
  assert.equal(closed.length, 3)
  assert.deepEqual(closed.at(-1).at, [0.5, 0.5])
})

test('scissors preserve the Bézier pieces and split only at distinct anchors', () => {
  const nodes = [{ at: [0, 0], in: [0, 0], out: [0.2, -0.4] },
    { at: [1, 0], in: [-0.2, 0.4], out: [0, 0] },
    { at: [1, 1], in: [0, 0], out: [0, 0] }]
  const [opened] = cutPath(nodes, true, 0, 0.4)
  assert.deepEqual(opened[0].at, opened.at(-1).at)
  assert.deepEqual(opened[0].in, [0, 0])
  assert.deepEqual(opened.at(-1).out, [0, 0])
  assert.deepEqual(evaluate(opened[0], opened[1], 0.5), evaluate(nodes[0], nodes[1], 0.7))
  const [first, second] = cutPath(opened, false, 2)
  assert.deepEqual(first.at(-1).at, nodes[2].at)
  assert.deepEqual(second[0].at, nodes[2].at)
  assert.deepEqual(cutPath(second, false, 0), [])
  assert.deepEqual(cutPath(second, false, second.length - 1), [])
})

test('resuming either cut endpoint and closing it restores the original handles', () => {
  const nodes = [{ at: [0, 0], in: [0, 0.2], out: [0.3, 0] },
    { at: [1, 0], in: [-0.3, 0], out: [0, 0.2] },
    { at: [1, 1], in: [0, -0.2], out: [-0.2, 0] }]
  const [opened] = cutPath(nodes, true, 0)
  assert.deepEqual(closeResumedPath(resumePath(opened, opened.length - 1)), nodes)
  const reversed = closeResumedPath(resumePath(opened, 0))
  assert.deepEqual(reversed[0], { at: nodes[0].at, in: nodes[0].out, out: nodes[0].in })
  assert.deepEqual(reversed.slice(1).map(({ at }) => at), [nodes[2].at, nodes[1].at])
})

test('pen angle constraint uses display aspect ratio and conversion is reversible', () => {
  const handle = constrainedHandle([0.4, 0.7], 2)
  assert(Math.abs(handle[0] * 2 - handle[1]) < 1e-10)
  const points = [[0, 0], [0.4, 0.3], [1, 1]].map(at => ({ at, in: [0, 0], out: [0, 0] }))
  const smooth = convertAnchor(points, 1)
  assert(smooth[1].out[0] > 0)
  assert.deepEqual(convertAnchor(smooth, 1)[1].out, [0, 0])
})
