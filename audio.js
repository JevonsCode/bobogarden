// All effects are short, locally generated samples. Cache them so a long swipe
// can play many overlapping droplets without spawning a graph per oscillator.
const rate = 24000
const random = (min, max) => min + Math.random() * (max - min)

function sound(ctx, type) {
  const seconds = {
    pop: 0.17,
    tap: 0.1,
    bomb: 0.57,
    wave: 0.74,
    rainbow: 0.63,
    win: 1.02,
    start: 0.39,
    reward: 0.6,
  }[type]
  const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate)
  const out = buffer.getChannelData(0)

  // A water bubble rings at a rapidly shifting frequency as its neck closes.
  function droplet(at, duration, from, to, amp, bend = 6) {
    const offset = Math.round(at * rate)
    const count = Math.min(Math.floor(duration * rate), out.length - offset)
    const attack = Math.max(8, Math.min(count * 0.13, rate * 0.002))
    let phase = 0
    for (let i = 0; i < count; i++) {
      const t = i / count
      const hz = to + (from - to) * Math.exp(-bend * t)
      phase += (hz * 2 * Math.PI) / rate
      const env = Math.min(1, i / attack) * (1 - t) ** 3
      out[offset + i] += amp * env * Math.sin(phase)
    }
  }

  function spray(at, duration, volume, softness, attack) {
    const offset = Math.round(at * rate)
    const count = Math.min(Math.floor(duration * rate), out.length - offset)
    let smooth = 0,
      bass = 0
    for (let i = 0; i < count; i++) {
      smooth += (random(-1, 1) - smooth) * softness
      bass += (smooth - bass) * 0.045
      const t = i / count
      const env = Math.min(1, t / attack) * (1 - t) ** 2
      out[offset + i] += volume * env * (smooth - bass)
    }
  }

  function fizz(start, duration, amount, pitch) {
    for (let i = 0; i < amount; i++) {
      const t = (i + Math.random()) / amount
      const f = pitch * random(0.63, 1.64)
      droplet(start + t * duration, random(0.045, 0.135), f, f * 1.7, 0.14 * (1 - 0.7 * t))
    }
  }

  if (type === 'pop') {
    droplet(0, 0.1, 302, 115, 0.39, 8)
    droplet(0.003, 0.123, 346, 824, 0.51, 5)
    droplet(0.022, 0.087, 860, 1572, 0.082)
    droplet(0.047, 0.106, 595, 1024, 0.058)
    spray(0, 0.039, 0.32, 0.53, 0.035)
  } else if (type === 'tap') {
    droplet(0, 0.084, 520, 268, 0.46)
    droplet(0.002, 0.05, 925, 1084, 0.09)
    spray(0, 0.026, 0.16, 0.61, 0.03)
  } else if (type === 'bomb') {
    droplet(0, 0.38, 338, 68, 0.71, 16)
    droplet(0.008, 0.175, 180, 439, 0.28)
    spray(0.003, 0.44, 1.23, 0.2, 0.04)
    fizz(0.027, 0.41, 23, 520)
  } else if (type === 'wave') {
    spray(0, 0.66, 1.24, 0.13, 0.25)
    spray(0.1, 0.49, 0.41, 0.43, 0.23)
    droplet(0.1, 0.34, 117, 245, 0.255, 3)
    fizz(0.043, 0.56, 38, 491)
  } else {
    const win = type === 'win'
    const pitch = { rainbow: 836, reward: 1107, start: 373, win: 661 }[type]
    droplet(0, 0.17, pitch * 0.42, pitch, 0.35)
    droplet(0.014, 0.24, 251, 136, 0.34)
    spray(0, seconds * 0.8, 0.53, 0.34, 0.21)
    fizz(0.028, seconds - 0.16, Math.floor(seconds * 27), pitch)
    if (type !== 'start') {
      // A thin glass rim, struck once, with inharmonic, decaying overtones.
      const at = win ? 0.21 : 0.061
      for (const ratio of [1, 1.49, 2.56, 3.97]) {
        const hz = pitch * 1.52 * ratio
        droplet(at, (seconds - at) / Math.sqrt(ratio), hz * 1.025, hz, 0.16 / ratio, 44)
      }
    }
  }
  return buffer
}

export class WaterAudio {
  constructor() {
    this.enabled = true
    this.samples = new Map()
    this.nextPop = 0
    this.lastEffect = new Map()
    // Allocate the graph during load, before interactive play. No source is
    // started and no suspended context resumed until a player gesture.
    this.prepare()
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 50))
    idle(() => {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
      if (!Offline || this.samples.size) return
      try {
        const bufferFactory = new Offline(1, 1, rate)
        for (const kind of ['pop', 'tap', 'reward', 'rainbow']) {
          this.samples.set(kind, sound(bufferFactory, kind))
        }
      } catch {
        /* Older browsers create each buffer on first use. */
      }
    })
  }

  prepare() {
    if (!this.enabled) return
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        let ctx
        try {
          ctx = new Context({ latencyHint: 'interactive', sampleRate: 48000 })
        } catch {
          ctx = new Context()
        }
        const gain = ctx.createGain()
        gain.gain.value = 0.51
        const compressor = ctx.createDynamicsCompressor()
        compressor.threshold.value = -11
        compressor.knee.value = 8
        compressor.ratio.value = 9
        compressor.attack.value = 0.002
        compressor.release.value = 0.095
        gain.connect(compressor)
        compressor.connect(ctx.destination)
        this.ctx = ctx
        this.gain = gain
        this.nextPop = 0
        this.lastEffect.clear()
        this.primed = false
      }
    } catch {
      /* Retry inside the next user gesture. */
    }
  }

  unlock() {
    if (!this.enabled) return
    this.prepare()
    if (!this.ctx) return
    try {
      if (!this.primed) {
        const { ctx, gain } = this
        this.primed = true
        // Prime iOS audio within the actual pointer gesture.
        const silent = ctx.createBufferSource()
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
        silent.connect(gain)
        silent.start()
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      // Gameplay should still work if audio is unavailable.
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled
    if (enabled) this.unlock()
    if (this.gain) this.gain.gain.setTargetAtTime(enabled ? 0.51 : 0, this.ctx.currentTime, 0.006)
  }

  _play(type, when, speed, volume, pan) {
    const ctx = this.ctx
    if (!this.samples.has(type)) this.samples.set(type, sound(ctx, type))
    const src = ctx.createBufferSource()
    src.buffer = this.samples.get(type)
    src.playbackRate.value = speed
    const gain = ctx.createGain()
    gain.gain.value = volume
    src.connect(gain)
    if (pan && ctx.createStereoPanner) {
      const spatial = ctx.createStereoPanner()
      spatial.pan.value = pan
      gain.connect(spatial)
      spatial.connect(this.gain)
    } else {
      gain.connect(this.gain)
    }
    src.start(when)
  }

  pop(i = 1, x = 0.5) {
    if (!this.enabled || !this.ctx) return
    const now = this.ctx.currentTime
    // Spread simultaneous pops a few milliseconds apart; keep input latency bounded.
    if (this.nextPop > now + 0.065) return
    const at = Math.max(this.nextPop, now)
    const density = Math.max(0, 1 - (now - this.nextPop) / 0.067)
    this.nextPop = at + 0.014
    const lift = 1 - Math.exp(-Math.max(0, i - 1) / 11)
    const speed = (0.91 + lift * 0.53) * random(0.92, 1.08)
    this._play('pop', at, speed, 0.88 / Math.sqrt(1 + density), Math.max(-0.43, Math.min(0.43, x - 0.5)))
  }

  effect(type) {
    if (!this.enabled || !this.ctx) return
    if (!['tap', 'bomb', 'wave', 'rainbow', 'win', 'reward', 'start'].includes(type)) return
    const now = this.ctx.currentTime
    if (now - (this.lastEffect.get(type) ?? -1) < (type === 'tap' ? 0.035 : 0.11)) return
    this.lastEffect.set(type, now)
    this._play(type, now, random(0.96, 1.04), type === 'tap' ? 0.78 : 0.88, 0)
  }
}
