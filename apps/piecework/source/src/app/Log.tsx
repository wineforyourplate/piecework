import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Settings as Gear, Trash2, X } from 'lucide-react'
import { addDays, addLog, isoDay, linkLog, minutesOn, removeLog, useStore } from '@/lib/store'
import { cx, hm, hueVar } from '@/lib/ui'
import type { FocusLog } from '@/lib/types'

// Sequential ramp, one hue (plum), light to dark: how much you focused that day.
const RAMP = ['#e9e2fb', '#c9bbf8', '#9f88ef', '#6b4fd8', '#46309f']
const BUCKETS = [1, 30, 60, 120, 180] // minute thresholds for each step
const step = (m: number) => {
  let k = -1
  BUCKETS.forEach((b, i) => m >= b && (k = i))
  return k
}

const mondayOf = (day: string) => addDays(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7))
const dShort = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
const clockOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** Minutes per day for one week. One series, so no legend: the title names it. */
function WeekBars({ week, logs, selected, onPick }: { week: string[]; logs: FocusLog[]; selected: string | null; onPick: (d: string | null) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const vals = week.map((d) => minutesOn(logs, d))
  const max = Math.max(60, ...vals)
  const top = Math.ceil(max / 60) * 60
  const ticks = Array.from({ length: top / 60 + 1 }, (_, k) => k * 60).filter((_, k, a) => a.length <= 5 || k % 2 === 0)
  const W = 640, H = 200, padL = 36, padB = 26, padT = 18
  const cw = (W - padL) / 7
  const bw = Math.min(44, cw * 0.56)
  const y = (m: number) => padT + (H - padT - padB) * (1 - m / top)
  const today = isoDay()
  const best = vals.indexOf(Math.max(...vals))
  const sessions = (d: string) => logs.filter((l) => l.day === d).length

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Focus minutes per day: ${week.map((d, i) => `${dShort(d)} ${hm(vals[i])}`).join(', ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-3 text-[11px] font-semibold">{t === 0 ? '0' : `${t / 60}h`}</text>
          </g>
        ))}
        {week.map((d, i) => {
          const v = vals[i]
          const x = padL + cw * i + (cw - bw) / 2
          const h = Math.max(0, y(0) - y(v))
          const r = Math.min(4, h)
          const sel = selected === d
          const dim = selected && !sel
          return (
            <g key={d}>
              {v > 0 && (
                <path
                  d={`M${x} ${y(0)} V${y(v) + r} Q${x} ${y(v)} ${x + r} ${y(v)} H${x + bw - r} Q${x + bw} ${y(v)} ${x + bw} ${y(v) + r} V${y(0)} Z`}
                  fill="var(--color-plum)"
                  opacity={dim ? 0.35 : hover === i || sel ? 1 : 0.88}
                />
              )}
              {v > 0 && i === best && !hover && (
                <text x={x + bw / 2} y={y(v) - 6} textAnchor="middle" className="fill-ink text-[12px] font-bold">{hm(v)}</text>
              )}
              <text x={x + bw / 2} y={H - 8} textAnchor="middle" className={cx('text-[12px]', d === today ? 'fill-plum font-bold' : 'fill-ink-3 font-semibold')}>
                {new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })}
              </text>
              {/* hit target: the whole column, bigger than the bar */}
              <rect
                x={padL + cw * i}
                y={0}
                width={cw}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => onPick(sel ? null : d)}
              >
                <title>{`${dShort(d)}: ${hm(v)}`}</title>
              </rect>
            </g>
          )
        })}
        <line x1={padL} x2={W} y1={y(0)} y2={y(0)} stroke="var(--color-line-2)" strokeWidth={1} />
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-ink px-3 py-2 text-[13px] text-white shadow-lg"
          style={{ left: `${((padL + cw * hover + cw / 2) / W) * 100}%`, top: `${(y(vals[hover]) / H) * 100}%`, marginTop: -8 }}
        >
          <p className="font-bold">{dShort(week[hover])}</p>
          <p className="text-white/75">
            {hm(vals[hover])} · {sessions(week[hover])} {sessions(week[hover]) === 1 ? 'session' : 'sessions'}
          </p>
        </div>
      )}
    </div>
  )
}

/** A month as a calendar, each day shaded by focus minutes */
function MonthGrid({ month, logs, selected, onPick }: { month: string; logs: FocusLog[]; selected: string | null; onPick: (d: string) => void }) {
  const [hover, setHover] = useState<string | null>(null)
  const first = month + '-01'
  const start = mondayOf(first)
  const days = Array.from({ length: 42 }, (_, k) => addDays(start, k))
  const rows = days.slice(35).some((d) => d.startsWith(month)) ? 6 : 5
  const today = isoDay()
  return (
    <div>
      <div className="mb-1 grid max-w-[300px] grid-cols-7 gap-1 text-center text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid max-w-[300px] grid-cols-7 gap-1">
        {days.slice(0, rows * 7).map((d) => {
          const inMonth = d.startsWith(month)
          const m = minutesOn(logs, d)
          const k = step(m)
          const future = d > today
          return (
            <button
              key={d}
              disabled={!inMonth || future}
              onClick={() => onPick(d)}
              onMouseEnter={() => setHover(d)}
              onMouseLeave={() => setHover(null)}
              aria-label={`${dShort(d)}: ${m ? hm(m) : 'no focus'}`}
              className={cx(
                'press relative grid h-8 place-items-center rounded-md text-[11.5px] font-bold',
                !inMonth && 'invisible',
                future && 'text-ink-3/50',
                selected === d && 'ring-2 ring-ink ring-offset-2 ring-offset-card',
                d === today && selected !== d && 'ring-2 ring-plum/60',
              )}
              style={{ background: k >= 0 ? RAMP[k] : future ? 'transparent' : 'var(--color-sunk)', color: k >= 3 ? '#fff' : undefined }}
            >
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
      <div className="mt-2.5 flex max-w-[300px] flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11.5px] font-semibold text-ink-3">
        <span className="min-h-[18px]">{hover ? `${dShort(hover)} · ${minutesOn(logs, hover) ? hm(minutesOn(logs, hover)) : 'no focus'}` : ''}</span>
        <span className="flex items-center gap-1">
          less
          {RAMP.map((c, i) => (
            <span key={c} className="h-3 w-3 rounded-[3px]" style={{ background: c }} title={`${BUCKETS[i]}${BUCKETS[i + 1] ? `–${BUCKETS[i + 1] - 1}` : '+'} min`} />
          ))}
          more
        </span>
      </div>
    </div>
  )
}

/** One number worth chasing, with how it moved against the 7 days before. */
function Stat({ label, value, sub, delta }: { label: string; value: string; sub?: string; delta?: number | null }) {
  return (
    <div className="card min-w-0 px-4 py-3.5">
      <p className="truncate text-[12px] font-bold uppercase tracking-wider text-ink-3">{label}</p>
      <p className="tnum mt-0.5 text-[26px] font-black leading-tight">{value}</p>
      <p className="truncate text-[13px] font-semibold text-ink-2">
        {delta != null && delta !== 0 && (
          <span className={cx('mr-1 font-extrabold', delta > 0 ? 'text-mint-fg' : 'text-ink-3')}>
            {delta > 0 ? '↑' : '↓'}
          </span>
        )}
        {sub}
      </p>
    </div>
  )
}

/** Days in a row with some focus, counting back from today (or yesterday, if today is still empty). */
function streakOf(logs: FocusLog[], today: string) {
  let d = minutesOn(logs, today) > 0 ? today : addDays(today, -1)
  let n = 0
  while (minutesOn(logs, d) > 0) {
    n++
    d = addDays(d, -1)
  }
  return n
}

function AddTime({ onClose }: { onClose: () => void }) {
  const tasks = useStore((s) => s.tasks)
  const [day, setDay] = useState(isoDay())
  const [minutes, setMinutes] = useState(25)
  const [taskId, setTaskId] = useState('')
  return (
    <form
      className="card mb-6 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        const at = new Date(day + 'T12:00:00')
        if (day === isoDay()) at.setTime(Date.now() - minutes * 60000)
        addLog({ minutes, taskId: taskId || null, at: at.toISOString(), source: 'manual' })
        onClose()
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[17px] font-black">Add focus time</h2>
        <button type="button" onClick={onClose} className="press grid h-9 w-9 place-items-center rounded-full hover:bg-sunk" aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
        <label className="flex flex-col gap-1">
          <span className="text-[13px] font-bold text-ink-3">Day</span>
          <input type="date" value={day} max={isoDay()} onChange={(e) => setDay(e.target.value)} className="rounded-xl bg-sunk px-3 py-2.5 font-semibold" />
        </label>
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-bold text-ink-3">Minutes</span>
          <div className="flex flex-wrap items-center gap-2">
            {[15, 25, 45, 60, 90].map((m) => (
              <button type="button" key={m} onClick={() => setMinutes(m)} className={cx('press relative rounded-full px-3.5 py-2 font-bold', minutes === m ? 'pw-ink-glass' : 'bg-sunk')}>
                {m}
              </button>
            ))}
            <input type="number" min={1} max={600} value={minutes} onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))} className="w-20 rounded-xl bg-sunk px-3 py-2 font-semibold" aria-label="Minutes" />
          </div>
        </div>
      </div>
      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[13px] font-bold text-ink-3">Task (optional)</span>
        <select value={taskId} onChange={(e) => setTaskId(e.target.value)} className="rounded-xl bg-sunk px-3 py-2.5 font-semibold">
          <option value="">No task</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>{t.emoji} {t.title}</option>
          ))}
        </select>
      </label>
      <button className="btn-primary press mt-4 w-full sm:w-auto">Log {hm(minutes)}</button>
    </form>
  )
}

function Entry({ l }: { l: FocusLog }) {
  const tasks = useStore((s) => s.tasks)
  const t = tasks.find((x) => x.id === l.taskId)
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="tnum w-[72px] shrink-0 text-[13.5px] font-semibold text-ink-3">{clockOf(l.at)}</span>
      <span className="tnum w-[60px] shrink-0 font-bold">{hm(l.minutes)}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t ? hueVar(t.hue) : 'var(--color-line-2)' }} aria-hidden />
        <select
          value={l.taskId || ''}
          onChange={(e) => linkLog(l.id, e.target.value || null)}
          className={cx('min-w-0 max-w-full truncate rounded-lg bg-transparent py-1 pr-1 font-semibold hover:bg-sunk', !l.taskId && 'text-ink-3')}
          aria-label="Linked task"
        >
          <option value="">{l.taskTitle && !t ? `${l.taskTitle} (deleted)` : '+ Link a task'}</option>
          {tasks.map((x) => (
            <option key={x.id} value={x.id}>{x.emoji} {x.title}</option>
          ))}
        </select>
        {l.source === 'manual' && <span className="shrink-0 rounded-full bg-sunk px-2 py-0.5 text-[11.5px] font-bold text-ink-3">by hand</span>}
      </span>
      <button onClick={() => removeLog(l.id)} className="press grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-rose hover:text-rose-fg" aria-label="Delete entry">
        <Trash2 size={15} />
      </button>
    </li>
  )
}

export function Log() {
  const logs = useStore((s) => s.logs)
  const today = isoDay()
  // a rolling 7 days ending on `end` (today by default), not a calendar week
  const [end, setEnd] = useState(today)
  const [selected, setSelected] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const week = useMemo(() => Array.from({ length: 7 }, (_, k) => addDays(end, k - 6)), [end])
  const weekStart = week[0]
  const sum = (days: string[]) => days.reduce((a, d) => a + minutesOn(logs, d), 0)
  const prevWeek = week.map((d) => addDays(d, -7))
  const total = sum(week)
  const prevTotal = sum(prevWeek)
  const daysOn = week.filter((d) => minutesOn(logs, d) > 0).length
  const rounds = logs.filter((l) => week.includes(l.day))
  const prevRounds = logs.filter((l) => prevWeek.includes(l.day))
  const perRound = rounds.length ? Math.round(total / rounds.length) : 0
  const prevPerRound = prevRounds.length ? Math.round(prevTotal / prevRounds.length) : 0
  const perDay = Math.round(total / 7)
  const prevPerDay = Math.round(prevTotal / 7)
  const bestDay = week.reduce((b, d) => (minutesOn(logs, d) > minutesOn(logs, b) ? d : b), week[0])
  const streak = streakOf(logs, today)
  const isThisWeek = end === today
  const month = (selected || end).slice(0, 7)
  const shown = (selected ? [selected] : [...week].reverse()).filter((d) => d <= today)
  const range = `${new Date(weekStart + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })} – ${new Date(end + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' })}`
  const vs = (now: number, was: number) => (was > 0 || now > 0 ? now - was : null)
  const vsText = (now: number, was: number) => (was > 0 ? `${now >= was ? '+' : '−'}${hm(Math.abs(now - was))} vs the 7 days before` : 'nothing the 7 days before')

  // by task, for the 7 days or the picked day
  const scope = logs.filter((l) => shown.includes(l.day))
  const byTask = Object.values(
    scope.reduce<Record<string, { title: string; min: number }>>((acc, l) => {
      const k = l.taskId || l.taskTitle || '—'
      acc[k] ??= { title: l.taskTitle || 'No task', min: 0 }
      acc[k].min += l.minutes
      return acc
    }, {}),
  ).sort((a, b) => b.min - a.min)

  const pickDay = (d: string | null) => {
    setSelected(d)
    if (d && !week.includes(d)) setEnd(addDays(d, 3) > today ? today : addDays(d, 3))
  }
  const shift = (days: number) => {
    const next = addDays(end, days)
    setEnd(next > today ? today : next)
    setSelected(null)
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:px-10 lg:pt-10">
      <header className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-art text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">Focus log</h1>
          <p className="text-[15px] font-semibold text-ink-2">Every round is saved here. Linking a task is up to you.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <a href="#/settings" className="press grid h-12 w-12 place-items-center rounded-full bg-sunk lg:hidden" aria-label="Settings">
            <Gear size={20} />
          </a>
          <button className="btn-primary press" onClick={() => setAdding((a) => !a)}>
            <Plus size={19} strokeWidth={3} /> <span className="hidden sm:inline">Add time</span>
          </button>
        </div>
      </header>

      {adding && <AddTime onClose={() => setAdding(false)} />}

      <section aria-label="Numbers to chase" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="A day, on average" value={hm(perDay)} delta={vs(perDay, prevPerDay)} sub={prevPerDay > 0 ? `was ${hm(prevPerDay)}` : `over ${isThisWeek ? 'the last' : 'these'} 7 days`} />
        <Stat label="A round, on average" value={hm(perRound)} delta={vs(perRound, prevPerRound)} sub={`${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'}${prevPerRound > 0 ? ` · was ${hm(prevPerRound)}` : ''}`} />
        <Stat label="Days with focus" value={`${daysOn} of 7`} sub={total ? `best ${new Date(bestDay + 'T12:00:00').toLocaleDateString([], { weekday: 'short' })} · ${hm(minutesOn(logs, bestDay))}` : 'no focus yet'} />
        <Stat label="Streak" value={`${streak} ${streak === 1 ? 'day' : 'days'}`} sub={streak ? (minutesOn(logs, today) > 0 ? 'today counts' : 'focus today to keep it') : 'start one today'} />
      </section>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
        <section className="card p-5" aria-label="Last 7 days">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold uppercase tracking-wider text-ink-3">
                {isThisWeek ? 'Last 7 days' : range}
              </p>
              <p className="tnum text-[34px] font-black leading-tight">{hm(total)}</p>
              <p className="text-[14px] font-semibold text-ink-2">{vsText(total, prevTotal)}</p>
            </div>
            <div className="flex gap-1">
              <button onClick={() => shift(-7)} className="press grid h-10 w-10 place-items-center rounded-full bg-sunk" aria-label="Previous 7 days">
                <ChevronLeft size={18} />
              </button>
              <button onClick={() => shift(7)} disabled={isThisWeek} className="press grid h-10 w-10 place-items-center rounded-full bg-sunk disabled:opacity-35" aria-label="Next 7 days">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <WeekBars week={week} logs={logs} selected={selected} onPick={pickDay} />
        </section>

        <section className="card p-5 md:w-[300px] md:box-content" aria-label="Month">
          <p className="mb-2.5 text-[13px] font-bold uppercase tracking-wider text-ink-3">
            {new Date(month + '-15T12:00:00').toLocaleDateString([], { month: 'long', year: 'numeric' })}
          </p>
          <MonthGrid month={month} logs={logs} selected={selected} onPick={(d) => pickDay(selected === d ? null : d)} />
        </section>
      </div>

      <section className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[18px] font-black">{selected ? dShort(selected) : 'Day by day'}</h2>
            {selected && (
              <button onClick={() => setSelected(null)} className="text-[14px] font-bold text-plum underline-offset-4 hover:underline">
                Show all 7 days
              </button>
            )}
          </div>
          {shown.every((d) => minutesOn(logs, d) === 0) ? (
            <div className="card px-5 py-8 text-center">
              <p className="font-extrabold">No focus logged {selected ? 'that day' : isThisWeek ? 'in the last 7 days' : 'in these 7 days'}.</p>
              <p className="text-ink-2">Rounds from the timer land here on their own. Add time by hand for focus done elsewhere.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {shown.map((d) => {
                const items = logs.filter((l) => l.day === d).sort((a, b) => a.at.localeCompare(b.at))
                if (!items.length) return null
                return (
                  <div key={d} className="card px-4 py-2">
                    <div className="flex items-baseline justify-between border-b border-line py-2">
                      <p className="font-extrabold">{d === today ? 'Today' : dShort(d)}</p>
                      <p className="tnum font-bold text-plum">{hm(minutesOn(logs, d))}</p>
                    </div>
                    <ul className="divide-y divide-line">
                      {items.map((l) => (
                        <Entry key={l.id} l={l} />
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <aside>
          <h2 className="mb-3 text-[18px] font-black">By task</h2>
          <div className="card p-4">
            {byTask.length === 0 ? (
              <p className="text-ink-3">Nothing yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {byTask.map((r) => (
                  <li key={r.title}>
                    <div className="mb-1 flex items-baseline justify-between gap-3">
                      <span className={cx('truncate font-semibold', r.title === 'No task' && 'text-ink-3')}>{r.title}</span>
                      <span className="tnum shrink-0 font-bold">{hm(r.min)}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-sunk">
                      <div className="h-full rounded-full bg-plum" style={{ width: `${(r.min / byTask[0].min) * 100}%`, opacity: r.title === 'No task' ? 0.35 : 1 }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </section>
    </div>
  )
}
