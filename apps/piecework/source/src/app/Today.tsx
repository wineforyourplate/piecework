import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { LiquidNavbar } from '@/components/ui/liquid-glass-navbar'
import { Check, Play, Plus, StickyNote } from 'lucide-react'
import { activeCanvas, addDays, addTask, isoDay, patchTask, toggleTask, useStore, waitingNote } from '@/lib/store'
import { clock, cx, dur, hueVar, hueFgVar, nowMin, subProgress } from '@/lib/ui'
import { OnIt } from '@/components/OnIt'
import { HelperTag } from '@/components/HelperTag'
import { openTask, go } from '@/lib/route'
import { startFocus, useNow } from '@/lib/timer'
import { isMystery, paintingById, pieceCount, revealOrder } from '@/lib/paintings'
import { Easel } from '@/components/Easel'
import { FirstDay } from '@/onboarding'
import type { Task } from '@/lib/types'

const PPM = 1.25 // pixels per minute on the timeline
const SNAP = 15 // drag and resize snap to quarter hours
const snap = (m: number) => Math.round(m / SNAP) * SNAP
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Desktop drag and drop uses the browser's own drag events; the preview is our
// own ghost block, so the browser's drag image is a blank pixel.
const BLANK = typeof Image === 'undefined' ? null : Object.assign(new Image(), { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' })

/** Side-by-side columns for blocks that overlap, like a calendar. Blocks that
 *  overlap (directly or through a chain) form a cluster; each one takes the first
 *  column that is free when it starts, and the cluster splits the width evenly. */
function columns(items: { id: string; start: number; end: number }[]) {
  const out = new Map<string, { col: number; cols: number }>()
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  let cluster: { id: string; col: number }[] = []
  let ends: number[] = []
  let clusterEnd = -1
  const close = () => {
    cluster.forEach((c) => out.set(c.id, { col: c.col, cols: ends.length }))
    cluster = []
    ends = []
  }
  for (const it of sorted) {
    if (it.start >= clusterEnd) close()
    let col = ends.findIndex((e) => e <= it.start)
    if (col === -1) col = ends.push(it.end) - 1
    else ends[col] = it.end
    cluster.push({ id: it.id, col })
    clusterEnd = Math.max(clusterEnd, it.end)
  }
  close()
  return out
}

type BlockDnD = {
  lifted: boolean
  onOpen: () => void
  onDragStart: (e: React.DragEvent) => void
  onDragEnd: () => void
  onResizeStart: (e: React.PointerEvent) => void
}

function WeekStrip({ day, setDay }: { day: string; setDay: (d: string) => void }) {
  const tasks = useStore((s) => s.tasks)
  const today = isoDay()
  const d0 = new Date(today + 'T12:00:00')
  const monday = addDays(today, -((d0.getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, k) => addDays(monday, k))
  // The same liquid glass as the bottom navbar: one water drop slides to the
  // picked day. Each item is the weekday over the date; a dot marks days with tasks.
  return (
    <LiquidNavbar
      className="pw-nav pw-days"
      compact={false}
      items={days.map((d) => {
        const dt = new Date(d + 'T12:00:00')
        const has = tasks.some((t) => t.day === d)
        return {
          label: String(dt.getDate()),
          icon: (
            <span className={cx('pw-dow', d === today && 'pw-dow-today')}>
              {dt.toLocaleDateString([], { weekday: 'short' })}
              {has && <i className="pw-dow-dot" aria-hidden />}
            </span>
          ),
        }
      })}
      active={Math.max(0, days.indexOf(day))}
      onChange={(i) => setDay(days[i])}
    />
  )
}

function Block({ t, top, height, now, isToday, dnd, col = 0, cols = 1 }: { t: Task; top: number; height: number; now: number; isToday: boolean; dnd: BlockDnD; col?: number; cols?: number }) {
  const end = (t.start || 0) + t.minutes
  const live = isToday && !t.done && now >= (t.start || 0) && now < end
  const pct = live ? (now - (t.start || 0)) / t.minutes : 0
  const sub = subProgress(t)
  const note = waitingNote(t)
  const compact = height < 64
  return (
    <div
      className={cx('group absolute', t.done && 'opacity-55', dnd.lifted && 'opacity-30')}
      style={{
        top,
        height,
        left: `calc(var(--gutter) + (100% - var(--gutter)) * ${col / cols})`,
        width: `calc((100% - var(--gutter)) / ${cols} - ${cols > 1 ? 4 : 0}px)`,
      }}
    >
      <div
        role="button"
        tabIndex={0}
        draggable
        onDragStart={dnd.onDragStart}
        onDragEnd={dnd.onDragEnd}
        onClick={dnd.onOpen}
        onKeyDown={(e) => e.key === 'Enter' && openTask(t.id)}
        className={cx('press relative flex h-full cursor-pointer items-start gap-3 overflow-hidden rounded-[20px] px-3', compact ? 'py-1.5' : 'py-3', live && 'ring-2 ring-ink/80 ring-offset-2 ring-offset-paper')}
        style={{ background: hueVar(t.hue), color: hueFgVar(t.hue) }}
      >
        {live && <div className="absolute inset-x-0 top-0 bg-black/[.06]" style={{ height: `${pct * 100}%` }} aria-hidden />}
        <span className={cx('relative grid shrink-0 place-items-center rounded-full bg-white/70', compact ? 'h-8 w-8 text-[17px]' : 'h-11 w-11 text-[22px]', cols > 2 && 'hidden')} aria-hidden>
          {t.emoji}
        </span>
        <div className="relative min-w-0 flex-1">
          <p className={cx('truncate font-extrabold text-ink', t.done && 'line-through decoration-2', compact ? 'text-[15px]' : 'text-[16.5px]')}>{t.title}</p>
          <p className="text-[13px] font-bold opacity-80">
            {t.doing && <OnIt className="mr-1.5" />}
            {clock(t.start || 0)} – {clock(end)} · {dur(t.minutes)}
            {sub && <> · {sub}</>}
            <HelperTag task={t} className="ml-1.5" />
          </p>
          {!compact && height > 96 && t.subtasks.length > 0 && (
            <div className="mt-2 flex gap-1" aria-hidden>
              {t.subtasks.map((s) => (
                <span key={s.id} className={cx('h-1.5 flex-1 rounded-full', s.done ? 'bg-current' : 'bg-white/70')} />
              ))}
            </div>
          )}
          {!compact && note && height > 120 && (
            <p className="mt-2 line-clamp-2 flex gap-1.5 rounded-xl bg-white/60 px-2.5 py-1.5 text-[13px] font-semibold text-ink-2">
              <StickyNote size={14} className="mt-0.5 shrink-0" /> {note.text}
            </p>
          )}
        </div>
        <div className="relative flex shrink-0 items-center gap-1.5">
          {!t.done && live && (
            <button
              aria-label={`Focus on ${t.title}`}
              onClick={(e) => (e.stopPropagation(), startFocus(t.id), go('focus'))}
              className="pw-ink-glass press relative grid h-9 w-9 place-items-center rounded-full"
            >
              <Play size={16} fill="currentColor" />
            </button>
          )}
          <button
            aria-label={t.done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
            onClick={(e) => (e.stopPropagation(), toggleTask(t.id))}
            className={cx('press relative grid h-9 w-9 place-items-center rounded-full border-2', t.done ? 'pw-ink-glass border-transparent' : 'border-current/40 bg-white/50')}
          >
            {t.done && <Check size={18} strokeWidth={3} />}
          </button>
        </div>
      </div>
      {/* drag the bottom edge to change how long it takes (mouse and trackpad only) */}
      <div
        onPointerDown={dnd.onResizeStart}
        onClick={(e) => e.stopPropagation()}
        className="absolute inset-x-8 -bottom-1 hidden h-3 cursor-ns-resize items-center justify-center pointer-fine:flex"
        aria-hidden
      >
        <span className="h-1 w-10 rounded-full bg-ink/25 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </div>
  )
}

const PARTS = [
  { key: 'morning', label: 'Morning', emoji: '🌅', from: 0, to: 12 * 60, tint: 'var(--color-butter)' },
  { key: 'day', label: 'Day', emoji: '☀️', from: 12 * 60, to: 17 * 60, tint: 'var(--color-peach)' },
  { key: 'evening', label: 'Evening', emoji: '🌙', from: 17 * 60, to: 24 * 60, tint: 'var(--color-lav)' },
]

/** Calmer view: three buckets of cards instead of an hour grid */
function DayParts({ tasks }: { tasks: Task[] }) {
  return (
    <div className="flex flex-col gap-6">
      {PARTS.map((p) => {
        const list = tasks.filter((t) => t.start! >= p.from && t.start! < p.to)
        return (
          <section key={p.key}>
            <h3 className="mb-2.5 flex items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-black uppercase tracking-wider text-ink" style={{ background: p.tint }}>
                <span aria-hidden>{p.emoji}</span> {p.label}
              </span>
              <span className="text-[13px] font-bold text-ink-3">{list.filter((t) => !t.done).length} left</span>
            </h3>
            {list.length === 0 ? (
              <p className="rounded-2xl border-2 border-dashed border-line-2 px-4 py-3 font-semibold text-ink-3">Nothing in the {p.label.toLowerCase()}.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {list.map((t) => (
                  <li key={t.id}>
                    <div className={cx('card flex items-center gap-3 p-3', t.done && 'opacity-55')}>
                      <button onClick={() => openTask(t.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[21px]" style={{ background: hueVar(t.hue) }} aria-hidden>{t.emoji}</span>
                        <span className="min-w-0">
                          <span className={cx('block truncate font-extrabold', t.done && 'line-through')}>{t.title}</span>
                          <span className="text-[13px] font-bold text-ink-3">
                            {t.doing && <OnIt className="mr-1.5" />}
                            {clock(t.start!)} → {clock(t.start! + t.minutes)}
                            {subProgress(t) && ` · ${subProgress(t)}`}
                            {waitingNote(t) && ' · 📝'}
                            <HelperTag task={t} className="ml-1.5" />
                          </span>
                        </span>
                      </button>
                      <button
                        aria-label={t.done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
                        onClick={() => toggleTask(t.id)}
                        className={cx('press relative grid h-9 w-9 shrink-0 place-items-center rounded-full border-2', t.done ? 'pw-ink-glass border-transparent' : 'border-line-2')}
                      >
                        {t.done && <Check size={18} strokeWidth={3} />}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function EaselCard() {
  const canvas = useStore(activeCanvas)
  if (!canvas) {
    return (
      <a href="#/focus" className="card press block p-4">
        <p className="font-extrabold">A mystery painting is waiting</p>
        <p className="text-[14px] text-ink-2">Every focused minute drops one tile into place. Guess it before the last one.</p>
      </a>
    )
  }
  const p = paintingById(canvas.paintingId)
  const total = pieceCount(p, canvas)
  const order = revealOrder(p, canvas)
  const mystery = isMystery(canvas) && !canvas.doneAt
  return (
    <a href={canvas.doneAt ? '#/gallery' : '#/focus'} className="card press flex items-center gap-4 p-3 pr-4">
      <div className="w-24 shrink-0 overflow-hidden rounded-xl">
        <Easel painting={p} canvas={canvas} revealed={canvas.pieces.map((x) => x.i)} live={order[canvas.pieces.length] ?? null} outlines={false} rounded={10} />
      </div>
      <div className="min-w-0">
        <p className="text-[12px] font-extrabold uppercase tracking-wider text-ink-3">{mystery ? 'Mystery painting' : 'On the easel'}</p>
        <p className="font-art truncate text-[18px] font-semibold italic">{mystery ? 'Which painting is it?' : p.title}</p>
        <p className="text-[14px] font-bold text-ink-2">
          {canvas.doneAt ? 'Finished. It hangs in your museum' : `${canvas.pieces.length} of ${total} ${mystery ? 'tiles' : 'pieces'} · ${total - canvas.pieces.length} min to go`}
        </p>
      </div>
    </a>
  )
}

const STICK = 16 // px from the top of the window where the timeline sticks on a wide screen

export function Today() {
  const today = isoDay()
  const [day, setDay] = useState(today)
  const tasks = useStore((s) => s.tasks)
  const examples = useStore((s) => s.examples)
  const now = useNow(true, 30000) && nowMin()
  const isToday = day === today
  const timed = useMemo(() => tasks.filter((t) => t.day === day && t.start !== null).sort((a, b) => a.start! - b.start!), [tasks, day])
  const anytime = tasks.filter((t) => t.day === day && t.start === null).sort((a, b) => Number(b.doing) - Number(a.doing))
  const from = Math.min(7, ...timed.map((t) => Math.floor(t.start! / 60)))
  const to = Math.max(23, ...timed.map((t) => Math.ceil((t.start! + t.minutes) / 60)))
  const [view, setView] = useState<'timeline' | 'parts'>(() => (localStorage.getItem('piecework.view') as 'parts') || 'timeline')
  const pickView = (v: 'timeline' | 'parts') => {
    setView(v)
    try { localStorage.setItem('piecework.view', v) } catch { /* ignore */ }
  }
  const scroller = useRef<HTMLDivElement>(null)
  // The timeline fills the screen below the header (above the navbar) and scrolls
  // inside itself, so the calendar is in view the moment the page opens. On a wide
  // screen it also sticks to the top as the page scrolls, and grows to fill the
  // window, so a task low in the Anytime list can still be dragged onto it.
  const [boxH, setBoxH] = useState(0)
  useLayoutEffect(() => {
    const fit = () => {
      const el = scroller.current
      if (!el) return
      const wide = window.innerWidth >= 1024
      const top = wide ? Math.max(STICK, el.getBoundingClientRect().top) : el.getBoundingClientRect().top + window.scrollY
      const room = window.innerHeight - top - 100
      const h = Math.round(Math.max(wide ? 380 : 320, wide ? room : Math.min(room, window.innerHeight * 0.62)))
      setBoxH((was) => (was === h ? was : h))
    }
    fit()
    window.addEventListener('resize', fit)
    window.addEventListener('scroll', fit, { passive: true })
    return () => {
      window.removeEventListener('resize', fit)
      window.removeEventListener('scroll', fit)
    }
  }, [view, examples])
  // open at the hour that matters: an hour before now today, else the first task (or 8 am)
  const sized0 = boxH > 0
  useEffect(() => {
    const el = scroller.current
    if (!el || view !== 'timeline' || !sized0) return
    const first = timed.find((t) => !t.done)?.start ?? 8 * 60
    const target = (isToday ? now - 60 : first - 30) - from * 60
    el.scrollTop = Math.max(0, target * PPM)
  }, [day, view, sized0]) // eslint-disable-line react-hooks/exhaustive-deps
  const carried = isToday ? tasks.filter((t) => !t.done && t.day && t.day < today) : []
  const left = timed.filter((t) => !t.done).length
  const d = new Date(day + 'T12:00:00')

  // ---- drag a task onto the timeline, move it, stretch it ----
  const grid = useRef<HTMLDivElement>(null)
  const lifted = useRef<{ id: string; grab: number } | null>(null)
  const resizedAt = useRef(0)
  const [ghost, setGhost] = useState<{ id: string; start: number } | null>(null)
  const [size, setSize] = useState<{ id: string; minutes: number } | null>(null)
  const [overAnytime, setOverAnytime] = useState(false)
  const minuteAt = (y: number) => from * 60 + (y - grid.current!.getBoundingClientRect().top) / PPM
  const ghostTask = ghost && tasks.find((t) => t.id === ghost.id)

  function lift(e: React.DragEvent, t: Task, grab: number) {
    lifted.current = { id: t.id, grab }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', t.title)
    if (BLANK) e.dataTransfer.setDragImage(BLANK, 0, 0)
  }
  function drop() {
    lifted.current = null
    setGhost(null)
    setOverAnytime(false)
  }
  function overGrid(e: React.DragEvent) {
    const l = lifted.current
    const t = l && tasks.find((x) => x.id === l.id)
    if (!t || !grid.current) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const start = clamp(snap(minuteAt(e.clientY) - l!.grab), from * 60, to * 60 - Math.min(t.minutes, (to - from) * 60))
    if (ghost?.id !== t.id || ghost.start !== start) setGhost({ id: t.id, start })
  }
  function resize(e: React.PointerEvent, t: Task) {
    e.preventDefault()
    e.stopPropagation()
    let minutes = t.minutes
    const move = (ev: PointerEvent) => {
      minutes = clamp(snap(minuteAt(ev.clientY) - t.start!), SNAP, 24 * 60 - t.start!)
      setSize({ id: t.id, minutes })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setSize(null)
      resizedAt.current = Date.now()
      if (minutes !== t.minutes) patchTask(t.id, { minutes })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // place blocks; very short ones still get a tappable height
  const sized = timed.map((t) => {
    const minutes = size?.id === t.id ? size.minutes : t.minutes
    return { t: minutes === t.minutes ? t : { ...t, minutes }, top: (t.start! - from * 60) * PPM, height: Math.max(minutes * PPM - 6, 48) }
  })
  // overlap is judged on what you see, so short tasks count at their drawn height
  const lanes = columns(sized.map(({ t, height }) => ({ id: t.id, start: t.start!, end: t.start! + (height + 6) / PPM })))
  const placed = sized.map((p) => ({ ...p, ...(lanes.get(p.t.id) || { col: 0, cols: 1 }) }))

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-10 lg:pt-10">
      <header className="mb-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-art truncate text-[26px] font-semibold leading-tight tracking-tight sm:text-[30px]">
            {isToday && <span className="mr-2 align-middle font-sans text-[13px] font-extrabold uppercase tracking-wider text-plum">Today</span>}
            <span className="sm:hidden">{d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <span className="hidden sm:inline">{d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          </h1>
          <p className="text-[14px] font-semibold text-ink-2">
            {timed.length === 0 && anytime.length === 0 ? 'Nothing planned yet.' : `${left} on the timeline, ${anytime.filter((t) => !t.done).length} anytime`}
          </p>
        </div>
        <button
          className="pw-glass-btn press shrink-0"
          onClick={() => {
            const t = addTask({ title: 'New task', day, start: isToday ? Math.ceil((nowMin() + 5) / 15) * 15 : 9 * 60 })
            openTask(t.id)
          }}
          aria-label="Add task"
        >
          <span className="pw-glass-plus" aria-hidden>
            <Plus size={17} strokeWidth={3} />
          </span>
          <span className="hidden sm:inline">Add task</span>
        </button>
      </header>

      <FirstDay />

      {examples && (
        <p className="mb-4 rounded-2xl bg-butter px-4 py-2.5 text-[14px] font-bold text-butter-fg">
          Example tasks and paintings so you can try everything. Clear them in Settings when you start for real.
        </p>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <div className="min-w-0 flex-1">
          <WeekStrip day={day} setDay={setDay} />
        </div>
        <LiquidNavbar
          className="pw-nav self-start lg:self-auto"
          compact={false}
          items={[{ label: 'Timeline' }, { label: 'Day parts' }]}
          active={view === 'timeline' ? 0 : 1}
          onChange={(i) => pickView(i === 0 ? 'timeline' : 'parts')}
        />
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <section
          aria-label="Timeline"
          ref={scroller}
          className="min-w-0 overflow-y-auto overscroll-contain rounded-[24px] pr-1 pt-3 lg:sticky lg:self-start"
          style={view === 'timeline' && boxH ? { maxHeight: boxH, top: STICK } : { top: STICK }}
        >
          {view === 'parts' ? (
            <DayParts tasks={timed} />
          ) : (
            <>
            {timed.length === 0 && (
              <p className="mb-4 flex items-center gap-2 rounded-2xl bg-card px-4 py-3 text-[14px] font-semibold text-ink-2 shadow-[0_1px_0_rgb(42_34_51/.05)]">
                <span aria-hidden>🌤️</span>
                <span>An open day. Give a task a time<span className="hidden pointer-fine:inline">, or drag one from Anytime onto an hour</span>.</span>
              </p>
            )}
            <div
              ref={grid}
              className="relative [--gutter:64px] sm:[--gutter:76px]"
              style={{ height: (to - from) * 60 * PPM + 24 }}
              onDragOver={overGrid}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setGhost(null)}
              onDrop={(e) => {
                e.preventDefault()
                if (ghost) patchTask(ghost.id, { day, start: ghost.start })
                drop()
              }}
            >
              {Array.from({ length: to - from + 1 }, (_, k) => (
                <div key={k} className="absolute inset-x-0 flex items-start gap-3" style={{ top: k * 60 * PPM }}>
                  <span className="tnum -mt-2.5 w-[52px] text-right text-[12.5px] font-bold text-ink-3 sm:w-[64px]">{clock((from + k) * 60)}</span>
                  <span className="mt-0 h-px flex-1 bg-line" />
                </div>
              ))}
              {/* half-hour guides */}
              {Array.from({ length: to - from }, (_, k) => (
                <span key={k} className="absolute left-[64px] right-0 border-t border-dashed border-line/70 sm:left-[76px]" style={{ top: (k * 60 + 30) * PPM }} aria-hidden />
              ))}
              {placed.map(({ t, top, height, col, cols }) => (
                <Block
                  key={t.id}
                  t={t}
                  top={top}
                  height={height}
                  col={col}
                  cols={cols}
                  now={now}
                  isToday={isToday}
                  dnd={{
                    lifted: ghost?.id === t.id,
                    onOpen: () => Date.now() - resizedAt.current > 300 && openTask(t.id),
                    onDragStart: (e) => lift(e, t, (e.clientY - e.currentTarget.getBoundingClientRect().top) / PPM),
                    onDragEnd: drop,
                    onResizeStart: (e) => resize(e, t),
                  }}
                />
              ))}
              {ghost && ghostTask && (
                <div
                  className="pointer-events-none absolute left-[64px] right-0 z-20 flex items-center gap-3 rounded-[20px] border-2 border-dashed border-plum px-3 shadow-lg sm:left-[76px]"
                  style={{ top: (ghost.start - from * 60) * PPM, height: Math.max(ghostTask.minutes * PPM - 6, 48), background: hueVar(ghostTask.hue) }}
                  aria-hidden
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/70 text-[18px]">{ghostTask.emoji}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold text-ink">{ghostTask.title}</span>
                    <span className="tnum text-[13px] font-bold text-plum">{clock(ghost.start)} – {clock(ghost.start + ghostTask.minutes)}</span>
                  </span>
                </div>
              )}
              {isToday && now >= from * 60 && now <= to * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (now - from * 60) * PPM }} aria-label={`Now, ${clock(now)}`}>
                  <span className="tnum w-[56px] pr-1 text-right text-[12px] font-black text-plum sm:w-[68px]">{clock(now)}</span>
                  <span className="h-3 w-3 -translate-x-1.5 rounded-full border-2 border-paper bg-plum" />
                  <span className="h-[2.5px] flex-1 -translate-x-1.5 rounded bg-plum" />
                </div>
              )}
            </div>
            </>
          )}
        </section>

        <aside className="flex min-w-0 flex-col gap-4">
          <EaselCard />
          {carried.length > 0 && (
            <div className="card p-4">
              <h2 className="text-[17px] font-black">Still open from earlier</h2>
              <p className="mb-3 text-[14px] font-semibold text-ink-3">No guilt. Bring them into today or let them wait.</p>
              <ul className="mb-3 flex flex-col gap-1.5">
                {carried.slice(0, 4).map((t) => {
                  const days = Math.round((new Date(today).getTime() - new Date(t.day!).getTime()) / 86400000)
                  return (
                    <li key={t.id}>
                      <button onClick={() => openTask(t.id)} className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left hover:bg-sunk">
                        <span className="grid h-8 w-8 place-items-center rounded-full text-[16px]" style={{ background: hueVar(t.hue) }}>{t.emoji}</span>
                        <span className="min-w-0 flex-1 truncate font-bold">{t.title}</span>
                        <span className="shrink-0 rounded-full bg-sunk px-2 py-0.5 text-[12px] font-extrabold text-ink-3">{days === 1 ? 'yesterday' : `${days} days`}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <button className="btn-soft press w-full" onClick={() => carried.forEach((t) => patchTask(t.id, { day: today, start: null }))}>
                Bring {carried.length === 1 ? 'it' : `all ${carried.length}`} into today
              </button>
            </div>
          )}
          <div
            className={cx('card p-4 transition-shadow', overAnytime && 'ring-2 ring-plum ring-offset-2 ring-offset-paper')}
            onDragOver={(e) => {
              const l = lifted.current
              if (!l || !timed.some((t) => t.id === l.id)) return
              e.preventDefault()
              setGhost(null)
              setOverAnytime(true)
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOverAnytime(false)}
            onDrop={(e) => {
              e.preventDefault()
              if (lifted.current) patchTask(lifted.current.id, { start: null })
              drop()
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[17px] font-black">Anytime {isToday ? 'today' : 'this day'}</h2>
              <button
                className="press grid h-9 w-9 place-items-center rounded-full bg-sunk"
                aria-label="Add an anytime task"
                onClick={() => openTask(addTask({ title: 'New task', day, start: null }).id)}
              >
                <Plus size={18} strokeWidth={3} />
              </button>
            </div>
            {anytime.length === 0 && <p className="text-[14px] text-ink-3">Tasks without a time sit here.</p>}
            {anytime.some((t) => !t.done) && <p className="mb-2 hidden text-[13px] font-semibold text-ink-3 pointer-fine:block">Drag one onto the timeline to give it a time.</p>}
            <ul className="flex flex-col gap-2">
              {anytime.map((t) => (
                <li key={t.id}>
                  <button
                    draggable={!t.done}
                    onDragStart={(e) => lift(e, t, Math.min(10, t.minutes / 2))}
                    onDragEnd={drop}
                    onClick={() => openTask(t.id)}
                    className={cx('press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', t.done && 'opacity-55', !t.done && 'pointer-fine:cursor-grab', ghost?.id === t.id && 'opacity-40')}
                    style={{ background: hueVar(t.hue) }}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/70 text-[18px]" aria-hidden>{t.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block truncate font-extrabold', t.done && 'line-through')}>{t.title}</span>
                      <span className="text-[13px] font-bold" style={{ color: hueFgVar(t.hue) }}>
                        {t.doing && <OnIt className="mr-1.5" />}
                        {dur(t.minutes)}
                        {subProgress(t) && ` · ${subProgress(t)}`}
                        {waitingNote(t) && ' · note waiting'}
                        <HelperTag task={t} className="ml-1.5" />
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
