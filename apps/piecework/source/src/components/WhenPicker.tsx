import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Clock, Minus, Plus, Sparkles } from 'lucide-react'
import { addDays, isoDay, patchTask, useStore } from '@/lib/store'
import { LiquidPill } from '@/components/InkPill'
import { clock, cx, nowMin } from '@/lib/ui'
import type { Task } from '@/lib/types'

// "When" in the task sheet: the day (with a real date picker), then an optional
// time slot. Slots are half-hourly from 6 am; the ones already taken by another
// task that day are marked, and "next free" offers the first gap that fits.

const FIRST = 6 * 60
const LAST = 23 * 60 + 30
const SLOTS = Array.from({ length: (LAST - FIRST) / 30 + 1 }, (_, i) => FIRST + i * 30)


const chip = (on: boolean) => cx('press relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 font-bold', on ? 'pw-ink-glass' : 'bg-sunk text-ink')

export function WhenPicker({ t }: { t: Task }) {
  const today = isoDay()
  const tasks = useStore((s) => s.tasks)
  const [open, setOpen] = useState(false)
  const grid = useRef<HTMLDivElement>(null)

  // other timed tasks that day, still to do
  const taken = tasks.filter((x) => x.id !== t.id && x.day === t.day && x.start !== null && !x.done)
  const clash = (s: number, len = t.minutes) => taken.find((x) => s < x.start! + x.minutes && x.start! < s + len)
  const isToday = t.day === today
  const now = nowMin()

  const nextFree = (() => {
    if (!t.day) return null
    let s = isToday ? Math.ceil((now + 5) / 15) * 15 : 9 * 60
    for (; s + t.minutes <= 24 * 60; s += 15) if (!clash(s)) return s
    return null
  })()

  const setStart = (start: number | null) => patchTask(t.id, { start })
  const overlap = t.start !== null ? clash(t.start) : undefined

  // open the slot grid scrolled to the chosen time, or to "now" / 9 am
  useEffect(() => {
    if (!open || !grid.current) return
    const target = t.start ?? (isToday ? now : 9 * 60)
    const at = SLOTS.findIndex((s) => s >= target - 29)
    const el = grid.current.children[Math.max(0, at)] as HTMLElement | undefined
    if (el) grid.current.scrollTop = el.offsetTop - grid.current.offsetTop - 8
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="mb-6">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-[13px] font-black uppercase tracking-wider text-ink-3">When</h3>
        <button
          onClick={() => patchTask(t.id, { day: t.day ? null : today, start: null })}
          className={cx('press relative rounded-full px-3 py-1 text-[13px] font-bold', t.day === null ? 'pw-ink-glass' : 'text-ink-2 hover:bg-sunk')}
          aria-pressed={t.day === null}
        >
          {t.day === null ? 'Someday ✓' : 'Someday'}
        </button>
      </div>
      <WeekPicker value={t.day} onPick={(d) => patchTask(t.id, { day: d })} />

      {t.day && (
        <>
          <h3 className="mb-2 mt-5 text-[13px] font-black uppercase tracking-wider text-ink-3">Time</h3>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => (setStart(null), setOpen(false))} className={chip(t.start === null)}>
              Anytime
            </button>
            {nextFree !== null && nextFree !== t.start && (
              <button onClick={() => (setStart(nextFree), setOpen(false))} className={chip(false)}>
                <Sparkles size={15} /> Next free · {clock(nextFree)}
              </button>
            )}
            <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className={chip(t.start !== null)}>
              <Clock size={16} />
              {t.start !== null ? clock(t.start) : 'Pick a time'}
              <ChevronDown size={16} className={cx('transition-transform', open && 'rotate-180')} />
            </button>
          </div>

          {t.start !== null && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px] font-bold text-ink-2">
              <span className="tnum">
                {clock(t.start)} → {clock(t.start + t.minutes)}
              </span>
              <span className="ml-auto flex gap-1.5">
                <button onClick={() => setStart(Math.max(0, t.start! - 15))} className="press grid h-9 w-9 place-items-center rounded-full bg-sunk" aria-label="15 minutes earlier">
                  <Minus size={16} />
                </button>
                <button onClick={() => setStart(Math.min(24 * 60 - 15, t.start! + 15))} className="press grid h-9 w-9 place-items-center rounded-full bg-sunk" aria-label="15 minutes later">
                  <Plus size={16} />
                </button>
              </span>
              {overlap && (
                <p className="w-full text-[13px] text-rose-fg">
                  Overlaps {overlap.emoji} {overlap.title} ({clock(overlap.start!)})
                </p>
              )}
            </div>
          )}

          {open && (
            <div ref={grid} className="mt-3 grid max-h-[236px] grid-cols-3 gap-1.5 overflow-y-auto rounded-2xl bg-sunk p-2 sm:grid-cols-4" role="listbox" aria-label="Time slots">
              {SLOTS.map((s) => {
                const busy = clash(s, 30)
                const on = t.start === s
                const past = isToday && s + 30 <= now
                return (
                  <button
                    key={s}
                    role="option"
                    aria-selected={on}
                    onClick={() => (setStart(s), setOpen(false))}
                    title={busy ? `${busy.title} is here` : undefined}
                    className={cx(
                      'press relative flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[14px] font-bold tnum',
                      on ? 'pw-ink-glass' : busy ? 'bg-white/40 text-ink-3' : 'bg-card text-ink',
                      past && !on && 'opacity-45',
                    )}
                  >
                    {clock(s)}
                    {busy && !on && <span className="text-[12px]" aria-hidden>{busy.emoji}</span>}
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** Monday of the week that holds `day` */
const mondayOf = (day: string) => addDays(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7))
const dateOf = (day: string) => new Date(day + 'T12:00:00')

/** A week at a time, because most plans land within a week either side of today.
 *  Arrows step a week; the title says which month you're looking at. */
function WeekPicker({ value, onPick }: { value: string | null; onPick: (day: string) => void }) {
  const today = isoDay()
  const [week, setWeek] = useState(() => mondayOf(value || today))
  useEffect(() => {
    if (value) setWeek(mondayOf(value))
  }, [value])
  const days = Array.from({ length: 7 }, (_, k) => addDays(week, k))
  const first = dateOf(days[0])
  const last = dateOf(days[6])
  const month =
    first.getMonth() === last.getMonth()
      ? first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : `${first.toLocaleDateString(undefined, { month: 'short' })} – ${last.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
  const thisWeek = week === mondayOf(today)
  const row = useRef<HTMLDivElement>(null)

  return (
    <div className="pw-week rounded-[22px] border border-line bg-card px-3 pb-3 pt-2.5">
      <div className="mb-1.5 flex items-center gap-1 pl-1.5">
        <p className="flex-1 text-[17px] font-black">{month}</p>
        {!thisWeek && (
          <button onClick={() => setWeek(mondayOf(today))} className="press rounded-full px-2.5 py-1 text-[13px] font-bold text-plum hover:bg-plum-tint">
            This week
          </button>
        )}
        <button onClick={() => setWeek(addDays(week, -7))} className="press grid h-9 w-9 place-items-center rounded-full hover:bg-sunk" aria-label="Previous week">
          <ChevronLeft size={20} />
        </button>
        <button onClick={() => setWeek(addDays(week, 7))} className="press grid h-9 w-9 place-items-center rounded-full hover:bg-sunk" aria-label="Next week">
          <ChevronRight size={20} />
        </button>
      </div>
      <div ref={row} className="relative grid grid-cols-7 text-center" role="radiogroup" aria-label="Day">
        <LiquidPill row={row} pick={value && days.includes(value) ? value : null} className="rounded-full" />
        {days.map((d) => (
          <span key={'h' + d} className="pb-1 text-[12.5px] font-bold text-ink-3" aria-hidden>
            {dateOf(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
          </span>
        ))}
        {days.map((d) => {
          const on = d === value
          const isToday = d === today
          return (
            <span key={d} className="grid place-items-center">
              <button
                role="radio"
                aria-checked={on}
                data-pick={d}
                aria-label={dateOf(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                onClick={() => onPick(d)}
                className={cx(
                  'press relative grid h-11 w-11 place-items-center rounded-full text-[16px] font-bold tnum',
                  on ? 'text-white' : isToday ? 'bg-plum-tint text-plum' : d < today ? 'text-ink-3 hover:bg-sunk' : 'text-ink hover:bg-sunk',
                )}
              >
                <span className="relative">{String(dateOf(d).getDate()).padStart(2, '0')}</span>
                {isToday && <span className={cx('absolute bottom-1.5 h-1 w-1 rounded-full', on ? 'bg-white' : 'bg-plum')} aria-hidden />}
              </button>
            </span>
          )
        })}
      </div>
    </div>
  )
}
