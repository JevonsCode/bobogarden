import test from 'node:test'
import assert from 'node:assert/strict'
import { game, play } from '../engine.js'

test('both gestures clear their original pieces in one gravity step', () => {
  const s = game(1, 'zen', 51)
  const ids = s.board.map(p => p.uid)
  const result = play(s, [0, 1, 2], false, -1, {path:[48, 47], loop:false})
  for (const i of [0, 1, 2, 47, 48]) assert.ok(result.removed.some(p => p.uid === ids[i]))
  assert.equal(s.moves, 2)
  assert.equal(new Set(result.removed.map(p => p.uid)).size, s.pops)
})

test('tapping the same island never counts twice', () => {
  const s = game(1, 'story', 55)
  const copy = structuredClone(s)
  play(s, [0], false, -1, {path:[0],loop:false})
  play(copy, [0])
  assert.deepEqual(s, copy)
})

test('daily limit is preserved even with a pending second gesture', () => {
  const s = game(1, 'daily', 51)
  s.moves = 39
  s.goals[0].n = 39
  play(s, [0], false, -1, {path:[48],loop:false})
  assert.equal(s.moves, 40)
  assert.equal(s.done, true)
})
