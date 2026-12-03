import { useEffect, useState } from 'react'
import { act, addLog, earnPiece, ensureEasel, get, IDLE_TIMER, setStatus, setTimer } from './store'
import { chime, Ticker, audio } from './sound'
import type { Mode, TimerState } from './types'

// Pomodoro engine. Time is measured from timestamps (never by counting
// intervals), so it stays right after sleep, reloads and background tabs.

export type TimerEvent =
  | { type: 'piece'; taskId: string | null }
  | { type: 'painting-done' }
  | { type: 'round-end'; mode: Mode; taskId: string | null; minutes: number; pieces: number; logId: string | null; endedAt: number }

export type RoundEnd = Extract<TimerEvent, { type: 'round-end' }>

/** A round that ended this long ago still counts as "just now": the break can still be taken. */
export const RECENT_MS = 3 * 60 * 1000

/** every finished or stopped focus round lands in the daily log, on the day it started */
function logRound(t: TimerState, el: number, minutes: number) {
  const at = t.startedAt ?? Date.now() - el
  return addLog({ minutes, taskId: t.taskId, at: new Date(at).toISOString() })?.id ?? null
}

const listeners = new Set<(e: TimerEvent) => void>()
export const onTimer = (fn: (e: TimerEvent) => void) => (listeners.add(fn), () => void listeners.delete(fn))
// A focus round can end while the Focus page isn't open (you're on Today, or the page was
// closed). Keep the last one so Focus can offer the wrap-up when it next opens.
let pending: RoundEnd | null = null
export const takePendingRound = () => {
  const p = pending
  pending = null
  return p
}
const emit = (e: TimerEvent) => {
  if (e.type === 'round-end' && e.mode === 'focus' && e.minutes > 0 && listeners.size === 0) pending = e
  listeners.forEach((f) => f(e))
}

export const minuteMs = () => get().settings.demoMinuteSec * 1000
export const elapsed = (t: TimerState, now = Date.now()) => t.banked + (t.since ? now - t.since : 0)
export const remaining = (t: TimerState, now = Date.now()) => Math.max(0, t.planned - elapsed(t, now))

const lengthFor = (mode: Mode) => {
  const s = get().settings
  return (mode === 'focus' ? s.focusMin : mode === 'short' ? s.shortMin : s.longMin) * minuteMs()
}

export function startFocus(taskId: string | null) {
  audio() // unlock audio on the user's tap
  const task = get().tasks.find((x) => x.id === taskId)
  if (task && !task.done && !task.doing) setStatus(task.id, 'doing')
  ensureEasel()
  setTimer({ mode: 'focus', status: 'running', taskId, planned: lengthFor('focus'), banked: 0, since: Date.now(), paid: 0, startedAt: Date.now() })
}

export function startBreak(mode: 'short' | 'long') {
  audio()
  setTimer({ mode, status: 'running', planned: lengthFor(mode), banked: 0, since: Date.now(), paid: 0, startedAt: Date.now() })
}

export function pause() {
  const t = get().timer
  if (t.status !== 'running') return
  setTimer({ status: 'paused', banked: elapsed(t), since: null })
}

export function resume() {
  audio()
  if (get().timer.status !== 'paused') return
  setTimer({ status: 'running', since: Date.now() })
}

/** Stop early. Pieces already earned stay earned; nothing is taken back. */
export function stop() {
  const t = get().timer
  const el = elapsed(t)
  const mins = Math.floor(el / minuteMs())
  const wasFocus = t.mode === 'focus' && t.status !== 'idle'
  act((s) => ({ ...s, timer: { ...IDLE_TIMER, rounds: s.timer.rounds, taskId: t.taskId, planned: lengthFor('focus') } }))
  if (wasFocus) emit({ type: 'round-end', mode: 'focus', taskId: t.taskId, minutes: mins, pieces: t.paid, logId: logRound(t, el, mins), endedAt: Date.now() })
}

/** Add or remove time on the running round */
export function nudge(min: number) {
  const t = get().timer
  const next = Math.max(minuteMs(), t.planned + min * minuteMs())
  setTimer({ planned: Math.max(next, elapsed(t) + 1000) })
}

export const nextBreak = (): 'short' | 'long' => {
  const s = get()
  return s.timer.rounds > 0 && s.timer.rounds % s.settings.longEvery === 0 ? 'long' : 'short'
}

function loop() {
  const s = get()
  const t = s.timer
  if (t.status !== 'running') return
  const el = elapsed(t)
  let paid = t.paid
  if (t.mode === 'focus') {
    const earned = Math.min(Math.floor(el / minuteMs()), Math.round(t.planned / minuteMs()))
    while (paid < earned) {
      const r = earnPiece(t.taskId)
      // no painting on the easel: keep the minute owed, it pays out once one is picked
      if (r === 'none') break
      paid++
      emit({ type: 'piece', taskId: t.taskId })
      if (r === 'done') emit({ type: 'painting-done' })
    }
    if (paid !== t.paid) setTimer({ paid })
  }
  if (el >= t.planned) {
    if (s.settings.chime) chime(s.settings.tickVolume + 0.3)
    const mins = Math.round(t.planned / minuteMs())
    if (t.mode === 'focus') {
      const rounds = t.rounds + 1
      const brk: Mode = rounds % s.settings.longEvery === 0 ? 'long' : 'short'
      act((st) => ({
        ...st,
        timer: s.settings.autoBreak
          ? { ...st.timer, mode: brk, status: 'running', rounds, planned: lengthFor(brk), banked: 0, since: Date.now(), paid: 0, startedAt: Date.now() }
          : { ...st.timer, mode: brk, status: 'idle', rounds, planned: lengthFor(brk), banked: 0, since: null, paid: 0, startedAt: undefined },
      }))
      // when the clock actually hit zero, which is long ago if the page was closed meanwhile
      const endedAt = (t.since ?? Date.now()) + Math.max(0, t.planned - t.banked)
      emit({ type: 'round-end', mode: 'focus', taskId: t.taskId, minutes: mins, pieces: paid, logId: logRound(t, el, mins), endedAt })
    } else {
      setTimer({ mode: 'focus', status: 'idle', planned: lengthFor('focus'), banked: 0, since: null, paid: 0 })
      emit({ type: 'round-end', mode: t.mode, taskId: t.taskId, minutes: mins, pieces: 0, logId: null, endedAt: Date.now() })
    }
  }
}

// ---- tick sound follows the timer ----
const ticker = new Ticker(() => {
  const { settings: st, timer: t } = get()
  const rem = remaining(t)
  const inWindow = st.tickLastMinutes === 0 || rem <= st.tickLastMinutes * minuteMs()
  return { on: st.tick && inWindow, style: st.tickStyle, volume: st.tickVolume, rate: st.tickRate, alternate: st.tickTockAlternate }
})

export function bootTimer() {
  // one loop only, even after a hot reload re-runs this module in dev
  const w = window as unknown as { __pwLoop?: number }
  if (w.__pwLoop) clearInterval(w.__pwLoop)
  w.__pwLoop = window.setInterval(() => {
    loop()
    const t = get().timer
    if (t.status === 'running' && t.mode === 'focus') ticker.start()
    else ticker.stop()
  }, 200)
}

/** Re-render a component a few times a second while the timer runs */
export function useNow(active: boolean, every = 250) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const iv = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(iv)
  }, [active, every])
  return active ? now : Date.now()
}

export const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}
