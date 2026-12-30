// All positions are row-major. The rules are pure data and run without a DOM.
export const N = 7,
  SIZE = N * N
export const themes = ['summer', 'autumn', 'winter', 'spring']
export const chapters = ['盛夏荷塘', '晚枫灯渡', '雪夜温泉', '樱雨初晴']
export const names = [
  '初遇荷风',
  '青柠汽水',
  '小小涟漪',
  '浮光泡影',
  '午后阵雨',
  '听见蝉鸣',
  '第一片枫',
  '暖玉流金',
  '小桥灯火',
  '风的方向',
  '橙色晚霞',
  '暮色满庭',
  '初雪来信',
  '冰下微光',
  '月亮倒影',
  '暖泉流萤',
  '雪落松间',
  '冬夜星河',
  '第一朵花',
  '春水新生',
  '落樱成圈',
  '顺流而下',
  '风吹花信',
  '四季回响',
]
export const goalText = {
  pop: '消除果冻',
  color: '收集指定颜色',
  loop: '画出闭环',
  ice: '击碎薄冰',
  pearl: '收集珍珠',
  flower: '唤醒睡莲',
  star: '引爆星星',
  moves: '剩余步数',
}
export const powers = ['花火', '潮汐', '彩虹']
export const costs = [35, 55, 75]
export const dirs = ['↓', '←', '↑', '→']
const designs = [
  [['pop', 80]],
  [['color', 29, 2]],
  [
    ['loop', 2],
    ['pop', 115],
  ],
  [
    ['star', 4],
    ['pop', 155],
  ],
  [
    ['color', 35, 0],
    ['loop', 2],
  ],
  [
    ['star', 6],
    ['pop', 195],
  ],
  [
    ['pearl', 4],
    ['pop', 175],
  ],
  [
    ['pearl', 5],
    ['color', 38, 1],
  ],
  [
    ['pearl', 6],
    ['star', 6],
    ['pop', 215],
  ],
  [
    ['pearl', 7],
    ['loop', 3],
    ['pop', 240],
  ],
  [
    ['color', 34, 5],
    ['star', 6],
  ],
  [
    ['pearl', 9],
    ['pop', 255],
  ],
  [
    ['ice', 18],
    ['pop', 215],
  ],
  [
    ['ice', 22],
    ['color', 36, 3],
  ],
  [
    ['ice', 24],
    ['pearl', 6],
    ['pop', 240],
  ],
  [
    ['ice', 28],
    ['star', 8],
    ['pop', 260],
  ],
  [
    ['ice', 29],
    ['loop', 5],
    ['pop', 290],
  ],
  [
    ['ice', 34],
    ['pearl', 9],
    ['pop', 295],
  ],
  [
    ['flower', 8],
    ['pop', 260],
  ],
  [
    ['flower', 10],
    ['pearl', 8],
    ['pop', 285],
  ],
  [
    ['flower', 12],
    ['loop', 6],
    ['pop', 320],
  ],
  [
    ['flower', 13],
    ['ice', 24],
    ['pop', 310],
  ],
  [
    ['flower', 14],
    ['star', 10],
    ['pop', 340],
  ],
  [
    ['flower', 16],
    ['pearl', 24],
    ['ice', 32],
  ],
]
export const id = (x, y) => y * N + x
export const col = (p) => p % N,
  row = (p) => Math.floor(p / N)
export const near = (a, b) => Math.max(Math.abs(col(a) - col(b)), Math.abs(row(a) - row(b))) === 1
export function neighbors(p, diagonal = false) {
  let out = []
  for (let y = Math.max(0, row(p) - 1); y <= Math.min(row(p) + 1, N - 1); y++)
    for (let x = Math.max(0, col(p) - 1); x <= Math.min(col(p) + 1, N - 1); x++)
      if (id(x, y) !== p && (diagonal || x === col(p) || y === row(p))) out.push(id(x, y))
  return out
}
export function random(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0
  return s.seed / 4294967296
}
const pick = (s, list) => list[Math.floor(random(s) * list.length)]
export function dayKey(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}
function create(s, color, star = false) {
  return { uid: ++s.uid, c: color, star, pearl: false }
}
export function game(level = 1, mode = 'story', seed = Date.now() >>> 0) {
  const chapter = Math.floor((level - 1) / 6),
    targets = mode === 'story' ? designs[level - 1] : mode === 'daily' ? [['moves', 40]] : []
  const s = {
    level,
    chapter,
    mode,
    day: dayKey(),
    seed: mode === 'daily' ? dayKey() : seed,
    uid: 0,
    board: [],
    ice: [],
    buds: {},
    score: 0,
    goals: targets.map(([type, total, color]) => ({ type, total, color, n: 0 })),
    moves: 0,
    pops: 0,
    best: 0,
    loops: 0,
    stars: 0,
    done: false,
    charges: [1, 1, 1],
    meter: [0, 0, 0],
    collected: [0, 0, 0, 0, 0, 0],
    gravity: 0,
    colors: mode === 'zen' ? 6 : mode === 'daily' ? 5 : level <= 2 ? 4 : level <= 10 ? 5 : 6,
  }
  if (mode === 'story' && level >= 10)
    s.gravity = [10, 16, 22].includes(level)
      ? 1
      : [12, 15, 20, 23].includes(level)
        ? 3
        : [17, 18, 24].includes(level)
          ? 2
          : 0
  if (mode === 'daily') s.gravity = s.day % 4
  const goal = (type) => s.goals.find((g) => g.type === type)?.total || 0
  for (let i = 0; i < SIZE; i++) {
    const prev = neighbors(i).filter((n) => n < i)
    const c = prev.length && random(s) < 0.23 ? s.board[pick(s, prev)].c : Math.floor(random(s) * s.colors)
    s.board.push(create(s, c))
  }
  // An opening with several connected groups, including a visible loop.
  if (level === 1 && mode === 'story') {
    const rows = ['3001223', '3301221', '2113001', '2013300', '0022312', '1332112', '1130033']
    rows
      .join('')
      .split('')
      .forEach((c, i) => (s.board[i].c = Number(c)))
  } else ensureMove(s)
  const pool = Array.from({ length: SIZE }, (_, i) => i)
  const draw = () => pool.splice(Math.floor(random(s) * pool.length), 1)[0]
  for (let i = 0; i < (goal('flower') || (mode === 'daily' ? 4 : 0)); i++) s.buds[draw()] = 2
  for (let i = 0; i < (goal('ice') || (mode === 'daily' ? 8 : 0)); i++) s.ice.push(draw())
  if (goal('star') || mode !== 'story') for (let i of [10, 36]) s.board[i].star = true
  addPearls(s)
  return s
}
export function group(s, p) {
  const found = new Set([p])
  for (const a of found) for (const b of neighbors(a)) if (s.board[b].c === s.board[p].c) found.add(b)
  return [...found]
}
const around = Array.from({ length: SIZE }, (_, p) => neighbors(p, true))
export function loopHint(s) {
  // A square is easiest to recognize and trace.
  for (let p = 0; p < SIZE; p++) {
    if (row(p) === N - 1 || col(p) === N - 1) continue
    const pts = [p, p + 1, p + N + 1, p + N]
    if (pts.every((q) => s.board[q].c === s.board[p].c)) return pts
  }
  // A slanted or longer loop is legal too. Fix its lowest-index cell, then
  // connect two of its neighbors without using the cell or a direct edge
  // between those neighbors (a triangle would have only three vertices).
  for (let p = 0; p < SIZE; p++) {
    const same = (q) => q > p && s.board[q].c === s.board[p].c
    const ends = around[p].filter(same)
    for (let i = 0; i < ends.length - 1; i++)
      for (let j = i + 1; j < ends.length; j++) {
        const start = ends[i],
          end = ends[j]
        const queue = [[p, start]],
          seen = new Set([start])
        for (const path of queue)
          for (const q of around[path.at(-1)]) {
            if (!same(q) || seen.has(q)) continue
            if (q === end) {
              if (path.length >= 3) return [...path, q]
              continue
            }
            seen.add(q)
            queue.push([...path, q])
          }
      }
  }
}
// A cluster with four members is not necessarily a four-cell path. Walk at
// most three edges, disallowing revisits, just like the player's finger.
export function chainHint(s) {
  const path = []
  function extend(p) {
    path.push(p)
    if (path.length === 4) return true
    for (const q of around[p]) {
      if (!path.includes(q) && s.board[q].c === s.board[p].c && extend(q)) return true
    }
    path.pop()
    return false
  }
  for (let p = 0; p < SIZE; p++) if (extend(p)) return path
}
function ensureMove(s) {
  if (s.mode === 'zen') return
  if (s.goals.some((g) => g.type === 'loop' && g.n < g.total)) {
    if (loopHint(s)) return
    const p = id(Math.floor(random(s) * (N - 1)), Math.floor(random(s) * (N - 1)))
    for (const q of [p + 1, p + N, p + N + 1]) s.board[q].c = s.board[p].c
  } else if (!chainHint(s)) {
    // Leave ordinary boards alone whenever possible. A fallback is a run,
    // not a free loop, and never affects earned stars or attached pearls.
    const k = Math.floor(random(s) * N),
      i = Math.floor(random(s) * (N - 3))
    const horizontal = random(s) < 0.5
    const p = horizontal ? id(i, k) : id(k, i),
      step = horizontal ? 1 : N
    for (let j = 1; j < 4; j++) s.board[p + j * step].c = s.board[p].c
  }
}
// Each lane starts at the receiving edge. A pearl arrives when its fruit reaches that edge.
function lane(g, k) {
  return Array.from({ length: N }, (_, i) => [id(k, N - 1 - i), id(i, k), id(k, i), id(N - 1 - i, k)][g])
}
function addPearls(s) {
  const g = s.goals.find((g) => g.type === 'pearl')
  if (!g) return
  const occupied = s.board.filter((b) => b.pearl).length
  const lanes = Array.from({ length: N }, (_, i) => lane(s.gravity, i)).filter(
    (a) => !a.some((p) => s.board[p].pearl),
  )
  const need = Math.min(g.total - g.n, 3) - occupied
  for (let i = 0; i < need; i++) {
    const a = lanes.splice(Math.floor(random(s) * lanes.length), 1)[0]
    s.board[pick(s, a.slice(-3))].pearl = true
  }
}
export function rating(s) {
  if (s.mode !== 'story') return 0
  return 1 + Number(s.moves <= par(s) * 1.65) + Number(s.moves <= par(s))
}
export function par(s) {
  return [11, 11, 11, 13, 14, 15, 14, 17, 16, 17, 20, 22, 19, 22, 20, 21, 21, 23, 21, 22, 23, 23, 24, 22][
    s.level - 1
  ]
}
// Compute the entire causal chain, then compact once. Rewards cannot trigger themselves.
export function clearPlan(s, path, loop, power) {
  const first = path[0],
    c = s.board[first].c,
    hits = new Set(),
    stars = []
  if (power === 0) {
    hits.add(first)
    neighbors(first, true).forEach((p) => hits.add(p))
  } else if (power === 1) {
    s.board.forEach((_, p) => {
      if (row(first) === row(p) || col(first) === col(p)) hits.add(p)
    })
  } else if (power === 2 || loop) {
    s.board.forEach((b, p) => {
      if (b.c === c) hits.add(p)
    })
  } else for (const p of path.length === 1 && s.mode !== 'zen' ? group(s, first) : path) hits.add(p)
  const base = hits.size
  for (const p of hits)
    if (s.board[p].star) {
      stars.push(p)
      for (const q of neighbors(p, true)) hits.add(q)
    }
  return { hits, stars, base }
}
// A closed path stores its first cell once. The closing edge is implied by loop.
function validMove(s, path, loop, power) {
  if (s.done || !Array.isArray(path) || !path.length || path.length > SIZE) return false
  if (typeof loop !== 'boolean' || !Number.isInteger(power) || power < -1 || power >= costs.length)
    return false
  if (power >= 0 && (loop || path.length !== 1 || !s.charges[power])) return false
  if (loop && (s.mode === 'zen' || path.length < 4)) return false
  const seen = new Set()
  for (const [i, p] of path.entries()) {
    if (!Number.isInteger(p) || p < 0 || p >= SIZE || seen.has(p)) return false
    if (i > 0 && !near(path[i - 1], p)) return false
    if (s.mode !== 'zen' && s.board[p].c !== s.board[path[0]].c) return false
    seen.add(p)
  }
  return !loop || near(path[0], path.at(-1))
}
export function play(s, path, loop = false, power = -1, second) {
  if (!validMove(s, path, loop, power)) return
  const { hits, stars, base } = clearPlan(s, path, loop, power)
  const firstCount = hits.size
  let moves = 1, loops = +loop, extraBase = 0
  if (second && power === -1 && (s.mode !== 'daily' || s.moves < 39) &&
      validMove(s, second.path, second.loop, -1)) {
    const other = clearPlan(s, second.path, second.loop, -1)
    const size = hits.size
    for (const cell of other.hits) hits.add(cell)
    if (hits.size > size) {
      moves++
      loops += +second.loop
      extraBase = Math.min(other.base, hits.size - size)
      for (const p of other.stars) if (!stars.includes(p)) stars.push(p)
    }
  }
  const removed = [...hits].map((p) => ({ p, ...s.board[p] }))
  let ice = 0,
    pearl = 0,
    flower = 0
  s.ice = s.ice.filter((p) => {
    if (!hits.has(p)) return true
    ice++
    return false
  })
  for (const key in s.buds)
    if (hits.has(+key) || neighbors(+key).some((p) => hits.has(p))) {
      if (!--s.buds[key]) {
        flower++
        delete s.buds[key]
      }
    }
  for (const b of removed) {
    s.collected[b.c]++
    if (b.pearl) pearl++
  }
  s.pops += hits.size
  if (power >= 0) s.charges[power]--
  else
    costs.forEach((v, i) => {
      if (s.charges[i] === 2) return
      s.meter[i] += hits.size
      while (s.charges[i] < 2 && s.meter[i] >= v) {
        s.meter[i] -= v
        s.charges[i]++
      }
      if (s.charges[i] === 2) s.meter[i] = 0
    })
  s.loops += loops
  s.moves += moves
  s.best = Math.max(s.best, hits.size)
  const reward = power < 0 && s.mode !== 'zen' && (Math.max(base, extraBase) >= 5 || loops)
  const laneOrder = [...Array(N).keys()]
  let generated = false
  for (const k of laneOrder) {
    const line = lane(s.gravity, k),
      rest = line.filter((p) => !hits.has(p)).map((p) => s.board[p])
    while (rest.length < N) {
      const prev = rest.at(-1)
      let c = prev && random(s) < 0.2 ? prev.c : Math.floor(random(s) * s.colors)
      const magic = reward && !generated && line.includes(path.at(-1))
      const st = magic || random(s) < (s.mode === 'zen' ? 0.032 : 0.013)
      if (magic) generated = true
      rest.push(create(s, c, st))
    }
    line.forEach((p, i) => {
      s.board[p] = rest[i]
    })
    if (s.board[line[0]].pearl) {
      s.board[line[0]].pearl = false
      pearl++
    }
  }
  // Never apply a loop multiplier from one hand to the other hand's cells.
  const bonus = loop ? 3 : power < 0 && path.length >= 3 ? 1.6 : 1
  const extraBonus = moves === 2 ? (second.loop ? 3 : second.path.length >= 3 ? 1.6 : 1) : 0
  const extraCount = hits.size - firstCount
  const average = (firstCount * bonus + extraCount * extraBonus) / hits.size
  const points = Math.round(
    (firstCount * 10 + base * base * 2) * bonus +
    (extraCount * 10 + extraBase * extraBase * 2) * extraBonus +
    (stars.length * 80 + ice * 35 + flower * 95 + pearl * 120) * average,
  )
  s.score += points
  const delta = { pop: hits.size, star: stars.length, loop: loops, ice, flower, pearl, moves }
  for (const g of s.goals) {
    const n = g.type === 'color' ? removed.filter((b) => b.c === g.color).length : delta[g.type]
    g.n = Math.min(g.total, g.n + n)
  }
  addPearls(s)
  s.done = s.goals.length > 0 && s.goals.every((g) => g.n >= g.total)
  if (s.done) s.stars = rating(s)
  else ensureMove(s)
  return { removed, points, moves, stars, ice, flower, pearl, reward: generated }
}
