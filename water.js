import { row, col, loopHint, clearPlan, near } from './engine.js?v=2'

const palette = ['#ff67ab', '#ffcd1b', '#a3ef29', '#5ae4ff', '#c388ff', '#ff9e39']
const point = (p) => [100 + col(p) * 100, 100 + row(p) * 100]
const TAU = Math.PI * 2
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const assets = {}
const all = [...Array.from({ length: 6 }, (_, i) => 'j' + i), 'star', 'pearl', 'ice', 'lotus']
export const ready = Promise.all(
  all.map(
    (name) =>
      new Promise((ok, fail) => {
        const img = (assets[name] = new Image())
        img.onload = ok
        img.onerror = fail
        img.src = 'assets/' + name + '.webp'
      }),
  ),
)
function badge(ctx, key, x, y, w, h = w) {
  const img = assets[key]
  if (!img.naturalWidth) return
  const f = Math.min(w / img.naturalWidth, h / img.naturalHeight)
  const sw = img.naturalWidth * f,
    sh = img.naturalHeight * f
  ctx.drawImage(img, x - sw / 2, y - sh / 2, sw, sh)
}
function circle(ctx, x, y, r, fill, stroke, lw = 1, ratio = 1) {
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * ratio, 0, 0, TAU)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.lineWidth = lw
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}
function sparkle(ctx, x, y, r) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r * 0.75, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r * 0.75, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fillStyle = '#fff'
  ctx.fill()
}
export class Water {
  constructor(canvas, getState, perform, audio, flash) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.get = getState
    this.perform = perform
    this.audio = audio
    this.flash = flash
    this.fx = []
    this.motion = new Map()
    this.fingers = new Map()
    this.power = -1
    this.hover = -1
    this.cursor = 24
    this.guide = 0
    new ResizeObserver(() => this.size()).observe(canvas)
    this.size()
    canvas.addEventListener('pointerdown', (e) => this.down(e))
    canvas.addEventListener('pointermove', (e) => this.move(e))
    canvas.addEventListener('pointerup', (e) => this.up(e))
    canvas.addEventListener('pointerleave', () => (this.hover = -1))
    canvas.addEventListener('lostpointercapture', (e) => {
      this.release(e.pointerId, false)
    })
    canvas.addEventListener('pointercancel', (e) => {
      this.release(e.pointerId, false)
    })
    canvas.addEventListener('keydown', (e) => this.key(e))
    window.addEventListener('blur', () => this.cancel())
    window.addEventListener('resize', () => this.cancel())
    this.frame = this.frame.bind(this)
    requestAnimationFrame(this.frame)
  }
  size() {
    const w = Math.min(
      1700,
      Math.ceil(this.canvas.getBoundingClientRect().width * Math.max(1.25, devicePixelRatio)),
    )
    this.canvas.width = this.canvas.height = w
    this.ctx.setTransform(w / 800, 0, 0, w / 800, 0, 0)
    this.ctx.lineCap = this.ctx.lineJoin = 'round'
  }
  reset() {
    this.motion.clear()
    this.fx = []
    this.guide = 0
    this.cancel()
    this.power = -1
    this.time = performance.now()
  }
  cancel() {
    this.fingers.clear()
    this.gesture = null
    this.hover = -1
    this.last = performance.now()
  }
  locate(e) {
    const r = this.canvas.getBoundingClientRect()
    return [((e.clientX - r.left) * 800) / r.width, ((e.clientY - r.top) * 800) / r.height]
  }
  hit(x, y, r = 61) {
    const i = Math.round((x - 100) / 100),
      j = Math.round((y - 100) / 100)
    if (i < 0 || i > 6 || j < 0 || j > 6 || Math.hypot(x - 100 - i * 100, y - 100 - j * 100) > r) return -1
    return j * 7 + i
  }
  down(e) {
    const s = this.get()
    const limit = this.power >= 0 ? 1 : s.mode === 'daily' ? Math.min(2, 40 - s.moves) : 2
    if (e.button !== 0 || this.gesture || this.fingers.size >= limit || s.done) return
    e.preventDefault()
    const [x, y] = this.locate(e),
      p = this.hit(x, y)
    if (p < 0) return
    this.audio.unlock()
    this.canvas.setPointerCapture(e.pointerId)
    this.fingers.set(e.pointerId, { id: e.pointerId, path: [p], x, y, ox: x, oy: y, loop: false, dist: 0 })
    this.last = performance.now()
    this.hover = -1
    this.guide = 0
    this.audio.pop(1, x / 800)
  }
  visit(p, g = this.gesture) {
    const s = this.get()
    if (p < 0 || !g || g.loop) return
    if (this.power >= 0) {
      g.path = [p]
      return
    }
    const path = g.path,
      tail = path.at(-1)
    if (!near(tail, p) || (s.mode !== 'zen' && s.board[p].c !== s.board[path[0]].c)) return
    if (path.at(-2) === p) {
      path.pop()
      return
    }
    if (path[0] === p && path.length >= 4 && s.mode !== 'zen') {
      g.loop = true
      this.audio.effect('reward')
      return
    }
    if (!path.includes(p)) {
      path.push(p)
      this.audio.pop(path.length, point(p)[0] / 800)
    }
  }
  move(e) {
    const [x, y] = this.locate(e),
      g = this.fingers.get(e.pointerId)
    if (!g || g.released) {
      this.hover = e.pointerType === 'mouse' ? this.hit(x, y, 49) : -1
      return
    }
    const steps = Math.min(90, Math.ceil(Math.hypot(g.x - x, g.y - y) / 16))
    for (let t = 1; t <= steps; t++)
      this.visit(this.hit(g.x + ((x - g.x) * t) / steps, g.y + ((y - g.y) * t) / steps, 43), g)
    g.x = x
    g.y = y
    g.dist = Math.max(g.dist, Math.hypot(x - g.ox, y - g.oy))
  }
  up(e) {
    const g = this.fingers.get(e.pointerId)
    if (!g) return
    this.move(e)
    const valid = g.x >= 24 && g.x <= 776 && g.y >= 24 && g.y <= 776
    const missed = g.dist > 77 && g.path.length === 1 && this.power < 0
    if (missed) this.flash(this.get().mode === 'zen' ? '贴着果冻划过去' : '连同色果冻，斜着也可以')
    this.release(e.pointerId, valid && !missed)
  }
  release(id, keep) {
    const g = this.fingers.get(id)
    if (!g || g.released) return
    if (keep) g.released = true
    else this.fingers.delete(id)
    // Resolve both selections on the same board before gravity moves anything.
    const batch = [...this.fingers.values()]
    if (batch.some(a => !a.released)) return
    this.cancel()
    if (batch.length) this.perform(batch[0].path, batch[0].loop, this.power, batch[1])
  }
  key(e) {
    const steps = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }
    if (e.key === 'Escape') {
      this.cancel()
      return
    }
    if (this.fingers.size) return
    if (!(e.key in steps) && !['Enter', ' '].includes(e.key)) return
    e.preventDefault()
    this.audio.unlock()
    if (e.key in steps) {
      let p = this.cursor + steps[e.key]
      if (p < 0 || p >= 49 || !near(this.cursor, p)) return
      if (e.shiftKey) {
        this.gesture ??= { id: 'key', path: [this.cursor], loop: false }
        this.visit(p)
      } else this.cancel()
      this.cursor = p
    } else {
      const g = this.gesture
      this.cancel()
      this.perform(g?.path || [this.cursor], g?.loop || false, this.power)
    }
  }
  burst(old, result, loop, power) {
    const s = this.get(),
      now = performance.now()
    const seen = new Map(old.map((b, i) => [b.uid, i]))
    const fall = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ][s.gravity]
    const len = result.removed.length
    const delay = reduced ? 0 : loop ? 110 : 32
    s.board.forEach((b, i) => {
      const prev = seen.get(b.uid)
      if (prev === i) return
      const [x, y] = point(i),
        [u, v] = prev == null ? [x + fall[0] * 122, y + fall[1] * 122] : point(prev)
      this.motion.set(b.uid, {
        start: now + delay + (i % 4) * 8,
        dx: u - x,
        dy: v - y,
        fresh: prev == null,
      })
    })
    if (this.motion.size > 248)
      this.motion = new Map([...this.motion].filter(([id]) => s.board.some((b) => b.uid === id)))
    result.removed.forEach(({ p, c }, i) => {
      const [x, y] = point(p),
        start = now + (reduced ? 0 : Math.min(120, i * 9))
      this.fx.push({ x, y, c, start, kind: 'pop' })
      if (!reduced)
        for (let k = 0; k < (len > 20 ? 5 : 10); k++) {
          const a = Math.random() * TAU,
            v = 50 + Math.random() * 100
          this.fx.push({
            x,
            y,
            c,
            start,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 65,
            r: Math.random() * 7 + 4,
            kind: k % 3 ? 'drop' : 'star',
          })
        }
    })
    if (loop || power >= 0 || result.stars.length) {
      this.fx.push({ x: 400, y: 400, start: now, c: result.removed[0].c, kind: 'wave' })
      if (!reduced) {
        this.canvas.parentElement.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(.985) translateY(2px)' },
            { transform: 'scale(1.012)' },
            { transform: 'scale(1)' },
          ],
          { duration: 280 },
        )
        if (navigator.vibrate && navigator.userActivation?.isActive)
          navigator.vibrate(loop ? [16, 22, 24] : 13)
      }
    }
    if (this.fx.length > 700) this.fx.splice(0, this.fx.length - 700)
    for (let j = 1; j < Math.min(9, len); j++)
      setTimeout(() => this.audio.pop(j + 1, point(result.removed[j].p)[0] / 800), j * 20)
  }
  frame(t) {
    requestAnimationFrame(this.frame)
    if (document.hidden || document.querySelector('dialog[open]')) return
    const ctx = this.ctx,
      s = this.get(),
      trails = this.gesture ? [this.gesture] : [...this.fingers.values()],
      g = trails[0]
    if (!s) return
    ctx.clearRect(0, 0, 800, 800)
    const time = reduced ? 0 : t / 1000
    const path = g?.path || []
    const hover = this.hover >= 0 ? [this.hover] : []
    const plan =
      path.length || hover.length ? clearPlan(s, path.length ? path : hover, g?.loop, this.power) : null
    if (trails.length === 2) {
      const other = trails[1]
      for (const cell of clearPlan(s, other.path, other.loop, -1).hits) plan.hits.add(cell)
    }
    const hint =
      this.guide > t ||
      (s.mode === 'story' && !s.moves && s.level <= 3 && t - (this.last || this.time) > 3700)
    const example = hint && !g && this.power === -1 ? loopHint(s) : null
    const focus = this.canvas.matches(':focus-visible')
    for (let i = 0; i < 49; i++) {
      const [x, y] = point(i)
      circle(ctx, x, y + 15, 45, '#00475834', null, 0, 0.79)
      circle(ctx, x, y + 31, 45, null, '#abfffa61', 2, 0.32)
      if (s.buds[i]) circle(ctx, x, y, 50, '#49a96f99', '#e1fb9a', 3, 0.83)
      if (plan?.hits.has(i) || (focus && this.cursor === i)) {
        circle(ctx, x, y, 48, '#fffaadab', '#fffaac', 6)
      }
    }
    s.board.forEach((b, i) => {
      const [x, y] = point(i)
      const m = this.motion.get(b.uid)
      const dt = m ? (t - m.start) / (reduced ? 85 : 315) : 2
      const selected = plan?.hits.has(i),
        pressed = trails.some(a => a.path.includes(i))
      const idle = Math.sin(time * 2.7 + b.uid * 3.72)
      let scale = pressed ? 1.085 : selected ? 1.055 : 1
      let squash = idle * 0.014,
        dx = 0,
        dy = idle * 2
      ctx.save()
      if (dt < 1) {
        const p = Math.max(0, dt)
        const spring = (1 - p) ** 3 * Math.cos(p * 6.4)
        if (!reduced) {
          dx = m.dx * spring
          dy += m.dy * spring
          squash += 0.13 * Math.sin(p * 10) * (1 - p)
        }
        if (m.fresh) {
          ctx.globalAlpha = Math.min(1, p * 3.5)
          scale *= 1 - spring * 0.5
        }
      } else if (m) this.motion.delete(b.uid)
      if (pressed) squash += Math.sin(time * 16) * 0.045
      ctx.translate(x + dx, y + dy)
      ctx.scale((1 + squash) * scale, (1 - squash) * scale)
      ctx.rotate(0.035 * Math.sin(time * 1.6 + b.uid))
      badge(ctx, 'j' + b.c, 0, 0, 96, 96)
      if (b.star) {
        badge(ctx, 'star', 30, -24, 43)
        sparkle(ctx, 34, -33, 7 + Math.sin(time * 6) * 3)
      }
      if (b.pearl) badge(ctx, 'pearl', -24, 25, 53)
      ctx.restore()
      if (s.ice.includes(i)) {
        // Leave the fruit's color visible through the middle of the ice.
        ctx.globalAlpha = 0.17
        badge(ctx, 'ice', x, y, 100)
        ctx.globalAlpha = 1
        ctx.beginPath()
        ctx.roundRect(x - 46, y - 46, 92, 92, 19)
        ctx.lineWidth = 5
        ctx.strokeStyle = '#83e2ff'
        ctx.stroke()
        ctx.lineWidth = 2
        ctx.strokeStyle = '#edffff'
        ctx.stroke()
        badge(ctx, 'ice', x - 30, y - 29, 39)
      }
      if (s.buds[i]) badge(ctx, 'lotus', x + 26, y + 28, s.buds[i] === 2 ? 37 : 51)
    })
    if (example) {
      const tick = (time * 0.74) % 1
      for (let p of example) circle(ctx, ...point(p), 49 + 3 * Math.sin(tick * TAU), null, '#ffffcf', 4)
      const step = tick * example.length,
        i = Math.floor(step)
      const [x, y] = point(example[i]),
        [a, b] = point(example[(i + 1) % example.length])
      circle(ctx, x + (a - x) * (step - i), y + (b - y) * (step - i), 12, '#fff', '#efa546', 5)
    }
    for (const g of trails) {
      const path = g.path
      ctx.beginPath()
      path.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...point(p)))
      if (g.loop) ctx.closePath()
      else if (g.id !== 'key' && this.power < 0) ctx.lineTo(g.x, g.y)
      ctx.strokeStyle = '#0a696792'
      ctx.lineWidth = 19
      ctx.stroke()
      ctx.strokeStyle = g.loop ? '#fff284' : g === trails[0] ? '#fffee4' : '#80fff5'
      ctx.lineWidth = 12
      ctx.stroke()
      for (let p of path) circle(ctx, ...point(p), 10, 'white', '#ffd86f', 3)
    }
    if (this.fx.length) this.effects(t)
  }
  effects(t) {
    const ctx = this.ctx
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(26, 26, 748, 748, 51)
    ctx.clip()
    this.fx = this.fx.filter((f) => {
      const u = (t - f.start) / (reduced ? 140 : f.kind === 'pop' ? 325 : 595)
      if (u < 0) return true
      if (u >= 1) return false
      ctx.globalAlpha = 1 - u
      if (f.kind === 'pop') {
        if (u < 0.36) badge(ctx, 'j' + f.c, f.x, f.y, 94 * (1 - u * 2.7))
        circle(ctx, f.x, f.y, 28 + u * 72, null, '#ecfffc', 6 - u * 5, 0.84)
      } else if (f.kind === 'wave') {
        circle(ctx, f.x, f.y, 85 + u * 570, null, '#fff7c4', 16 * (1 - u))
      } else {
        const x = f.x + f.vx * u,
          y = f.y + f.vy * u + 160 * u * u
        if (f.kind === 'drop') circle(ctx, x, y, f.r * (1 - u * 0.6), palette[f.c], 'white', 1.8)
        else sparkle(ctx, x, y, f.r * 1.6)
      }
      return true
    })
    ctx.restore()
  }
}