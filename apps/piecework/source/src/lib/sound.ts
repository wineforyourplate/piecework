import type { TickStyle } from './types'

// Ticks are synthesised with the Web Audio API: no sound files, any volume,
// any speed, and a "tock" that alternates with the "tick" like a real clock.

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null

export function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

interface Voice {
  label: string
  blurb: string
  /** band-passed noise click */
  noiseHz: number
  q: number
  noiseMs: number
  /** pitched body under the click */
  toneHz: number
  toneType: OscillatorType
  toneMs: number
  toneGain: number
  /** tock pitch relative to tick */
  tock: number
}

export const VOICES: Record<TickStyle, Voice> = {
  wall: { label: 'Wall clock', blurb: 'Kitchen-wall tick-tock', noiseHz: 3200, q: 6, noiseMs: 14, toneHz: 1900, toneType: 'sine', toneMs: 10, toneGain: 0.35, tock: 0.8 },
  pocket: { label: 'Pocket watch', blurb: 'Tiny, bright, quick', noiseHz: 6200, q: 9, noiseMs: 6, toneHz: 4200, toneType: 'sine', toneMs: 5, toneGain: 0.25, tock: 0.88 },
  metronome: { label: 'Metronome', blurb: 'Clean wooden beat', noiseHz: 2400, q: 3, noiseMs: 8, toneHz: 1050, toneType: 'triangle', toneMs: 35, toneGain: 0.7, tock: 0.75 },
  wood: { label: 'Wood block', blurb: 'Soft hollow knock', noiseHz: 1400, q: 4, noiseMs: 10, toneHz: 760, toneType: 'sine', toneMs: 70, toneGain: 0.9, tock: 0.82 },
  grandfather: { label: 'Grandfather', blurb: 'Deep, slow, roomy', noiseHz: 1100, q: 5, noiseMs: 30, toneHz: 420, toneType: 'sine', toneMs: 90, toneGain: 0.8, tock: 0.84 },
  soft: { label: 'Soft tap', blurb: 'Barely there', noiseHz: 900, q: 1.2, noiseMs: 20, toneHz: 300, toneType: 'sine', toneMs: 40, toneGain: 0.4, tock: 0.9 },
}

export function tick(style: TickStyle, volume: number, isTock: boolean, when?: number) {
  const ac = audio()
  const v = VOICES[style]
  const t = when ?? ac.currentTime + 0.01
  const out = ac.createGain()
  out.gain.value = Math.max(0, Math.min(1, volume)) * 0.9
  out.connect(master!)
  const pitch = isTock ? v.tock : 1

  const src = ac.createBufferSource()
  src.buffer = noise
  const bp = ac.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = v.noiseHz * pitch
  bp.Q.value = v.q
  const ng = ac.createGain()
  ng.gain.setValueAtTime(1, t)
  ng.gain.exponentialRampToValueAtTime(0.001, t + v.noiseMs / 1000)
  src.connect(bp).connect(ng).connect(out)
  src.start(t, Math.random() * 0.2, v.noiseMs / 1000 + 0.02)

  const osc = ac.createOscillator()
  osc.type = v.toneType
  osc.frequency.value = v.toneHz * pitch
  const og = ac.createGain()
  og.gain.setValueAtTime(v.toneGain, t)
  og.gain.exponentialRampToValueAtTime(0.001, t + v.toneMs / 1000)
  osc.connect(og).connect(out)
  osc.start(t)
  osc.stop(t + v.toneMs / 1000 + 0.02)
}

/** Three soft bell notes when a round ends */
export function chime(volume = 0.5) {
  const ac = audio()
  const notes = [659.25, 830.61, 987.77]
  notes.forEach((hz, k) => {
    const t = ac.currentTime + 0.05 + k * 0.22
    const g = ac.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.3 * volume + 0.05, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
    g.connect(master!)
    for (const [mult, amp] of [[1, 1], [2.01, 0.25], [3.02, 0.08]] as const) {
      const o = ac.createOscillator()
      o.frequency.value = hz * mult
      const og = ac.createGain()
      og.gain.value = amp
      o.connect(og).connect(g)
      o.start(t)
      o.stop(t + 1.7)
    }
  })
}

/**
 * Look-ahead tick scheduler. Ticks are queued on the audio clock a little ahead
 * of time, so they stay steady even when the tab is in the background and timers
 * get throttled.
 */
export class Ticker {
  private next = 0
  private n = 0
  private iv: number | undefined
  constructor(private opts: () => { on: boolean; style: TickStyle; volume: number; rate: number; alternate: boolean }) {}

  start() {
    if (this.iv) return
    const ac = audio()
    this.next = ac.currentTime + 0.05
    this.iv = window.setInterval(() => this.pump(), 50)
    this.pump()
  }

  private pump() {
    const ac = audio()
    const o = this.opts()
    const ahead = document.hidden ? 1.6 : 0.2
    const step = 1 / o.rate
    if (this.next < ac.currentTime - 0.5) this.next = ac.currentTime + 0.02 // after a stall
    while (this.next < ac.currentTime + ahead) {
      if (o.on && o.volume > 0) tick(o.style, o.volume, o.alternate && this.n % 2 === 1, this.next)
      this.next += step
      this.n++
    }
  }

  stop() {
    clearInterval(this.iv)
    this.iv = undefined
  }
}
