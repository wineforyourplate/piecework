import { useSyncExternalStore } from 'react'
import { lemma } from '@/lemma-client'

// Per-person preferences: the first-day tour, the skills the assistant should
// suggest, and when updates arrive. One row per person in the pod's `preferences`
// table (RLS). With ?demo the row lives in this browser instead, so trying the app
// never touches the pod.

export type QuestId = 'dump' | 'focus' | 'apps' | 'help' | 'skills' | 'updates'
export type Step = 'welcome' | QuestId | 'finish'

export interface TourState {
  v: 1
  /** new: never seen · on: in progress · closed: ✕ pressed · done: reached the finish */
  status: 'new' | 'on' | 'closed' | 'done'
  step: Step
  done: QuestId[]
  skipped: QuestId[]
  /** quests that already dropped their tiles (a replay never pays twice) */
  paid: QuestId[]
  /** tiles the tour has dropped into the mystery painting */
  tiles: number
  /** the "First day" checklist on Today was hidden */
  hideList: boolean
  startedAt?: string
  endedAt?: string
}

export interface UpdatePrefs {
  morning: { on: boolean; at: string }
  evening: { on: boolean; at: string }
  friday: { on: boolean; at: string }
  /** a dot on Desk when a helper finishes; no message */
  helperBadge: boolean
  /** skip the update on days nothing changed */
  onlyChanged: boolean
  /** stop updates after `awayDays` days without opening Piecework */
  pauseAway: boolean
  awayDays: number
  channel: 'app'
}

export interface Prefs {
  tour: TourState
  /** skill names to suggest; null = not picked yet (all suggested) */
  skills: string[] | null
  updates: UpdatePrefs
}

export const DEFAULT_TOUR: TourState = { v: 1, status: 'new', step: 'welcome', done: [], skipped: [], paid: [], tiles: 0, hideList: false }

export const DEFAULT_UPDATES: UpdatePrefs = {
  morning: { on: true, at: '08:30' },
  evening: { on: true, at: '18:30' },
  friday: { on: false, at: '17:00' },
  helperBadge: true,
  onlyChanged: true,
  pauseAway: true,
  awayDays: 2,
  channel: 'app',
}

const DEFAULTS: Prefs = { tour: DEFAULT_TOUR, skills: null, updates: DEFAULT_UPDATES }

const TABLE = 'preferences'
const DEMO_KEY = 'pw-prefs-demo'
export const DEMO = new URLSearchParams(location.search).has('demo')

type Row = Record<string, any>

let prefs: Prefs = DEFAULTS
let ready = false
let rowId: string | null = null
let saveTimer: number | undefined
let saving: Promise<unknown> = Promise.resolve()
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

const merge = (r: Partial<Prefs> | null | undefined): Prefs => ({
  tour: { ...DEFAULT_TOUR, ...(r?.tour || {}) },
  skills: Array.isArray(r?.skills) ? r!.skills : null,
  updates: {
    ...DEFAULT_UPDATES,
    ...(r?.updates || {}),
    morning: { ...DEFAULT_UPDATES.morning, ...(r?.updates?.morning || {}) },
    evening: { ...DEFAULT_UPDATES.evening, ...(r?.updates?.evening || {}) },
    friday: { ...DEFAULT_UPDATES.friday, ...(r?.updates?.friday || {}) },
  },
})

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone

let loading: Promise<void> | null = null
/** Read this person's row (making it on first open) and note that they opened the app. Runs once. */
export const loadPrefs = () => (loading ??= load())

async function load() {
  try {
    if (DEMO) {
      prefs = merge(JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'))
    } else {
      const [rows, me] = await Promise.all([lemma.records.listAll(TABLE) as Promise<Row[]>, lemma.users.current().catch(() => null)])
      // pod admins can see everyone's rows under RLS, so pick out our own
      const meId = (me as { id?: string } | null)?.id
      const row = rows.find((r) => !meId || r.user_id === meId) ?? null
      prefs = merge(row as Partial<Prefs> | null)
      const stamp = { timezone: tz(), last_open_at: new Date().toISOString() }
      if (row) {
        rowId = String(row.id)
        void lemma.records.update(TABLE, rowId, stamp).catch((e) => console.warn('[piecework prefs] stamp', e))
      } else {
        const made = (await lemma.records.create(TABLE, { tour: prefs.tour, skills: prefs.skills, updates: prefs.updates, ...stamp })) as Row
        rowId = String(made.id)
      }
    }
  } catch (e) {
    // The tour must never block the app: fall back to this browser.
    console.warn('[piecework prefs] load failed, using this browser', e)
    try {
      prefs = merge(JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'))
    } catch {
      prefs = DEFAULTS
    }
  }
  ready = true
  emit()
}

function write() {
  const data = { tour: prefs.tour, skills: prefs.skills, updates: prefs.updates }
  if (DEMO || !rowId) {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(data))
    } catch {
      /* private mode */
    }
    return Promise.resolve()
  }
  const id = rowId
  saving = saving.then(() => lemma.records.update(TABLE, id, data)).catch((e) => console.error('[piecework prefs] save', e))
  return saving
}

/** Send anything still waiting (before a sign-in redirect, say). */
export function flushPrefs() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = undefined
    return write()
  }
  return saving
}

export function setPrefs(fn: (p: Prefs) => Prefs) {
  prefs = fn(prefs)
  emit()
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => ((saveTimer = undefined), void write()), 400)
}

export const patchTour = (p: Partial<TourState> | ((t: TourState) => Partial<TourState>)) =>
  setPrefs((x) => ({ ...x, tour: { ...x.tour, ...(typeof p === 'function' ? p(x.tour) : p) } }))
export const patchUpdates = (p: Partial<UpdatePrefs>) => setPrefs((x) => ({ ...x, updates: { ...x.updates, ...p } }))
export const setSkills = (skills: string[]) => setPrefs((x) => ({ ...x, skills }))

export const getPrefs = () => prefs
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export function usePrefs<T>(sel: (p: Prefs) => T): T {
  return useSyncExternalStore(subscribe, () => sel(prefs))
}
export const usePrefsReady = () => useSyncExternalStore(subscribe, () => ready)

if (typeof window !== 'undefined') window.addEventListener('pagehide', () => void flushPrefs())
