import test from 'node:test'
import assert from 'node:assert/strict'
import {
  N,
  SIZE,
  id,
  near,
  neighbors,
  group,
  game,
  play,
  clearPlan,
  loopHint,
  chainHint,
  names,
  costs,
  dayKey,
  par,
  rating,
} from '../engine.js'

// Construct a board without chance clusters or chain reactions for isolated rule checks.
function fixture() {
  const s = game(1, 'story', 101)
  s.board.forEach((b, i) => {
    b.c = i % 4
    b.star = b.pearl = false
  })
  return s
}

test('a tap follows orthogonal neighbors without wrapping; a drag can cross a diagonal', () => {
  const s = fixture()
  s.board[1].c = s.board[0].c
  s.board[N + 1].c = 1
  s.board[N + 2].c = s.board[2 * N + 3].c = s.board[0].c
  assert.equal(near(N - 1, N), false)
  assert.equal(near(0, N + 1), true)
  assert.deepEqual(neighbors(0), [1, N])
  assert.deepEqual(group(s, 0), [0, 1])
  const tapped = play(structuredClone(s), [0])
  assert.equal(tapped.removed.length, 2)
  const dragged = play(s, [1, N + 2, 2 * N + 3])
  assert.equal(dragged.removed.length, 3)
  assert.ok(dragged.points > tapped.points)
})

test('invalid paths, fake loops and multiple ability targets never mutate the game', () => {
  for (const mode of ['story', 'daily', 'zen']) {
    const s = game(1, mode)
    s.board.forEach((b) => (b.c = 0))
    s.board[1].c = 1
    const before = structuredClone(s)
    const invalid = [
      [null],
      [[]],
      [[-1]],
      [[SIZE]],
      [[0.5]],
      [['1']],
      [[0, 0]],
      [[0, 2]],
      [[0], true],
      [[2, 3, 4, 5], true],
      [[0, N, 0], true],
      [[0, N], false, 0],
      [[0], false, 3],
      [[0], false, -2],
      [[2, 3, 3 + N, 2 + N], true, 0],
    ]
    if (mode === 'zen') invalid.push([[2, 3, 3 + N, 2 + N], true])
    else invalid.push([[0, 1]], [[0, 1, N + 1, N], true])
    for (const args of invalid) {
      assert.equal(play(s, ...args), undefined)
      assert.deepEqual(s, before)
    }
  }
})

test('diagonal loops count, even without a square', () => {
  const s = fixture()
  const diamond = [1, 2 + N, 1 + 2 * N, N]
  diamond.forEach((p) => (s.board[p].c = 2))
  const hint = loopHint(s)
  assert.ok(hint && hint.length >= 4)
  assert.ok(play(structuredClone(s), hint, true))
  const result = play(s, diamond, true)
  assert.equal(s.loops, 1)
  assert.equal(result.removed.length, s.collected[2])
})

test('a loop eliminates the complete color and earns a star; new stars wait until the next move', () => {
  const s = game(1, 'story', 10)
  const path = loopHint(s)
  assert.ok(path)
  const c = s.board[path[0]].c
  const total = s.board.filter((b) => b.c === c).length
  const result = play(s, path, true)
  assert.equal(result.removed.length, total)
  assert.equal(s.loops, 1)
  assert.equal(s.collected[c], total)
  assert.equal(s.best, total)
  assert.equal(result.reward, true)
  assert.ok(s.board.some((b) => b.star))
  assert.equal(result.stars.length, 0)
})

test('power previews, chain propagation and meter costs agree with execution', () => {
  const s = fixture()
  const center = id(3, 3)
  assert.equal(clearPlan(s, [center], false, 0).hits.size, 9)
  assert.equal(clearPlan(s, [center], false, 1).hits.size, 2 * N - 1)
  assert.equal(
    clearPlan(s, [center], false, 2).hits.size,
    s.board.filter((b) => b.c === s.board[center].c).length,
  )
  s.board[id(4, 3)].star = s.board[id(5, 3)].star = true
  const preview = clearPlan(s, [center], false, 0)
  const { removed, stars } = play(s, [center], false, 0)
  assert.ok(preview.hits.has(id(6, 3)))
  assert.equal(stars.length, 2)
  assert.equal(removed.length, preview.hits.size)
  assert.deepEqual(s.charges, [0, 1, 1])
  assert.deepEqual(s.meter, [0, 0, 0])
  const after = structuredClone(s)
  play(s, [center], false, 0)
  assert.deepEqual(s, after, 'a depleted ability must not spend a move')
  s.meter[0] = costs[0] - 1
  play(s, [0])
  assert.equal(s.charges[0], 1)
})

test('one burst can break ice, collect pearls and water each nearby bud only once', () => {
  const s = fixture()
  const center = id(3, 3)
  s.ice = [center]
  s.board[center].pearl = true
  s.buds[center] = 2
  const first = play(s, [center], false, 0)
  assert.equal(first.ice, 1)
  assert.equal(first.pearl, 1)
  assert.equal(first.flower, 0)
  assert.equal(s.buds[center], 1)
  const next = play(s, [center + 1])
  assert.equal(next.flower, 1)
  assert.equal(next.ice, 0)
  assert.equal(next.pearl, 0)
  assert.equal(s.buds[center], undefined)
})

test('all four gravity directions preserve order and deliver a pearl at the receiving edge', () => {
  // [receiving edge, first neighbor in, second neighbor in]
  const lanes = [
    [id(2, 6), id(2, 5), id(2, 4)],
    [id(0, 2), id(1, 2), id(2, 2)],
    [id(2, 0), id(2, 1), id(2, 2)],
    [id(6, 2), id(5, 2), id(4, 2)],
  ]
  for (const [direction, [edge, first, second]] of lanes.entries()) {
    const s = fixture()
    s.gravity = direction
    s.board[first].pearl = true
    const a = s.board[first].uid,
      b = s.board[second].uid
    const action = play(s, [edge])
    assert.equal(action.pearl, 1)
    assert.equal(s.board[edge].uid, a)
    assert.equal(s.board[edge].pearl, false)
    assert.equal(s.board[first].uid, b)
  }
})

test('daily boards repeat locally, end on move 40, and ignore later actions', () => {
  assert.equal(dayKey(new Date(2026, 11, 27)), 20261227)
  const a = game(1, 'daily', 9)
  const b = game(1, 'daily', 92)
  for (let i = 0; i < 40; i++) {
    assert.equal(a.done, false)
    assert.equal(chainHint(a)?.length, 4)
    const path = [(i * 17) % SIZE]
    play(a, path)
    play(b, path)
  }
  assert.equal(a.done, true)
  assert.equal(a.moves, 40)
  assert.deepEqual(a, b)
  play(a, [0])
  assert.deepEqual(a, b)
})

test('zen keeps playing after 40 moves and allows a mixed-color swipe', () => {
  const s = game(1, 'zen', 120)
  const path = [0, 1, 2, 3]
  assert.ok(new Set(path.map((p) => s.board[p].c)).size > 1)
  assert.equal(play(s, path).removed.length, path.length)
  for (let i = 0; i < 100; i++) play(s, [i % SIZE])
  assert.equal(s.done, false)
  assert.equal(s.moves, 101)
})

test('a single long swipe can recharge twice without leaving an overflowing meter', () => {
  const s = game(1, 'zen', 234)
  s.charges[0] = 0
  s.meter[0] = costs[0] - 1
  const snake = []
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) snake.push(id(y % 2 ? N - x - 1 : x, y))
  }
  assert.equal(play(s, snake).removed.length, SIZE)
  assert.equal(s.charges[0], 2)
  assert.equal(s.meter[0], 0)
})

test('ordinary boards can lack a loop but never lack a playable chain', () => {
  const s = fixture()
  s.board.forEach((b, i) => (b.c = (Math.floor(i / N) % 2) * 2 + ((i % N) % 2)))
  assert.equal(chainHint(s), undefined)
  play(s, [0])
  const path = chainHint(s)
  assert.equal(path.length, 4)
  assert.equal(loopHint(s), undefined)
  assert.equal(play(s, path).removed.length, 4)
})

test('completing a loop goal no longer forces extra squares onto a playable board', () => {
  // This layout has one square and the refill gives a chain but no ring.
  const s = game(13, 'story', 9)
  const path = loopHint(s)
  const mirror = structuredClone(s)
  s.goals = [{ type: 'loop', total: 1, n: 0 }, ...s.goals]
  play(s, path, true)
  play(mirror, path, true)
  assert.equal(s.goals[0].n, 1)
  assert.equal(loopHint(mirror), undefined)
  assert.ok(chainHint(mirror))
  assert.deepEqual(s.board, mirror.board)
  assert.equal(s.seed, mirror.seed)
})

test('all 24 levels can finish without powers across multiple fixed seeds', () => {
  assert.equal(names.length, 24)
  for (let level = 1; level <= names.length; level++) {
    for (const seed of [83, 839, 8390, 83900]) {
      const s = game(level, 'story', seed)
      const label = 'level ' + level + ', seed ' + seed
      assert.ok(par(s) > 0, label)
      // Keep the input stream independent of the board generator. Always take
      // a loop when required; otherwise tap a random position, even a singleton.
      let r = seed
      while (!s.done && s.moves < 500) {
        r = (Math.imul(1664525, r) + 1013904223) >>> 0
        const needsLoop = s.goals.some((g) => g.type === 'loop' && g.n < g.total)
        const path = needsLoop ? loopHint(s) : [Math.floor((r / 4294967296) * SIZE)]
        assert.ok(path, label)
        assert.equal(chainHint(s)?.length, 4, label)
        const before = s.moves
        const result = play(s, path, needsLoop)
        assert.ok(result?.removed.length, label)
        assert.equal(s.moves, before + 1, label)
        assert.equal(s.board.length, SIZE, label)
        assert.equal(new Set(s.board.map((b) => b.uid)).size, SIZE, label)
        assert.ok(
          s.board.every((b) => b.c >= 0 && b.c < s.colors),
          label,
        )
        assert.ok(
          s.goals.every((g) => g.n >= 0 && g.n <= g.total),
          label,
        )
        assert.ok(
          s.charges.every((x) => x >= 0 && x <= 2),
          label,
        )
        assert.ok(
          s.meter.every((x, i) => x >= 0 && x < costs[i]),
          label,
        )
      }
      assert.ok(s.done, label)
      assert.ok(
        s.goals.every((g) => g.n === g.total),
        label,
      )
      assert.equal(s.stars, rating(s), label)
      assert.equal(
        s.pops,
        s.collected.reduce((x, y) => x + y),
        label,
      )
    }
  }
})
