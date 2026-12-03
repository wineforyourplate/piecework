import { useEffect, useState } from 'react'
import { LiquidNavbar } from '@/components/ui/liquid-glass-navbar'
import { Check, ChevronDown, Maximize2, Minus, Pause, Play, Plus, Square, StickyNote, Volume2 } from 'lucide-react'
import { FocusFull } from '@/components/FocusFull'
import {
  activeCanvas, addNote, get, isoDay, linkLog, markNoteSeen, minutesOn, nextPaintingId, patchSettings, setTimer, startCanvas, toggleSubtask, useStore, waitingNote,
} from '@/lib/store'
import { isMystery, paintingById, pieceCount, revealOrder } from '@/lib/paintings'
import { Pile } from '@/components/Pile'
import {
  elapsed, fmt, minuteMs, nextBreak, nudge, onTimer, pause, RECENT_MS, remaining, resume, startBreak, startFocus, stop, takePendingRound, useNow,
} from '@/lib/timer'
import { ago, cx, hueFgVar, hueVar } from '@/lib/ui'
import { go } from '@/lib/route'
import { Easel } from '@/components/Easel'
import { SoundPanel } from '@/components/SoundPanel'
import { LiquidRing } from '@/components/LiquidRing'
import { toast } from '@/components/Toasts'
import type { Mode } from '@/lib/types'

const MODE_LABEL: Record<Mode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' }
const MODES: Mode[] = ['focus', 'short', 'long']


/** Clues for a mystery painting: three of them, at 25, 50 and 75%. The name comes at the end. */
function Clues({ pieces, total, clues }: { pieces: number; total: number; clues: string[] }) {
  const pct = pieces / total
  const marks = [0.25, 0.5, 0.75]
  return (
    <div className="mt-4 grid gap-2">
      {clues.map((c, k) =>
        pct >= marks[k] ? (
          <div key={k} className="rounded-xl bg-[#f6efe2] px-4 py-2.5 text-ink shadow-[0_8px_20px_-12px_rgb(0_0_0/.6)]">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-ink-3">Clue {k + 1}</p>
            <p className="font-art text-[16px] leading-snug">{c}</p>
          </div>
        ) : (
          <div key={k} className="rounded-xl bg-white/[.05] px-4 py-2.5 text-white/40">
            <p className="text-[11px] font-black uppercase tracking-[0.14em]">Clue {k + 1}</p>
            <p className="text-[14px] font-semibold">Unlocks at {marks[k] * 100}%</p>
          </div>
        ),
      )}
    </div>
  )
}

function Plaque({ pieces, total, notes }: { pieces: number; total: number; notes: string[] }) {
  const pct = pieces / total
  const unlocked = [0.25, 0.5, 0.75, 1].filter((m) => pct >= m).length
  const next = [25, 50, 75, 100][unlocked]
  return (
    <div className="mt-4 rounded-xl bg-[#f6efe2] px-4 py-3 text-ink shadow-[0_8px_20px_-12px_rgb(0_0_0/.6)]">
      <p className="text-[11.5px] font-black uppercase tracking-[0.14em] text-ink-3">Curator's note {unlocked > 0 ? `${unlocked} of 4` : ''}</p>
      {unlocked > 0 ? (
        <p className="font-art text-[16px] leading-snug">{notes[unlocked - 1]}</p>
      ) : (
        <p className="font-art text-[16px] italic leading-snug text-ink-2">The first note unlocks at 25%.</p>
      )}
      {next && unlocked > 0 && <p className="mt-1 text-[12.5px] font-bold text-ink-3">Next note at {next}%</p>}
    </div>
  )
}

interface Wrap { taskId: string | null; minutes: number; pieces: number; logId: string | null; endedAt: number }

/** "at 4:10 PM", "yesterday at 4:10 PM", or "on Monday at 4:10 PM" */
function whenEnded(at: number) {
  const d = new Date(at)
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (d.toDateString() === new Date().toDateString()) return `at ${time}`
  if (d.toDateString() === new Date(Date.now() - 86400000).toDateString()) return `yesterday at ${time}`
  return `on ${d.toLocaleDateString([], { weekday: 'long' })} at ${time}`
}

/** End of a focus round: tick off steps, leave a note for next time, then take a break or skip it.
 *  `late` = the round ended a while ago (the page was closed); there is no break to take then. */
function WrapUp({ taskId, minutes, pieces, logId, endedAt, late, onDone }: Wrap & { late: boolean; onDone: () => void }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === taskId))
  const tasks = useStore((s) => s.tasks)
  const settings = useStore((s) => s.settings)
  const idle = useStore((s) => s.timer.status === 'idle')
  const open = tasks.filter((x) => !x.done && (x.day === isoDay() || x.day === null))
  const [text, setText] = useState('')
  const [link, setLink] = useState('')
  const brk = nextBreak()
  const brkMin = brk === 'long' ? settings.longMin : settings.shortMin
  const canBreak = !late && idle
  const note = text.trim()
  const finish = (andBreak: boolean) => {
    if (t && note) addNote(t.id, note, true)
    if (t && note) toast('Note saved. It will show up next time you work on this.', { emoji: '📝' })
    if (!t && link && logId) linkLog(logId, link)
    if (andBreak) startBreak(brk)
    onDone()
  }
  const mins = `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
  const hasSteps = !!t && t.subtasks.length > 0
  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-night/50 sm:place-items-center" role="dialog" aria-modal="true" aria-label={late ? 'Leave a note' : 'Round done'}>
      <div className="pop max-h-dvh w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper p-6 text-ink sm:rounded-[28px]">
        <h2 className="text-[26px] font-black leading-tight">{late ? 'Leave a note' : 'Round done'}</h2>
        {late ? (
          <p className="mb-4 mt-1 font-semibold text-ink-2">
            {t ? `Your round on “${t.title}” finished ${whenEnded(endedAt)}.` : `Your round finished ${whenEnded(endedAt)}.`}
          </p>
        ) : (
          <>
            <p className="mt-1 text-[18px] font-extrabold">{pieces > 0 ? `${mins}, ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}.` : `${mins} focused.`}</p>
            <p className="mb-4 mt-1 font-semibold text-ink-2">
              {t
                ? `On “${t.title}”. ${hasSteps ? 'Tick off what you finished, then leave a note' : 'Leave a note'} for next time.`
                : 'Free focus. Link it to a task if you like.'}
            </p>
          </>
        )}
        {!t && open.length > 0 && (
          <label className="mb-4 block">
            <span className="mb-1.5 block text-[14px] font-bold text-ink-2">Link it to a task (optional)</span>
            <select value={link} onChange={(e) => setLink(e.target.value)} className="w-full rounded-2xl bg-card px-4 py-3 font-semibold shadow-[0_1px_0_rgb(42_34_51/.06)]">
              <option value="">No task</option>
              {open.map((x) => (
                <option key={x.id} value={x.id}>{x.emoji} {x.title}</option>
              ))}
            </select>
          </label>
        )}
        {hasSteps && t && (
          <ul className="mb-4 flex flex-col gap-1 rounded-2xl bg-card p-2">
            {t.subtasks.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-sunk">
                  <input type="checkbox" checked={s.done} onChange={() => toggleSubtask(t.id, s.id)} className="h-5 w-5 accent-[var(--color-ink)]" />
                  <span className={cx('font-semibold', s.done && 'text-ink-3 line-through')}>{s.title}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {t && (
          <label className="block">
            <span className="mb-1.5 flex items-center gap-1.5 text-[14px] font-black text-butter-fg">
              <StickyNote size={15} /> Note for next time
            </span>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="Where did you stop? What's the very next move?"
              className="w-full resize-none rounded-2xl bg-butter px-4 py-3 font-semibold outline-none placeholder:text-butter-fg/60 focus:ring-2 focus:ring-butter-fg/30"
            />
          </label>
        )}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {canBreak ? (
            <>
              <button className="btn-ink press flex-1" onClick={() => finish(true)}>
                {note ? 'Save note, start' : 'Start'} {brkMin}-min {brk === 'long' ? 'long ' : ''}break
              </button>
              <button className="btn-soft press min-h-[50px]" onClick={() => finish(false)}>
                {note ? 'Save note, skip break' : 'Skip break'}
              </button>
            </>
          ) : (
            <>
              <button className="btn-ink press flex-1" disabled={late && !note} onClick={() => finish(false)}>{late || note ? 'Save note' : 'Done'}</button>
              {late && (
                <button className="btn-soft press min-h-[50px]" onClick={onDone}>Cancel</button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Calm prompt for a round that ended while the page was closed. No break to offer; just the note. */
function LateRound({ taskId, minutes, endedAt, onNote, onDismiss }: Wrap & { onNote: () => void; onDismiss: () => void }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === taskId))
  if (!t) return null
  return (
    <div className="w-full max-w-sm rounded-2xl bg-paper p-4 text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0/.6)]" role="status">
      <p className="font-bold leading-snug">
        Your last round on “{t.title}” finished {whenEnded(endedAt)}. Leave a note?
      </p>
      <p className="mt-0.5 text-[13px] font-semibold text-ink-3">{minutes} {minutes === 1 ? 'minute' : 'minutes'} focused</p>
      <div className="mt-3 flex gap-2">
        <button className="btn-ink press min-h-10! px-4! text-[14px]" onClick={onNote}>Leave a note</button>
        <button className="btn-soft press min-h-10!" onClick={onDismiss}>Dismiss</button>
      </div>
    </div>
  )
}

function Finished({ onDone }: { onDone: () => void }) {
  const canvases = useStore((s) => s.canvases)
  const last = [...canvases].reverse().find((c) => c.doneAt)
  if (!last) return null
  const p = paintingById(last.paintingId)
  const tasks = [...new Set(last.pieces.map((x) => x.taskTitle))].filter((x) => x !== 'Free focus')
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-night/90 p-4 text-white" role="dialog" aria-modal="true" aria-label="Painting finished">
      <div className="pop mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-5 py-8 text-center">
        <p className="text-[13px] font-black uppercase tracking-[0.2em] text-gold">{isMystery(last) ? 'Solved' : 'Finished'}</p>
        <div className="w-full max-w-sm rounded-md border-[10px] border-[#3b2f22] bg-[#3b2f22] shadow-[0_0_0_2px_#c9a45c,0_30px_60px_-20px_#000]">
          <Easel painting={p} canvas={last} revealed={revealOrder(p, last)} outlines={false} rounded={0} />
        </div>
        <div>
          {isMystery(last) && <p className="mb-1 text-[12px] font-black uppercase tracking-[0.2em] text-white/50">It was</p>}
          <h2 className="font-art text-[28px] font-semibold italic leading-tight">{p.title}</h2>
          <p className="font-bold text-white/70">
            {p.artist}, {p.year}
          </p>
        </div>
        <p className="font-art max-w-sm text-[17px] text-white/85">{p.notes[3]}</p>
        <p className="text-[14px] font-bold text-white/60">
          Made from {last.pieces.length} focused minutes{tasks.length > 0 && <> on {tasks.slice(0, 3).join(', ')}{tasks.length > 3 ? ` and ${tasks.length - 3} more` : ''}</>}.
        </p>
        <p className="text-[14px] font-bold text-white/60">Now hanging in your museum.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="pw-glass-btn pw-glass-btn-dark press" onClick={() => (startCanvas(nextPaintingId(get())), onDone())}>
            Next mystery
          </button>
          <button className="btn-soft press" onClick={() => (go('gallery'), onDone())}>See your museum</button>
        </div>
      </div>
    </div>
  )
}

export function Focus() {
  const timer = useStore((s) => s.timer)
  const settings = useStore((s) => s.settings)
  const canvas = useStore(activeCanvas)
  const tasks = useStore((s) => s.tasks)
  const running = timer.status === 'running'
  const now = useNow(running, 100)
  const [wrap, setWrap] = useState<(Wrap & { late: boolean }) | null>(null)
  const [lateRound, setLateRound] = useState<Wrap | null>(null)
  const [finished, setFinished] = useState(false)
  const [fresh, setFresh] = useState<number | null>(null)
  const [soundOpen, setSoundOpen] = useState(false)
  const [pickOpen, setPickOpen] = useState(false)
  const [full, setFull] = useState(false)

  // Full screen while a focus round runs: our own black overlay, plus the browser's
  // real full screen where it allows it (it needs the tap that started the round).
  const enterFull = () => {
    setFull(true)
    try {
      void document.documentElement.requestFullscreen?.().catch(() => {})
    } catch {
      /* not allowed here; the overlay is enough */
    }
  }
  const exitFull = () => {
    setFull(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }

  // A round that ended recently gets the full wrap-up. One that ended a while ago (the page was
  // closed, or you were on another tab) only gets a small card you can dismiss.
  const roundEnded = (e: { taskId: string | null; minutes: number; pieces: number; logId: string | null; endedAt: number }) => {
    const w = { taskId: e.taskId, minutes: e.minutes, pieces: e.pieces, logId: e.logId, endedAt: e.endedAt }
    if (Date.now() - e.endedAt <= RECENT_MS) setWrap({ ...w, late: false })
    else if (e.taskId) setLateRound(w)
  }
  useEffect(() => {
    const p = takePendingRound()
    if (p) roundEnded(p)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () =>
      onTimer((e) => {
        if (e.type === 'piece') {
          const c = activeCanvas(get())
          if (c) setFresh(c.pieces[c.pieces.length - 1]?.i ?? null)
        }
        if (e.type === 'painting-done') setFinished(true)
        if (e.type === 'round-end' && e.mode === 'focus' && e.minutes > 0) roundEnded(e)
        if (e.type === 'round-end' && e.mode !== 'focus') toast('Break over. Ready when you are.', { emoji: '🌿' })
      }),
    [],
  )

  const task = tasks.find((t) => t.id === timer.taskId) || null
  const note = task ? waitingNote(task) : undefined
  const painting = canvas ? paintingById(canvas.paintingId) : null
  const total = painting ? pieceCount(painting, canvas) : 0
  const order = painting ? revealOrder(painting, canvas) : []
  const mystery = isMystery(canvas) && !canvas?.doneAt
  const live = painting && canvas && !canvas.doneAt ? (order[canvas.pieces.length] ?? null) : null
  const el = elapsed(timer, now)
  const mm = minuteMs()
  const liveProgress = timer.mode === 'focus' && timer.status !== 'idle' ? (el % mm) / mm : 0
  const rem = timer.status === 'idle' ? timer.planned : remaining(timer, now)
  const display = fmt(rem * (60000 / mm))
  const frac = timer.planned ? rem / timer.planned : 1
  const todayOpen = tasks.filter((t) => !t.done && t.day === isoDay())
  const focusedToday = useStore((s) => minutesOn(s.logs, isoDay()))
  const idleLen = (m: Mode) => (m === 'focus' ? settings.focusMin : m === 'short' ? settings.shortMin : settings.longMin) * mm

  // Pick the round's length before you start: −/+ steps 5 minutes, or tap a preset.
  // It sticks (saved to settings) until you change it again. During a round −/+ nudge it.
  const PRESETS: Record<Mode, number[]> = { focus: [15, 25, 40, 50, 60], short: [5, 10, 15], long: [15, 20, 30] }
  const curMin = Math.round(timer.planned / mm)
  const setLength = (min: number) => {
    const m = Math.max(5, Math.min(120, min))
    patchSettings(timer.mode === 'focus' ? { focusMin: m } : timer.mode === 'short' ? { shortMin: m } : { longMin: m })
    setTimer({ planned: m * mm })
  }
  const step = (d: number) => (timer.status === 'idle' ? setLength(curMin + d) : nudge(d))

  const primary = () => {
    if (timer.status === 'running') return pause()
    if (timer.status === 'paused') return resume()
    if (timer.mode === 'focus') {
      startFocus(timer.taskId)
      enterFull()
    } else startBreak(timer.mode)
  }

  // leave full screen when the round ends or is stopped, so the wrap-up shows
  const inRound = timer.mode === 'focus' && timer.status !== 'idle'
  useEffect(() => {
    if (!inRound && full) exitFull()
  }, [inRound]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pw-night min-h-dvh bg-wall text-white">
      {full && inRound && painting && canvas && (
        <FocusFull
          painting={painting}
          canvas={canvas}
          revealed={canvas.pieces.map((x) => x.i)}
          live={live}
          liveProgress={liveProgress}
          fresh={fresh}
          display={display}
          paused={timer.status === 'paused'}
          title={task ? task.title : 'Free focus'}
          pieces={`${canvas.pieces.length} / ${total} ${mystery ? 'tiles' : 'pieces'}`}
          onPause={() => (timer.status === 'running' ? pause() : resume())}
          onStop={stop}
          onExit={exitFull}
        />
      )}
      {lateRound && timer.status === 'idle' && (
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 lg:px-10 lg:pt-10">
          <LateRound {...lateRound} onNote={() => (setWrap({ ...lateRound, late: true }), setLateRound(null))} onDismiss={() => setLateRound(null)} />
        </div>
      )}
      <div className={cx('mx-auto grid max-w-6xl gap-8 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12 lg:px-10', lateRound && timer.status === 'idle' ? 'pt-5 lg:pt-8' : 'pt-6 lg:pt-10')}>
        {/* the easel */}
        <section aria-label="Your painting">
          {painting && canvas ? (
            <>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-black uppercase tracking-[0.16em] text-white/50">{mystery ? 'Mystery painting' : 'On the easel'}</p>
                <span className="flex items-center gap-2">
                  <span className="tnum text-[14px] font-bold text-white/70">
                    {canvas.pieces.length} / {total} {mystery ? 'tiles' : 'pieces'}
                  </span>
                  {inRound && (
                    <button onClick={enterFull} className="pw-dark-glass press grid h-8 w-8 place-items-center rounded-full" aria-label="Full screen" title="Full screen">
                      <Maximize2 size={15} />
                    </button>
                  )}
                </span>
              </div>
              <div className="relative mx-auto max-w-[min(100%,52vh)] rounded-[22px] bg-[#1d1822] p-2 shadow-[0_40px_80px_-30px_rgb(0_0_0/.9)] sm:p-3 lg:max-w-none">
                <Easel painting={painting} canvas={canvas} revealed={canvas.pieces.map((x) => x.i)} live={live} liveProgress={liveProgress} fresh={fresh} />
              </div>
              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  {mystery ? (
                    <>
                      <h2 className="font-art truncate text-[22px] font-semibold italic">Which painting is it?</h2>
                      <p className="text-[14px] font-bold text-white/60">The name comes with the last tile. Clues at 25, 50 and 75%.</p>
                    </>
                  ) : (
                    <>
                      <h2 className="font-art truncate text-[22px] font-semibold italic">{painting.title}</h2>
                      <p className="text-[14px] font-bold text-white/60">
                        {painting.artist}, {painting.year}
                      </p>
                    </>
                  )}
                </div>
                <a href="#/gallery" className="shrink-0 text-[14px] font-bold text-white/60 underline-offset-4 hover:text-white hover:underline">
                  Your museum
                </a>
              </div>
              {mystery && (
                <div className="mt-4">
                  <Pile painting={painting} canvas={canvas} />
                </div>
              )}
              <div className="mt-3 hidden h-1.5 overflow-hidden lg:block rounded-full bg-white/10" aria-hidden>
                <div className="h-full rounded-full bg-gold transition-[width] duration-700" style={{ width: `${(canvas.pieces.length / total) * 100}%` }} />
              </div>
              <div className="hidden lg:block">
                {mystery ? (
                  <Clues pieces={canvas.pieces.length} total={total} clues={painting.clues} />
                ) : (
                  <Plaque pieces={canvas.pieces.length} total={total} notes={painting.notes} />
                )}
              </div>
            </>
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-[22px] border-2 border-dashed border-white/15 p-6 text-center">
              <div>
                <p className="mb-1 text-[20px] font-extrabold">Your easel is empty</p>
                <p className="mb-4 text-white/60">A mystery painting waits in a pile of tiles. Each focused minute drops one into place.</p>
                <button onClick={() => startCanvas(nextPaintingId(get()))} className="btn-soft press">Start a mystery painting</button>
              </div>
            </div>
          )}
        </section>

        {/* the timer */}
        <section aria-label="Timer" className="flex flex-col items-center gap-5 lg:pt-8">
          {/* the same liquid glass as the navbar, in its dark tone; locked while a round runs */}
          <div className={cx(timer.status !== 'idle' && 'pointer-events-none opacity-60')} title={timer.status !== 'idle' ? 'Stop the round to switch' : undefined}>
            <LiquidNavbar
              className="pw-nav pw-nav-dark"
              tone="dark"
              compact={false}
              items={MODES.map((m) => ({ label: MODE_LABEL[m] }))}
              active={MODES.indexOf(timer.mode)}
              onChange={(i) => timer.status === 'idle' && setTimer({ mode: MODES[i], planned: idleLen(MODES[i]), banked: 0, since: null })}
            />
          </div>

          {/* what this session is for */}
          {timer.mode === 'focus' && (
            <div className="relative w-full max-w-sm">
              <button
                onClick={() => setPickOpen((o) => !o)}
                aria-expanded={pickOpen}
                className={cx('press flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', !task && 'pw-dark-glass')}
                style={task ? { background: hueVar(task.hue), color: 'var(--color-ink)' } : undefined}
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/70 text-[20px]" aria-hidden>{task ? task.emoji : '🎧'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-black uppercase tracking-wider opacity-60">Focusing on</span>
                  <span className="block truncate font-extrabold">{task ? task.title : 'Just focus, no task'}</span>
                </span>
                <ChevronDown size={18} className={cx('shrink-0 transition-transform', pickOpen && 'rotate-180')} />
              </button>
              {pickOpen && (
                <ul className="pop absolute inset-x-0 top-full z-20 mt-2 max-h-72 overflow-y-auto rounded-2xl bg-paper p-1.5 text-ink shadow-2xl">
                  {[null, ...todayOpen].map((t) => (
                    <li key={t?.id || 'none'}>
                      <button
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left font-bold hover:bg-sunk"
                        onClick={() => (setTimer({ taskId: t?.id || null }), setPickOpen(false))}
                      >
                        <span className="grid h-8 w-8 place-items-center rounded-full text-[16px]" style={{ background: t ? hueVar(t.hue) : 'var(--color-sunk)' }}>{t ? t.emoji : '🎧'}</span>
                        <span className="truncate">{t ? t.title : 'Just focus, no task'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* note left by past you */}
          {timer.mode === 'focus' && task && note && (
            <div className="w-full max-w-sm -rotate-1 rounded-2xl bg-butter p-4 text-ink shadow-[0_10px_24px_-12px_rgb(0_0_0/.6)]">
              <p className="mb-1 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wider text-butter-fg">
                <StickyNote size={14} /> You left this · {ago(note.at)}
              </p>
              <p className="font-semibold">{note.text}</p>
              <button className="mt-2 text-[14px] font-extrabold text-butter-fg underline-offset-4 hover:underline" onClick={() => markNoteSeen(task.id, note.id)}>
                Got it
              </button>
            </div>
          )}

          <LiquidRing p={1 - frac} hue={timer.mode === 'focus' ? task?.hue || 'peach' : 'mint'}>
            <div>
              <p className="tnum text-[46px] font-black leading-none tracking-tight sm:text-[52px]" aria-live="off">{display}</p>
              <p className="mt-1 text-[13px] font-bold text-white/55">
                {timer.status === 'paused' ? 'Paused' : timer.mode === 'focus' ? (timer.status === 'running' ? 'piece by piece' : `${Math.round(timer.planned / mm)} ${mystery ? "tiles" : "pieces"} to win`) : 'breathe'}
              </p>
            </div>
          </LiquidRing>

          <div className="flex items-center gap-3">
            <button onClick={() => step(-5)} disabled={timer.status === 'idle' && curMin <= 5} className="pw-dark-glass press grid h-12 w-12 place-items-center rounded-full disabled:opacity-30" aria-label="Five minutes less">
              <Minus size={20} strokeWidth={3} />
            </button>
            <button onClick={primary} className="pw-glass-btn pw-glass-btn-dark press min-h-16! min-w-[170px] pr-7! text-[18px]">
              <span className="pw-glass-plus h-[50px]! w-[50px]!" aria-hidden>
                {running ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" className="translate-x-px" />}
              </span>
              {running ? 'Pause' : timer.status === 'paused' ? 'Resume' : timer.mode === 'focus' ? 'Start focus' : 'Start break'}
            </button>
            <button onClick={() => step(5)} disabled={timer.status === 'idle' && curMin >= 120} className="pw-dark-glass press grid h-12 w-12 place-items-center rounded-full disabled:opacity-30" aria-label="Five minutes more">
              <Plus size={20} strokeWidth={3} />
            </button>
          </div>
          {timer.status === 'idle' && (
            <div className="-mt-1 flex items-center gap-1.5" role="radiogroup" aria-label="Round length">
              {PRESETS[timer.mode].map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={curMin === m}
                  onClick={() => setLength(m)}
                  className={cx('press tnum rounded-full px-3 py-1.5 text-[13.5px] font-bold', curMin === m ? 'bg-white text-ink' : 'text-white/60 hover:bg-white/10 hover:text-white')}
                >
                  {m} min
                </button>
              ))}
            </div>
          )}
          {timer.status !== 'idle' && (
            <button onClick={stop} className="press -mt-1 flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold text-white/60 hover:bg-white/10 hover:text-white">
              <Square size={14} fill="currentColor" /> {timer.mode === 'focus' ? 'Stop. Earned pieces stay' : 'End break'}
            </button>
          )}

          <a href="#/log" className="-mt-2 text-[14px] font-bold text-white/55 underline-offset-4 hover:text-white hover:underline">
            {focusedToday > 0 ? `${focusedToday < 60 ? `${focusedToday} min` : `${Math.floor(focusedToday / 60)} h ${focusedToday % 60} min`} focused today` : 'Nothing logged today yet'} · Log
          </a>

          {/* subtasks of this task */}
          {timer.mode === 'focus' && task && task.subtasks.length > 0 && (
            <div className="w-full max-w-sm rounded-2xl bg-white/[.06] p-3">
              <p className="mb-1 px-1 text-[12px] font-black uppercase tracking-wider text-white/50">Subtasks</p>
              <ul>
                {task.subtasks.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => toggleSubtask(task.id, s.id)} className="flex w-full items-center gap-3 rounded-xl px-1 py-1.5 text-left hover:bg-white/5">
                      <span
                        className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border-2', s.done ? 'border-transparent text-ink' : 'border-white/30')}
                        style={s.done ? { background: hueVar(task.hue) } : undefined}
                      >
                        {s.done && <Check size={14} strokeWidth={3.5} style={{ color: hueFgVar(task.hue) }} />}
                      </span>
                      <span className={cx('font-semibold', s.done && 'text-white/45 line-through')}>{s.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="w-full max-w-sm">
            <button onClick={() => setSoundOpen((o) => !o)} aria-expanded={soundOpen} className="press flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-[14px] font-bold text-white/70 hover:bg-white/5">
              <Volume2 size={18} />
              {settings.tick ? `Ticking: ${settings.tickStyle === 'wall' ? 'wall clock' : settings.tickStyle}, ${Math.round(settings.tickVolume * 100)}%` : 'Ticking off'}
              <ChevronDown size={16} className={cx('ml-auto transition-transform', soundOpen && 'rotate-180')} />
            </button>
            {soundOpen && (
              <div className="mt-2 rounded-2xl bg-white/[.06] p-4">
                <SoundPanel dark />
              </div>
            )}
          </div>
          {painting && canvas && (
            <div className="w-full max-w-sm lg:hidden">
              {mystery ? (
                  <Clues pieces={canvas.pieces.length} total={total} clues={painting.clues} />
                ) : (
                  <Plaque pieces={canvas.pieces.length} total={total} notes={painting.notes} />
                )}
            </div>
          )}
          {settings.demoMinuteSec !== 60 && (
            <p className="rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-bold text-white/70">Demo speed: 1 minute = {settings.demoMinuteSec} s</p>
          )}
        </section>
      </div>

      {wrap && <WrapUp {...wrap} onDone={() => setWrap(null)} />}
      {finished && <Finished onDone={() => setFinished(false)} />}
    </div>
  )
}
