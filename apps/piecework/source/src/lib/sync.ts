import { lemma } from '@/lemma-client'
import { DEFAULT_SETTINGS, fresh, get, hydrate, onCommit, type State } from './store'
import { toast } from '@/components/Toasts'
import type { FocusLog, Task } from './types'

// Write-through sync between the in-memory store and the pod's tables.
// Each task and each focus-log entry is its own row (ids are made in the browser,
// so they never change). Paintings, settings and the running timer live in one
// `profile` row per person. Every table is RLS: you only ever see your own rows.

const T = 'tasks'
const L = 'focus_logs'
const P = 'profile'

type Row = Record<string, any>

const taskRow = (t: Task) => ({
  title: t.title.slice(0, 300),
  emoji: t.emoji,
  hue: t.hue,
  day: t.day,
  start_min: t.start,
  minutes: t.minutes,
  subtasks: t.subtasks,
  notes: t.notes,
  done: t.done,
  status: t.done ? 'done' : t.doing ? 'doing' : 'todo',
  done_at: t.doneAt ?? null,
  focused: t.focused,
  assignee: t.assignee || null,
  brief: t.brief || null,
  rank: t.rank ?? null,
})

const fromTask = (r: Row): Task => ({
  id: r.id,
  title: r.title ?? '',
  emoji: r.emoji || '✨',
  hue: r.hue || 'lav',
  day: r.day ? String(r.day).slice(0, 10) : null,
  start: r.start_min ?? null,
  minutes: r.minutes ?? 25,
  subtasks: Array.isArray(r.subtasks) ? r.subtasks : [],
  notes: Array.isArray(r.notes) ? r.notes : [],
  done: !!r.done || r.status === 'done',
  doing: r.status === 'doing' && !r.done,
  doneAt: r.done_at || undefined,
  focused: r.focused ?? 0,
  createdAt: r.created_at || new Date().toISOString(),
  assignee: r.assignee || null,
  brief: r.brief || '',
  rank: typeof r.rank === 'number' ? r.rank : undefined,
})

const logRow = (l: FocusLog) => ({ day: l.day, at: l.at, minutes: l.minutes, task_id: l.taskId, task_title: l.taskTitle, source: l.source })

const fromLog = (r: Row): FocusLog => ({
  id: r.id,
  day: String(r.day).slice(0, 10),
  at: r.at,
  minutes: r.minutes ?? 0,
  taskId: r.task_id ?? null,
  taskTitle: r.task_title ?? null,
  source: r.source === 'manual' ? 'manual' : 'timer',
})

const snapshot = (s: State) => ({ canvases: s.canvases, activeCanvasId: s.activeCanvasId, settings: s.settings, timer: s.timer })

// ---- write queue: one chain per row so writes to the same row never overlap ----
const known = { [T]: new Set<string>(), [L]: new Set<string>() } as Record<string, Set<string>>
const timers = new Map<string, number>()
const chains = new Map<string, Promise<unknown>>()
let profileId: string | null = null
let warned = false

function fail(e: unknown) {
  console.error('[piecework sync]', e)
  if (!warned) {
    warned = true
    toast("Couldn't save to Lemma. Your changes are kept here.", { emoji: '⚠️', ms: 5000 })
    setTimeout(() => (warned = false), 30000)
  }
}

function chain(key: string, job: () => Promise<unknown>) {
  const next = (chains.get(key) || Promise.resolve()).then(job).catch(fail)
  chains.set(key, next)
  return next
}

function upsert(table: string, id: string) {
  return chain(`${table}:${id}`, async () => {
    const s = get()
    const item = table === T ? s.tasks.find((t) => t.id === id) : s.logs.find((l) => l.id === id)
    if (!item) return
    const data = table === T ? taskRow(item as Task) : logRow(item as FocusLog)
    if (known[table].has(id)) await lemma.records.update(table, id, data)
    else {
      await lemma.records.create(table, { id, ...data })
      known[table].add(id)
    }
  })
}

function remove(table: string, id: string) {
  clearTimeout(timers.get(`${table}:${id}`))
  return chain(`${table}:${id}`, async () => {
    if (!known[table].has(id)) return
    await lemma.records.delete(table, id)
    known[table].delete(id)
  })
}

const later = (key: string, ms: number, job: () => unknown) => {
  clearTimeout(timers.get(key))
  timers.set(key, window.setTimeout(() => (timers.delete(key), job()), ms))
}

function saveProfile() {
  return chain(P, async () => {
    const data = { snapshot: snapshot(get()) }
    if (profileId) await lemma.records.update(P, profileId, data)
    else profileId = String((await lemma.records.create(P, data)).id)
  })
}

function diff<X extends { id: string }>(table: string, prev: X[], next: X[]) {
  if (prev === next) return
  const before = new Map(prev.map((x) => [x.id, x]))
  for (const x of next) {
    if (before.get(x.id) !== x) later(`${table}:${x.id}`, 600, () => upsert(table, x.id))
    before.delete(x.id)
  }
  for (const id of before.keys()) void remove(table, id)
}

/** Merge one table's rows from the pod into local items without writing back.
 *  A row someone else wrote (the assistant agent) wins, unless this browser has
 *  its own edit to that row still waiting to be sent. A local item the pod has
 *  never seen stays; one the pod knew and no longer has was deleted elsewhere. */
function merge<X extends { id: string }>(table: string, local: X[], rows: X[]): X[] {
  const pending = (id: string) => timers.has(`${table}:${id}`)
  const remote = new Map(rows.map((x) => [x.id, x]))
  const out: X[] = []
  for (const x of local) {
    const r = remote.get(x.id)
    remote.delete(x.id)
    if (r) out.push(pending(x.id) || JSON.stringify(r) === JSON.stringify(x) ? x : r)
    else if (!known[table].has(x.id) || pending(x.id)) out.push(x)
  }
  for (const r of remote.values()) out.push(r)
  rows.forEach((r) => known[table].add(r.id))
  for (const id of [...known[table]]) if (!rows.some((r) => r.id === id) && !pending(id)) known[table].delete(id)
  return out
}

let refreshing: Promise<void> | null = null
let again = false

/** Pull tasks and focus logs again (after the assistant changed them) and merge
 *  them into the store. Calls that land while one is running fold into one more. */
export function refreshFromPod(): Promise<void> {
  if (refreshing) {
    again = true
    return refreshing
  }
  refreshing = (async () => {
    try {
      do {
        again = false
        const [tasks, logs] = await Promise.all([lemma.records.listAll(T), lemma.records.listAll(L)])
        const s = get()
        hydrate({
          ...s,
          tasks: merge(T, s.tasks, (tasks as Row[]).map(fromTask)),
          logs: merge(L, s.logs, (logs as Row[]).map(fromLog)),
        })
      } while (again)
    } catch (e) {
      console.error('[piecework sync] refresh', e)
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

/** Load this person's rows, then keep every change flowing back to the pod. */
export async function startSync() {
  const [tasks, logs, profiles] = await Promise.all([lemma.records.listAll(T), lemma.records.listAll(L), lemma.records.listAll(P)])
  tasks.forEach((r) => known[T].add(String(r.id)))
  logs.forEach((r) => known[L].add(String(r.id)))
  const prof = profiles[0] as Row | undefined
  profileId = prof ? String(prof.id) : null
  const snap = (prof?.snapshot || {}) as Partial<State>
  const base = fresh()
  hydrate({
    ...base,
    canvases: snap.canvases?.length ? snap.canvases : base.canvases,
    activeCanvasId: snap.canvases?.length ? (snap.activeCanvasId ?? null) : base.activeCanvasId,
    settings: { ...DEFAULT_SETTINGS, ...(snap.settings || {}) },
    timer: snap.timer || base.timer,
    tasks: (tasks as Row[]).map(fromTask),
    logs: (logs as Row[]).map(fromLog),
    examples: false,
  })
  if (!profileId) await saveProfile()

  onCommit((prev, next) => {
    diff(T, prev.tasks, next.tasks)
    diff(L, prev.logs, next.logs)
    if (prev.canvases !== next.canvases || prev.activeCanvasId !== next.activeCanvasId || prev.settings !== next.settings || prev.timer !== next.timer) {
      later(P, 1200, saveProfile)
    }
  })

  // coming back to the tab: pick up whatever the assistant (or another device) wrote
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refreshFromPod()
  })

  // closing the tab: send anything still waiting on a debounce
  window.addEventListener('pagehide', () => {
    for (const [key, t] of timers) {
      clearTimeout(t)
      timers.delete(key)
      if (key === P) void saveProfile()
      else {
        const [table, id] = key.split(':')
        void upsert(table, id)
      }
    }
  })
}
