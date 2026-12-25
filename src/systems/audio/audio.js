// SE7ENX procedural audio engine — everything synthesized with WebAudio.
// No copyrighted samples: switch clicks, relay clunks, ambience, weather, UI.
class AudioEngine {
  constructor() {
    this.ctx = null
    this.master = null
    this.sfx = null
    this.ambBus = null
    this.noiseBuf = null
    this.ambienceNodes = []
    this.footSide = 0
    this.lastStep = 0
    this.enabled = true
    this.masterVol = 0.8
    this.ambVol = 0.65
    this.weather = 'clear'
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    this.ctx = new AC()

    const comp = this.ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 4
    comp.connect(this.ctx.destination)

    this.master = this.ctx.createGain()
    this.master.gain.value = this.enabled ? this.masterVol : 0
    this.master.connect(comp)

    this.sfx = this.ctx.createGain()
    this.sfx.gain.value = 1
    this.sfx.connect(this.master)

    this.ambBus = this.ctx.createGain()
    this.ambBus.gain.value = this.ambVol
    this.ambBus.connect(this.master)

    // shared noise buffer (2 s)
    const len = this.ctx.sampleRate * 2
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = this.noiseBuf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1

    this.#startAmbience()
  }

  #noiseSource(loop = true) {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = loop
    return src
  }

  #startAmbience() {
    const ctx = this.ctx
    const t = ctx.currentTime

    // room tone — deep brown-ish hum
    const room = this.#noiseSource()
    const roomLP = ctx.createBiquadFilter()
    roomLP.type = 'lowpass'
    roomLP.frequency.value = 140
    const roomG = ctx.createGain()
    roomG.gain.value = 0.05
    room.connect(roomLP).connect(roomG).connect(this.ambBus)
    room.start(t)

    // distant traffic rumble with slow swell
    const traf = this.#noiseSource()
    const trafBP = ctx.createBiquadFilter()
    trafBP.type = 'bandpass'
    trafBP.frequency.value = 90
    trafBP.Q.value = 0.6
    const trafG = ctx.createGain()
    trafG.gain.value = 0.018
    const trafLFO = ctx.createOscillator()
    trafLFO.frequency.value = 0.07
    const trafLFOAmt = ctx.createGain()
    trafLFOAmt.gain.value = 0.01
    trafLFO.connect(trafLFOAmt).connect(trafG.gain)
    traf.connect(trafBP).connect(trafG).connect(this.ambBus)
    traf.start(t)
    trafLFO.start(t)

    // wind — band-passed noise, slowly wandering
    this.windG = ctx.createGain()
    this.windG.gain.value = 0.0
    const wind = this.#noiseSource()
    const windBP = ctx.createBiquadFilter()
    windBP.type = 'bandpass'
    windBP.frequency.value = 520
    windBP.Q.value = 0.4
    const windLFO = ctx.createOscillator()
    windLFO.frequency.value = 0.11
    const windLFOAmt = ctx.createGain()
    windLFOAmt.gain.value = 260
    windLFO.connect(windLFOAmt).connect(windBP.frequency)
    wind.connect(windBP).connect(this.windG).connect(this.ambBus)
    wind.start(t)
    windLFO.start(t)

    // rain bed (gain driven by weather preset)
    this.rainG = ctx.createGain()
    this.rainG.gain.value = 0
    const rain = this.#noiseSource()
    const rainHP = ctx.createBiquadFilter()
    rainHP.type = 'highpass'
    rainHP.frequency.value = 900
    const rainLP = ctx.createBiquadFilter()
    rainLP.type = 'lowpass'
    rainLP.frequency.value = 7500
    rain.connect(rainHP).connect(rainLP).connect(this.rainG).connect(this.ambBus)
    rain.start(t)

    this.ambienceNodes = [room, traf, wind, rain]
  }

  setEnabled(v) {
    this.enabled = v
    if (this.master) this.master.gain.setTargetAtTime(v ? this.masterVol : 0, this.ctx.currentTime, 0.08)
  }

  setMaster(v) {
    this.masterVol = v
    if (this.master && this.enabled) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }

  setAmbience(v) {
    this.ambVol = v
    if (this.ambBus) this.ambBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05)
  }

  setWeather(w) {
    this.weather = w
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const rainOn = w === 'rain'
    const cloudy = w === 'cloudy'
    this.rainG.gain.setTargetAtTime(rainOn ? 0.14 : 0, t, 0.6)
    this.windG.gain.setTargetAtTime(rainOn ? 0.05 : cloudy ? 0.03 : 0.012, t, 0.8)
  }

  #env(node, t0, peak, attack, decay) {
    const g = node.gain
    g.cancelScheduledValues(t0)
    g.setValueAtTime(0.0001, t0)
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack)
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay)
  }

  /** Mechanical wall-switch snap: transient click + body thunk. */
  switchClick(up = true) {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime

    // sharp plastic snap
    const n = ctx.createBufferSource()
    n.buffer = this.noiseBuf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = up ? 3400 : 2900
    bp.Q.value = 1.4
    const ng = ctx.createGain()
    this.#env(ng, t, 0.5, 0.001, 0.035)
    n.connect(bp).connect(ng).connect(this.sfx)
    n.start(t, Math.random() * 1.5)
    n.stop(t + 0.09)

    // mechanical body
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(up ? 240 : 200, t)
    o.frequency.exponentialRampToValueAtTime(90, t + 0.05)
    const og = ctx.createGain()
    this.#env(og, t, 0.22, 0.002, 0.06)
    o.connect(og).connect(this.sfx)
    o.start(t)
    o.stop(t + 0.12)
  }

  /** Heavier internal relay clunk — played on *confirmed* / remote state change. */
  relayClunk() {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.setValueAtTime(120, t)
    o.frequency.exponentialRampToValueAtTime(55, t + 0.045)
    const g = ctx.createGain()
    this.#env(g, t, 0.16, 0.001, 0.07)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    o.connect(lp).connect(g).connect(this.sfx)
    o.start(t)
    o.stop(t + 0.14)
  }

  /** Soft confirmation tone for hardware-confirmed commands. */
  confirm() {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    ;[880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      const g = ctx.createGain()
      this.#env(g, t + i * 0.05, 0.06, 0.005, 0.12)
      o.connect(g).connect(this.sfx)
      o.start(t + i * 0.05)
      o.stop(t + 0.4)
    })
  }

  /** Error buzz — command failed, animation is being reverted. */
  error() {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(160, t)
    o.frequency.setValueAtTime(110, t + 0.11)
    const g = ctx.createGain()
    this.#env(g, t, 0.1, 0.005, 0.26)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700
    o.connect(lp).connect(g).connect(this.sfx)
    o.start(t)
    o.stop(t + 0.4)
  }

  footstep(sprint = false) {
    if (!this.ctx || !this.enabled) return
    const now = this.ctx.currentTime
    if (now - this.lastStep < 0.24) return
    this.lastStep = now
    const ctx = this.ctx
    this.footSide ^= 1
    const n = ctx.createBufferSource()
    n.buffer = this.noiseBuf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = (this.footSide ? 620 : 720) * (sprint ? 1.15 : 1)
    bp.Q.value = 0.9
    const g = ctx.createGain()
    this.#env(g, now, sprint ? 0.09 : 0.055, 0.004, 0.075)
    n.connect(bp).connect(g).connect(this.sfx)
    n.start(now, Math.random())
    n.stop(now + 0.14)
  }

  uiTick() {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.value = 2100
    const g = ctx.createGain()
    this.#env(g, t, 0.025, 0.002, 0.03)
    o.connect(g).connect(this.sfx)
    o.start(t)
    o.stop(t + 0.06)
  }

  doorSlide(closing = false) {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = ctx.createBufferSource()
    n.buffer = this.noiseBuf
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(closing ? 500 : 380, t)
    bp.frequency.linearRampToValueAtTime(closing ? 300 : 620, t + 0.35)
    bp.Q.value = 2.2
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.05, t + 0.05)
    g.gain.linearRampToValueAtTime(0.0001, t + 0.4)
    n.connect(bp).connect(g).connect(this.sfx)
    n.start(t, Math.random())
    n.stop(t + 0.5)
  }
}

export const audio = new AudioEngine()
