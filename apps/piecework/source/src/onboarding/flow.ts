import { useSyncExternalStore } from 'react'
import { getPrefs, patchTour, type QuestId, type Step } from './prefs'
import { QUESTS } from './quests'

// Moving through the tour. The saved part (which step, what's done) lives in
// prefs; this file also holds the bits that only matter while the tour is on
// screen: is it folded down to a coach bar, and was it opened for one quest
// from the "First day" checklist.

interface Ui {
  /** folded to a slim coach bar so the real app can be used */
  mini: boolean
  /** opened from the checklist for one quest: the status to go back to after it */
  single: false | 'closed' | 'done'
}
let ui: Ui = { mini: false, single: false }
const subs = new Set<() => void>()
const setUi = (p: Partial<Ui>) => {
  ui = { ...ui, ...p }
  subs.forEach((f) => f())
}
export const useTourUi = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => ui)
export const fold = (mini: boolean) => setUi({ mini })

const ORDER: Step[] = ['welcome', ...QUESTS.map((q) => q.id), 'finish']
export const isQuest = (s: Step): s is QuestId => s !== 'welcome' && s !== 'finish'
export const remaining = () => QUESTS.map((q) => q.id).filter((id) => !getPrefs().tour.done.includes(id))

export function startTour() {
  patchTour((t) => ({ status: 'on', step: t.step === 'finish' ? 'welcome' : t.step, startedAt: t.startedAt || new Date().toISOString() }))
  setUi({ mini: false, single: false })
}

/** On to the next step (or back to the checklist when opened for one quest). */
export function advance() {
  const t = getPrefs().tour
  if (ui.single) {
    const back = ui.single
    setUi({ single: false, mini: false })
    if (remaining().length === 0 && back !== 'done') return patchTour({ status: 'on', step: 'finish' })
    return patchTour({ status: back, step: 'welcome' })
  }
  const i = ORDER.indexOf(t.step)
  patchTour({ step: ORDER[Math.min(ORDER.length - 1, i + 1)] })
  setUi({ mini: false })
}

export function skip(id: QuestId) {
  patchTour((t) => ({ skipped: t.done.includes(id) || t.skipped.includes(id) ? t.skipped : [...t.skipped, id] }))
  advance()
}

/** ✕: end the tour. What's left shows as the "First day" checklist on Today. */
export function closeTour() {
  const back = ui.single
  setUi({ mini: false, single: false })
  patchTour((t) => ({ status: back || (t.status === 'done' ? 'done' : 'closed'), hideList: false, step: t.step === 'finish' || back ? 'welcome' : t.step }))
}

export function finishTour() {
  setUi({ mini: false, single: false })
  patchTour({ status: 'done', step: 'welcome', endedAt: new Date().toISOString() })
}

/** From the checklist: just this quest. */
export function openQuest(id: QuestId) {
  const back = getPrefs().tour.status === 'done' ? 'done' : 'closed'
  patchTour((t) => ({ status: 'on', step: id, startedAt: t.startedAt || new Date().toISOString() }))
  setUi({ mini: false, single: back })
}

/** Settings › Replay: the whole tour again. Quests already paid don't drop tiles twice. */
export function replayTour() {
  patchTour({ status: 'on', step: 'welcome', hideList: false })
  setUi({ mini: false, single: false })
}
