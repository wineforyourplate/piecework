import { useRef, useSyncExternalStore } from 'react'
import type { Canvas, FocusLog, Note, Piece, Settings, Status, Subtask, Task, TimerState } from './types'
import { PAINTINGS, mysteryGrid, paintingById, revealOrder } from './paintings'
import { rng } from './jigsaw'

// Local-first store for the prototype. Every write goes through `act`, which is the
// seam where LemmaClient record calls will go when this moves onto the pod.

export interface State {
  tasks: Task[]
  canvases: Canvas[]
  activeCanvasId: string | null
  settings: Settings
  timer: TimerState
  examples: boolean
  logs: FocusLog[]
}

/** Ids are made in the browser and used as the row id in the pod, so they never change */
export const uid = () => crypto.randomUUID()
export const isoDay = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
export const addDays = (day: string, n: number) => {
  const d = new Date(day + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return isoDay(d)
}

export const DEFAULT_SETTINGS: Settings = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoBreak: false,
  tick: true,
  tickStyle: 'wall',
  tickVolume: 0.35,
  tickRate: 1,
  tickTockAlternate: true,
  tickLastMinutes: 0,
  chime: true,
  typeface: 'calm',
  demoMinuteSec: 60,
  agentOff: [],
  surface: 'glass',
  satire: true,
}

/** Three weeks of example focus history so the log has something to show */
function seedLogs(tasks: Task[]): FocusLog[] {
  const r = rng(7)
  const today = isoDay()
  const out: FocusLog[] = []
  const pool = tasks.filter((t) => t.title !== 'Lunch walk' && t.title !== 'Gym')
  for (let k = 27; k >= 1; k--) {
    const day = addDays(today, -k)
    const dow = new Date(day + 'T12:00:00').getDay()
    const n = dow === 0 || dow === 6 ? (r() < 0.5 ? 0 : 1) : Math.floor(r() * 5)
    let min = 9 * 60 + Math.floor(r() * 4) * 15
    for (let i = 0; i < n; i++) {
      const minutes = r() < 0.2 ? 50 : r() < 0.25 ? 15 : 25
      const t = r() < 0.7 ? pool[Math.floor(r() * pool.length)] : null
      const at = new Date(day + 'T00:00:00')
      at.setMinutes(min)
      out.push({ id: uid(), day, at: at.toISOString(), minutes, taskId: t?.id || null, taskTitle: t?.title || null, source: r() < 0.1 ? 'manual' : 'timer' })
      min += minutes + 5 + Math.floor(r() * 4) * 30
    }
  }
  // this morning's two rounds on the pitch deck
  const pitch = tasks.find((t) => t.title.startsWith('Pitch deck'))
  for (const [h, m] of [[9, 35], [10, 5]]) {
    const at = new Date(today + 'T00:00:00')
    at.setHours(h, m)
    out.push({ id: uid(), day: today, at: at.toISOString(), minutes: 25, taskId: pitch?.id || null, taskTitle: pitch?.title || null, source: 'timer' })
  }
  return out
}

const IDLE: TimerState = { mode: 'focus', status: 'idle', taskId: null, planned: 25 * 60000, banked: 0, since: null, rounds: 0, paid: 0 }

function seed(): State {
  const today = isoDay()
  const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString()
  const st = (t: string, done = false): Subtask => ({ id: uid(), title: t, done })
  const note = (text: string, minAgo: number, next = false): Note => ({ id: uid(), text, at: ago(minAgo), next })
  const task = (p: Partial<Task> & Pick<Task, 'title' | 'emoji' | 'hue'>): Task => ({
    id: uid(), day: today, start: null, minutes: 25, subtasks: [], notes: [], done: false, doing: false, focused: 0, createdAt: ago(3000), ...p,
  })
  const tasks: Task[] = [
    task({ title: 'Morning pages', emoji: '☕️', hue: 'butter', start: 8 * 60, minutes: 20, done: true, doneAt: ago(300), focused: 20 }),
    task({
      title: 'Pitch deck: story slides', emoji: '🎯', hue: 'lav', start: 9 * 60 + 30, minutes: 90, focused: 50,
      subtasks: [st('Problem slide in one sentence', true), st('Why now: 3 proof points', true), st('Demo screenshot', false), st('Ask + use of funds', false)],
      notes: [note('Stopped at the demo slide. Use the Reddit teammate run as the screenshot, not the LinkedIn one.', 900, true), note('Problem slide reads better with the founder quote first.', 2900)],
    }),
    task({ title: 'Lunch walk', emoji: '🚶', hue: 'mint', start: 13 * 60, minutes: 30 }),
    task({
      title: 'Reply to CRM drafts', emoji: '✉️', hue: 'sky', start: 14 * 60 + 30, minutes: 45,
      subtasks: [st('Warm leads first'), st('Hackathon follow-ups'), st('Archive the rest')],
    }),
    task({ title: 'Review Reddit teammate fixes', emoji: '🧩', hue: 'peach', start: 16 * 60, minutes: 60, subtasks: [st('Screen 3 payoff'), st('Posted-comment detection')] }),
    task({ title: 'Gym', emoji: '🏋️', hue: 'rose', start: 18 * 60 + 30, minutes: 60 }),
    task({ title: 'Plan tomorrow', emoji: '🗓️', hue: 'sage', start: 21 * 60 + 30, minutes: 15 }),
    task({ title: 'Book flights for Bangalore', emoji: '✈️', hue: 'sky', start: null, minutes: 15 }),
    task({ title: 'Read the design notes', emoji: '📚', hue: 'lav', start: null, minutes: 25, subtasks: [st('Puzzle rules'), st('Timer and sounds')] }),
    task({ title: 'Send the invoice', emoji: '🧾', hue: 'peach', day: addDays(today, -1), minutes: 10 }),
    task({ title: 'Call the bank', emoji: '📞', hue: 'sky', day: addDays(today, -3), minutes: 15 }),
    task({ title: 'Renew domain', emoji: '🌐', hue: 'sage', day: addDays(today, 1), minutes: 10 }),
    task({ title: 'Try a 100-piece painting', emoji: '🖼️', hue: 'butter', day: null, minutes: 25 }),
  ]
  // A finished painting on the wall and one on the easel, so the prototype shows both.
  const pitch = tasks[1]
  const wave = PAINTINGS.find((p) => p.id === 'great-wave')!
  const done: Canvas = {
    id: uid(), paintingId: wave.id, startedAt: ago(60 * 30), doneAt: ago(60 * 20),
    pieces: revealOrder(wave).map((i, k): Piece => ({ i, at: ago(60 * 30 - k * 20), taskId: null, taskTitle: k < 12 ? 'Pitch deck: outline' : 'Investor update' })),
  }
  // the easel holds a mystery painting: 108 tiles in a pile, 31 already placed
  const night = PAINTINGS.find((p) => p.id === 'starry-night')!
  const easel: Canvas = { id: uid(), paintingId: night.id, startedAt: ago(60 * 6), pieces: [], grid: mysteryGrid(night) }
  easel.pieces = revealOrder(night, easel).slice(0, 31).map((i, k): Piece => ({ i, at: ago(60 * 6 - k * 3), taskId: pitch.id, taskTitle: k < 6 ? 'Morning pages' : pitch.title }))
  // a few solved mysteries so the museum tour has a hall to walk, satire wing included
  const solved = (id: string, daysAgo: number): Canvas => {
    const p = paintingById(id)
    const c: Canvas = { id: uid(), paintingId: id, startedAt: ago(60 * 24 * (daysAgo + 1)), doneAt: ago(60 * 24 * daysAgo), pieces: [], grid: mysteryGrid(p) }
    c.pieces = revealOrder(p, c).map((i, k): Piece => ({ i, at: ago(60 * 24 * (daysAgo + 1) - k), taskId: null, taskTitle: k % 3 ? 'Investor update' : 'Free focus' }))
    return c
  }
  const shelf = [solved('sunflowers', 9), solved('pearl', 6), solved('plumb-pudding', 4), solved('gargantua', 2)]
  return { tasks, canvases: [...shelf, done, easel], activeCanvasId: easel.id, settings: DEFAULT_SETTINGS, timer: IDLE, examples: true, logs: seedLogs(tasks) }
}

/** A real person's first day: nothing planned, the Great Wave waiting on the easel. */
export function fresh(): State {
  const easel: Canvas = { id: uid(), paintingId: 'great-wave', startedAt: new Date().toISOString(), pieces: [] }
  return { tasks: [], canvases: [easel], activeCanvasId: easel.id, settings: DEFAULT_SETTINGS, timer: IDLE, examples: false, logs: [] }
}

/** The example day (tasks, history, a finished painting) for demos: open the app with ?demo */
export const exampleState = () => seed()

// Data lives in the pod (see sync.ts). Until it loads, the app shows a loader.
let state: State = fresh()
const subs = new Set<() => void>()
const commits = new Set<(prev: State, next: State) => void>()

function emit() {
  subs.forEach((f) => f())
}

export function get() { return state }
export function act(fn: (s: State) => State) {
  const prev = state
  state = fn(state)
  commits.forEach((f) => f(prev, state))
  emit()
}
/** Replace everything without writing back (used when loading from the pod) */
export function hydrate(next: State) {
  state = next
  emit()
}
/** Called after every change with the before and after state */
export const onCommit = (f: (prev: State, next: State) => void) => (commits.add(f), () => void commits.delete(f))
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
/** Read from the store. The result is cached until the state (or the selector) changes,
 *  so a selector that builds a new array, like `s.tasks.filter(...)`, can't send React
 *  into an endless re-render (which used to blank the screen). */
export function useStore<T>(sel: (s: State) => T): T {
  const memo = useRef<{ s: State; f: (s: State) => T; v: T } | null>(null)
  return useSyncExternalStore(subscribe, () => {
    const m = memo.current
    if (m && m.s === state && m.f === sel) return m.v
    const v = sel(state)
    memo.current = { s: state, f: sel, v }
    return v
  })
}

// ---------- task actions ----------
export const patchTask = (id: string, p: Partial<Task>) =>
  act((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) }))

export const addTask = (p: Partial<Task> & { title: string }) => {
  const t: Task = {
    id: uid(), emoji: '✨', hue: 'lav', day: isoDay(), start: null, minutes: 25, subtasks: [], notes: [], done: false, doing: false, focused: 0,
    createdAt: new Date().toISOString(), ...p,
  }
  act((s) => ({ ...s, tasks: [...s.tasks, t] }))
  return t
}

export const removeTask = (id: string) => act((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }))

export const toggleTask = (id: string) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done, doing: false, doneAt: !t.done ? new Date().toISOString() : undefined } : t)),
  }))

export const statusOf = (t: Task): Status => (t.done ? 'done' : t.doing ? 'doing' : 'todo')

export const setStatus = (id: string, status: Status) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) =>
      t.id !== id || statusOf(t) === status
        ? t
        : { ...t, done: status === 'done', doing: status === 'doing', doneAt: status === 'done' ? new Date().toISOString() : undefined },
    ),
  }))

export const toggleSubtask = (taskId: string, subId: string) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) =>
      t.id === taskId ? { ...t, subtasks: t.subtasks.map((x) => (x.id === subId ? { ...x, done: !x.done } : x)) } : t,
    ),
  }))

export const addSubtask = (taskId: string, title: string) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: [...t.subtasks, { id: uid(), title, done: false }] } : t)),
  }))

export const removeSubtask = (taskId: string, subId: string) =>
  act((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((x) => x.id !== subId) } : t)) }))

// ---------- doc view: editing tasks like a document ----------
/** A task's place in the Doc view */
export const rankOf = (t: Task) => t.rank ?? Date.parse(t.createdAt)

/** The first time the Doc view opens, give every task a place: by day, then time, then age.
 *  Tasks made later without one (the assistant, the Cards view) land at the end. */
export function rankAll() {
  const s = state
  if (!s.tasks.length || s.tasks.some((t) => t.rank !== undefined)) return
  const key = (t: Task) => `${t.day ?? '9999'}|${String(t.start ?? 9999).padStart(4, '0')}|${t.createdAt}`
  const order = [...s.tasks].sort((a, b) => key(a).localeCompare(key(b)))
  const base = Math.min(...s.tasks.map((t) => Date.parse(t.createdAt))) - order.length * 1000
  const rank = new Map(order.map((t, i) => [t.id, base + i * 1000]))
  act((st) => ({ ...st, tasks: st.tasks.map((t) => ({ ...t, rank: rank.get(t.id) ?? t.rank })) }))
}

const mapTask = (id: string, f: (t: Task) => Task) => act((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? f(t) : t)) }))

export const patchSubtask = (taskId: string, subId: string, p: Partial<Subtask>) =>
  mapTask(taskId, (t) => ({ ...t, subtasks: t.subtasks.map((x) => (x.id === subId ? { ...x, ...p } : x)) }))

/** Put a new subtask at `index` and return its id */
export function insertSubtask(taskId: string, index: number, title: string) {
  const sub: Subtask = { id: uid(), title, done: false }
  mapTask(taskId, (t) => {
    const subtasks = [...t.subtasks]
    subtasks.splice(Math.max(0, Math.min(index, subtasks.length)), 0, sub)
    return { ...t, subtasks }
  })
  return sub.id
}

/** Several subtasks at once, from `index` on (a pasted list) */
export function insertSubtasks(taskId: string, index: number, titles: string[]) {
  const subs: Subtask[] = titles.map((title) => ({ id: uid(), title, done: false }))
  mapTask(taskId, (t) => {
    const subtasks = [...t.subtasks]
    subtasks.splice(Math.max(0, Math.min(index, subtasks.length)), 0, ...subs)
    return { ...t, subtasks }
  })
  return subs.map((x) => x.id)
}

/** Out-dent a subtask into a task of its own, placed at `rank`. The subtasks below it
 *  come along as its subtasks, the way an out-dented bullet keeps the ones under it. */
export function promoteSubtask(taskId: string, subId: string, rank: number) {
  const parent = state.tasks.find((t) => t.id === taskId)
  const i = parent?.subtasks.findIndex((x) => x.id === subId) ?? -1
  if (!parent || i < 0) return null
  const sub = parent.subtasks[i]
  const t: Task = {
    id: uid(), title: sub.title, emoji: '✨', hue: parent.hue, day: parent.day, start: null, minutes: 25,
    subtasks: parent.subtasks.slice(i + 1), notes: [], done: sub.done, doneAt: sub.done ? new Date().toISOString() : undefined,
    doing: false, focused: 0, createdAt: new Date().toISOString(), rank,
  }
  act((s) => ({
    ...s,
    tasks: s.tasks.flatMap((x) => (x.id === taskId ? [{ ...x, subtasks: x.subtasks.slice(0, i) }, t] : [x])),
  }))
  return t.id
}

/** In-dent a task into the task above it: it and its subtasks become that task's last subtasks.
 *  Only for plain tasks: one with notes, focus time or an owner keeps its own row. */
export const canDemote = (t: Task) => t.notes.length === 0 && t.focused === 0 && !t.assignee && t.start === null
export function demoteTask(taskId: string, intoId: string) {
  const t = state.tasks.find((x) => x.id === taskId)
  if (!t || !canDemote(t)) return null
  const sub: Subtask = { id: uid(), title: t.title, done: t.done }
  act((s) => ({
    ...s,
    tasks: s.tasks
      .filter((x) => x.id !== taskId)
      .map((x) => (x.id === intoId ? { ...x, subtasks: [...x.subtasks, sub, ...t.subtasks] } : x)),
  }))
  return sub.id
}

/** `next: true` makes it the note that greets the next session; it replaces any unread one */
export const addNote = (taskId: string, text: string, next: boolean) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            notes: [
              { id: uid(), text, at: new Date().toISOString(), next },
              ...t.notes.map((n) => (next && n.next && !n.seenAt ? { ...n, seenAt: new Date().toISOString() } : n)),
            ],
          }
        : t,
    ),
  }))

export const markNoteSeen = (taskId: string, noteId: string) =>
  act((s) => ({
    ...s,
    tasks: s.tasks.map((t) =>
      t.id === taskId ? { ...t, notes: t.notes.map((n) => (n.id === noteId ? { ...n, seenAt: new Date().toISOString() } : n)) } : t,
    ),
  }))

export const waitingNote = (t: Task) => t.notes.find((n) => n.next && !n.seenAt)

export const clearExamples = () =>
  act((s) => ({ ...s, tasks: [], canvases: [], activeCanvasId: null, examples: false, timer: IDLE, logs: [] }))

// ---------- canvas actions ----------
export const activeCanvas = (s: State) => s.canvases.find((c) => c.id === s.activeCanvasId) || null

/** Every new canvas is a mystery: at least 100 tiles, dealt at random. */
export const startCanvas = (paintingId: string) =>
  act((s) => {
    const c: Canvas = { id: uid(), paintingId, startedAt: new Date().toISOString(), pieces: [], grid: mysteryGrid(paintingById(paintingId)) }
    return { ...s, canvases: [...s.canvases, c], activeCanvasId: c.id }
  })

export const resumeCanvas = (id: string) => act((s) => ({ ...s, activeCanvasId: id }))

/** The next mystery: a random one you haven't finished (satire too, unless that wing
 *  is off). Once you've done them all, a random one from those finished least. */
export function nextPaintingId(s: State): string {
  const pool = PAINTINGS.filter((p) => s.settings.satire !== false || p.wing !== 'satire')
  const done = (id: string) => s.canvases.filter((c) => c.paintingId === id && c.doneAt).length
  const busy = new Set(s.canvases.filter((c) => !c.doneAt).map((c) => c.paintingId))
  const least = Math.min(...pool.map((p) => done(p.id)))
  const fresh = pool.filter((p) => done(p.id) === least && !busy.has(p.id))
  const pick = fresh.length ? fresh : pool
  return pick[Math.floor(Math.random() * pick.length)].id
}

/** Make sure there's an unfinished painting on the easel. Called before paying out a piece,
 *  so a finished painting never soaks up minutes: the next one just appears. */
export function ensureEasel() {
  const c = activeCanvas(state)
  if (c && !c.doneAt) return
  // resume an unfinished canvas if there is one, else start the next painting
  const open = state.canvases.find((x) => !x.doneAt)
  if (open) resumeCanvas(open.id)
  else startCanvas(nextPaintingId(state))
}

/** Pay out one piece on the easel. Returns 'done' when that piece finished the painting. */
export function earnPiece(taskId: string | null): 'none' | 'piece' | 'done' {
  ensureEasel()
  const s = state
  const c = activeCanvas(s)
  if (!c || c.doneAt) return 'none'
  const p = paintingById(c.paintingId)
  const order = revealOrder(p, c)
  const next = order[c.pieces.length]
  if (next === undefined) return 'none'
  const task = s.tasks.find((t) => t.id === taskId)
  const piece: Piece = { i: next, at: new Date().toISOString(), taskId, taskTitle: task?.title || 'Free focus' }
  const finished = c.pieces.length + 1 >= order.length
  act((st) => ({
    ...st,
    canvases: st.canvases.map((x) => (x.id === c.id ? { ...x, pieces: [...x.pieces, piece], doneAt: finished ? piece.at : undefined } : x)),
    tasks: st.tasks.map((t) => (t.id === taskId ? { ...t, focused: t.focused + 1 } : t)),
  }))
  return finished ? 'done' : 'piece'
}

// ---------- focus log ----------
export function addLog(p: { minutes: number; taskId: string | null; at?: string; source?: FocusLog['source'] }) {
  if (p.minutes <= 0) return null
  const at = p.at || new Date(Date.now() - p.minutes * 60000).toISOString()
  const t = state.tasks.find((x) => x.id === p.taskId)
  const log: FocusLog = { id: uid(), day: isoDay(new Date(at)), at, minutes: p.minutes, taskId: t?.id || null, taskTitle: t?.title || null, source: p.source || 'timer' }
  act((s) => ({ ...s, logs: [...s.logs, log] }))
  return log
}

/** link (or unlink) a task after the fact */
export const linkLog = (id: string, taskId: string | null) =>
  act((s) => {
    const t = s.tasks.find((x) => x.id === taskId)
    return { ...s, logs: s.logs.map((l) => (l.id === id ? { ...l, taskId: t?.id || null, taskTitle: t?.title || null } : l)) }
  })

export const removeLog = (id: string) => act((s) => ({ ...s, logs: s.logs.filter((l) => l.id !== id) }))

export const minutesOn = (logs: FocusLog[], day: string) => logs.reduce((a, l) => (l.day === day ? a + l.minutes : a), 0)

export const patchSettings = (p: Partial<Settings>) => act((s) => ({ ...s, settings: { ...s.settings, ...p } }))
export const setTimer = (p: Partial<TimerState>) => act((s) => ({ ...s, timer: { ...s.timer, ...p } }))
export const IDLE_TIMER = IDLE
