import { useMemo, useState } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { useStore } from '@/lib/store'
import { useConnections } from '@/lib/connections'
import { useJobs } from '@/lib/jobs'
import { patchTour, usePrefs, usePrefsReady } from './prefs'
import { ALL_SKILLS, MASCOT, QUESTS, nextThings } from './quests'
import { openQuest } from './flow'
import { runNext } from './Tour'
import './onboarding.css'

// After the tour: the quests you skipped (or never reached) as a "First day"
// checklist on Today. Once they're all done it offers the five next things.
// One ✕ hides it for good.

export function FirstDay() {
  const ready = usePrefsReady()
  const tour = usePrefs((p) => p.tour)
  const skills = usePrefs((p) => p.skills)
  const tasks = useStore((s) => s.tasks)
  const left = QUESTS.filter((q) => !tour.done.includes(q.id))
  const show = ready && (tour.status === 'closed' || tour.status === 'done') && !tour.hideList
  const allDone = left.length === 0
  const { data: conns } = useConnections()
  const { data: jobs } = useJobs()
  const next = useMemo(() => (show && allDone ? nextThings(tasks, conns, skills ?? ALL_SKILLS, jobs || []) : []), [show, allDone, tasks, conns, skills, jobs])
  const [more, setMore] = useState(false)
  if (!show || (allDone && next.length === 0)) return null
  const rows = allDone && !more ? next.slice(0, 3) : next

  const doneN = QUESTS.length - left.length
  return (
    <section className="pw-firstday mb-4 p-4 sm:p-5" aria-label="First day">
      <div className="flex items-center gap-3">
        <img src={MASCOT} alt="" width={40} height={40} referrerPolicy="no-referrer" className="h-10 w-10 flex-none object-contain" />
        <div className="min-w-0 flex-1">
          <p className="font-art text-[19px] font-semibold leading-tight">{allDone ? 'Try next' : 'First day'}</p>
          <p className="text-[13px] text-ink-3">
            {allDone ? `First day done · 🧩 ${tour.tiles || 0} tiles · from your own tasks and apps` : `${doneN} of ${QUESTS.length} quests · 🧩 ${tour.tiles || 0} tiles placed · each quest drops more`}
          </p>
        </div>
        <button className="press grid h-9 w-9 flex-none place-items-center rounded-full text-ink-3 hover:bg-sunk" onClick={() => patchTour({ hideList: true })} aria-label="Hide the First day list" title="Hide">
          <X size={18} />
        </button>
      </div>
      {!allDone && (
        <div className="pw-firstday-track mt-3" aria-hidden>
          <span style={{ width: `${(doneN / QUESTS.length) * 100}%` }} />
        </div>
      )}
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {allDone
          ? rows.map((n) => (
              <li key={n.id}>
                <button className="press flex w-full items-center gap-3 rounded-[12px] border border-line px-3 py-2.5 text-left hover:bg-paper" onClick={() => runNext(n)}>
                  <span aria-hidden>{n.emoji}</span>
                  <span className="min-w-0 flex-1 text-[14.5px] font-semibold leading-snug">{n.text}</span>
                  <ChevronRight size={16} className="flex-none text-ink-3" />
                </button>
              </li>
            ))
          : left.map((q) => (
              <li key={q.id}>
                <button className="press flex w-full items-center gap-3 rounded-[12px] border border-line px-3 py-2.5 text-left hover:bg-paper" onClick={() => openQuest(q.id)}>
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full border-2 border-line-2" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold leading-tight">
                      {q.emoji} {q.title}
                    </span>
                    <span className="block text-[12.5px] text-ink-3">{q.teaches.charAt(0).toUpperCase() + q.teaches.slice(1)}</span>
                  </span>
                  <ChevronRight size={16} className="flex-none text-ink-3" />
                </button>
              </li>
            ))}
      </ul>
      {allDone && next.length > 3 && (
        <button className="mt-2 px-1 text-[13.5px] font-semibold text-plum hover:underline" onClick={() => setMore(!more)}>
          {more ? 'Show fewer' : `Show ${next.length - 3} more`}
        </button>
      )}
    </section>
  )
}
