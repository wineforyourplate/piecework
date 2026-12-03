import { useEffect, useRef, useState } from 'react'
import { motion, useDragControls } from 'motion/react'
import { Check, Play, StickyNote, Trash2, X } from 'lucide-react'
import {
  addNote, addSubtask, patchTask, removeSubtask, removeTask, setStatus, statusOf, toggleSubtask, useStore, waitingNote,
} from '@/lib/store'
import { EMOJI, HUES, ago, cx, hueFgVar, hueVar } from '@/lib/ui'
import { startFocus } from '@/lib/timer'
import { go } from '@/lib/route'
import { toast } from '@/components/Toasts'
import { WhenPicker } from '@/components/WhenPicker'
import { Handoff } from '@/components/Handoff'

const WIDE = '(min-width: 1024px)'

const DURS = [10, 15, 25, 45, 60, 90]
const STATUSES = [
  ['todo', 'To do'],
  ['doing', 'On it'],
  ['done', 'Done bro'],
] as const

export function TaskSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useStore((s) => s.tasks.find((x) => x.id === id))
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [step, setStep] = useState('')
  const [note, setNote] = useState('')
  const [forNext, setForNext] = useState(true)
  const titleRef = useRef<HTMLInputElement>(null)
  const drag = useDragControls()
  const [wide] = useState(() => matchMedia(WIDE).matches)

  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onClose])
  useEffect(() => {
    if (t?.title === 'New task') titleRef.current?.focus()
  }, [t?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!t) return null
  const waiting = waitingNote(t)
  const history = t.notes.filter((n) => n !== waiting)
  const doneSteps = t.subtasks.filter((s) => s.done).length

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center lg:items-stretch lg:justify-end lg:p-4" role="dialog" aria-modal="true" aria-label={t.title}>
      <button className="absolute inset-0 bg-night/35" aria-label="Close" onClick={onClose} />
      {/* Phones: a sheet over 92% of the screen; pull the coloured header down to close.
          Laptops: a roomy panel floating at the right. */}
      <motion.div
        initial={wide ? { x: 40, opacity: 0 } : { y: '100%' }}
        animate={wide ? { x: 0, opacity: 1 } : { y: 0 }}
        transition={{ type: 'spring', damping: 32, stiffness: 340 }}
        drag={wide ? false : 'y'}
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        onDragEnd={(_, info) => (info.offset.y > 110 || info.velocity.y > 500) && onClose()}
        className="pw-sheet pw-sheet-white relative flex h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl lg:h-auto lg:max-w-[600px] lg:rounded-[28px]"
      >
        {/* header in the task's colour (the drag handle on phones) */}
        <div
          className="relative px-5 pb-5 pt-3 lg:px-8 lg:pt-7"
          style={{ background: hueVar(t.hue) }}
          onPointerDown={(e) => {
            if (wide || e.pointerType !== 'touch' || (e.target as HTMLElement).closest('button,input,textarea')) return
            drag.start(e)
          }}
        >
          <div
            className="-mx-5 -mt-3 mb-1 flex touch-none select-none justify-center pb-2 pt-3 lg:hidden"
            onPointerDown={(e) => !wide && drag.start(e)}
            aria-hidden
          >
            <span className="h-1.5 w-12 rounded-full bg-black/20" />
          </div>
          <div className="flex items-start gap-3">
            <button
              onClick={() => setEmojiOpen((o) => !o)}
              className="press grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/75 text-[28px]"
              aria-label="Change icon"
              aria-expanded={emojiOpen}
            >
              {t.emoji}
            </button>
            <input
              ref={titleRef}
              value={t.title === 'New task' ? '' : t.title}
              onChange={(e) => patchTask(t.id, { title: e.target.value || 'New task' })}
              placeholder="Name this task"
              className="mt-1 min-w-0 flex-1 cursor-text select-text rounded-xl border-2 border-transparent bg-white/35 px-2.5 py-1 text-[22px] font-black text-ink caret-plum outline-none placeholder:text-ink/40 hover:bg-white/55 focus:border-white/90 focus:bg-white/70"
              aria-label="Task name"
            />
            <button onClick={onClose} className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/60" aria-label="Close">
              <X size={20} strokeWidth={2.6} />
            </button>
          </div>
          {emojiOpen && (
            <div className="mt-3 grid grid-cols-10 gap-1 rounded-2xl bg-white/80 p-2">
              {EMOJI.map((e) => (
                <button key={e} className="press grid aspect-square place-items-center rounded-lg text-[20px] hover:bg-sunk" onClick={() => (patchTask(t.id, { emoji: e }), setEmojiOpen(false))}>
                  {e}
                </button>
              ))}
            </div>
          )}
          <div className="mt-4 flex gap-2" role="radiogroup" aria-label="Colour">
            {HUES.map((h) => (
              <button
                key={h}
                role="radio"
                aria-checked={t.hue === h}
                aria-label={h}
                onClick={() => patchTask(t.id, { hue: h })}
                className={cx('press h-8 w-8 rounded-full border-[3px]', t.hue === h ? 'border-ink' : 'border-white/80')}
                style={{ background: hueVar(h) }}
              />
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-5 lg:px-8 lg:pt-7">
          {/* status */}
          <section className="mb-6">
            <h3 className="mb-2 text-[13px] font-black uppercase tracking-wider text-ink-3">Status</h3>
            <div className="inline-flex gap-1 rounded-full bg-sunk p-1" role="radiogroup" aria-label="Status">
              {STATUSES.map(([s, label]) => {
                const on = statusOf(t) === s
                return (
                  <button
                    key={s}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setStatus(t.id, s)}
                    className={cx('press rounded-full px-4 py-2 font-bold transition-colors', on ? 'pw-ink-glass' : 'text-ink-2 hover:text-ink')}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </section>

          <Handoff t={t} />

          <WhenPicker t={t} />

          {/* how long */}
          <section className="mb-6">
            <h3 className="mb-2 text-[13px] font-black uppercase tracking-wider text-ink-3">How long</h3>
            <div className="flex flex-wrap gap-2">
              {DURS.map((m) => (
                <button key={m} onClick={() => patchTask(t.id, { minutes: m })} className={cx('press relative rounded-full px-4 py-2 font-bold tnum', t.minutes === m ? 'pw-ink-glass' : 'bg-sunk')}>
                  {m < 60 ? `${m}m` : `${m / 60}h`.replace('1.5h', '1½h')}
                </button>
              ))}
            </div>
          </section>

          {/* subtasks */}
          <section className="mb-6">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-[13px] font-black uppercase tracking-wider text-ink-3">Subtasks</h3>
              {t.subtasks.length > 0 && <span className="text-[13px] font-bold text-ink-3">{doneSteps} of {t.subtasks.length} done</span>}
            </div>
            <ul className="flex flex-col gap-1.5">
              {t.subtasks.map((s) => (
                <li key={s.id} className="group flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-[0_1px_0_rgb(42_34_51/.05)]">
                  <button
                    onClick={() => toggleSubtask(t.id, s.id)}
                    aria-label={s.done ? `Mark "${s.title}" not done` : `Mark "${s.title}" done`}
                    className={cx('press grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', s.done ? 'border-transparent text-white' : 'border-line-2')}
                    style={s.done ? { background: hueFgVar(t.hue) } : undefined}
                  >
                    {s.done && <Check size={15} strokeWidth={3.5} />}
                  </button>
                  <span className={cx('flex-1 font-semibold', s.done && 'text-ink-3 line-through')}>{s.title}</span>
                  <button onClick={() => removeSubtask(t.id, s.id)} className="press grid h-8 w-8 place-items-center rounded-full text-ink-3 opacity-60 hover:bg-sunk hover:opacity-100" aria-label={`Remove "${s.title}"`}>
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="mt-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (step.trim()) addSubtask(t.id, step.trim())
                setStep('')
              }}
            >
              <input value={step} onChange={(e) => setStep(e.target.value)} placeholder="+ Add a subtask" className="w-full rounded-2xl border-2 border-dashed border-line-2 bg-transparent px-4 py-2.5 font-semibold outline-none placeholder:text-ink-3 focus:border-plum" />
            </form>
          </section>

          {/* notes */}
          <section className="mb-6">
            <h3 className="mb-2 text-[13px] font-black uppercase tracking-wider text-ink-3">Notes</h3>
            {waiting && (
              <div className="mb-3 -rotate-[0.6deg] rounded-2xl bg-butter p-4 shadow-[0_6px_16px_-10px_rgb(111_88_0/.5)]">
                <p className="mb-1 flex items-center gap-1.5 text-[12px] font-black uppercase tracking-wider text-butter-fg">
                  <StickyNote size={14} /> For your next session · {ago(waiting.at)}
                </p>
                <p className="font-semibold text-ink">{waiting.text}</p>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!note.trim()) return
                addNote(t.id, note.trim(), forNext)
                setNote('')
                toast(forNext ? 'Saved for your next session' : 'Note saved', { emoji: '📝' })
              }}
              className="rounded-2xl bg-card p-3 shadow-[0_1px_0_rgb(42_34_51/.05)]"
            >
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Where did you leave off? What should future you know?"
                className="w-full resize-none bg-transparent font-semibold outline-none placeholder:text-ink-3"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[14px] font-bold text-ink-2">
                  <input type="checkbox" checked={forNext} onChange={(e) => setForNext(e.target.checked)} className="h-4 w-4 accent-[var(--color-plum)]" />
                  Show at my next session
                </label>
                <button className="btn-soft press min-h-9! px-4! text-[14px]" disabled={!note.trim()}>Save note</button>
              </div>
            </form>
            {history.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2">
                {history.map((n) => (
                  <li key={n.id} className="rounded-2xl border border-line px-3.5 py-2.5">
                    <p className="text-[12.5px] font-bold text-ink-3">{ago(n.at)}{n.next && ' · was a next-session note'}</p>
                    <p className="font-semibold text-ink-2">{n.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="text-[14px] font-bold text-ink-3">
            {t.focused > 0 ? `${t.focused} focused min on this so far, ${t.focused} puzzle pieces.` : 'No focus time on this yet.'}
          </p>
        </div>

        {/* actions */}
        <div className="flex items-center gap-2 border-t border-line bg-white px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:px-8 lg:py-4">
          <button className="pw-glass-btn press flex-1 justify-center pl-[7px]!" onClick={() => (startFocus(t.id), onClose(), setTimeout(() => go('focus'), 0))}>
            <span className="pw-glass-plus" aria-hidden>
              <Play size={15} fill="currentColor" className="translate-x-px" />
            </span>
            <span className="flex-1 pr-7 text-center">Focus on this</span>
          </button>
          <button
            className="press grid h-11 w-11 place-items-center rounded-full text-ink-3 hover:bg-rose hover:text-rose-fg"
            aria-label="Delete task"
            onClick={() => {
              if (confirm(`Delete "${t.title}"? Its subtasks and notes go with it.`)) {
                removeTask(t.id)
                onClose()
              }
            }}
          >
            <Trash2 size={19} />
          </button>
        </div>
      </motion.div>
    </div>
  )
}
