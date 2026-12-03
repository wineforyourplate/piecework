import { useState } from 'react'
import { Check, ChevronDown, Play, Plus, StickyNote } from 'lucide-react'
import { addDays, addSubtask, addTask, isoDay, toggleSubtask, toggleTask, useStore, waitingNote } from '@/lib/store'
import { clock, cx, dur, hueFgVar, hueVar } from '@/lib/ui'
import { openTask, go } from '@/lib/route'
import { startFocus } from '@/lib/timer'
import type { Task } from '@/lib/types'
import { OnIt } from '@/components/OnIt'
import { HelperTag } from '@/components/HelperTag'
import { LiquidNavbar } from '@/components/ui/liquid-glass-navbar'
import { TodoDoc } from './TodoDoc'

function Row({ t }: { t: Task }) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState('')
  const note = waitingNote(t)
  const done = t.subtasks.filter((s) => s.done).length
  return (
    <li className={cx('card overflow-hidden', t.done && 'opacity-60')}>
      <div className="flex items-center gap-3 p-3">
        <button
          onClick={() => toggleTask(t.id)}
          aria-label={t.done ? `Mark ${t.title} not done` : `Mark ${t.title} done`}
          className={cx('press relative grid h-8 w-8 shrink-0 place-items-center rounded-full border-2', t.done ? 'pw-ink-glass border-transparent' : 'border-line-2')}
        >
          {t.done && <Check size={16} strokeWidth={3.5} />}
        </button>
        <button onClick={() => openTask(t.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[21px]" style={{ background: hueVar(t.hue) }} aria-hidden>
            {t.emoji}
          </span>
          <span className="min-w-0">
            <span className={cx('block truncate text-[16px] font-extrabold', t.done && 'line-through')}>{t.title}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[13px] font-bold text-ink-3">
              {t.doing && <OnIt />}
              <span>{t.start !== null ? clock(t.start) : t.day ? 'anytime' : 'someday'}</span>
              <span>· {dur(t.minutes)}</span>
              {t.subtasks.length > 0 && (
                <span style={{ color: hueFgVar(t.hue) }}>
                  · {done}/{t.subtasks.length} subtasks
                </span>
              )}
              <HelperTag task={t} />
              {note && (
                <span className="inline-flex items-center gap-1 rounded-full bg-butter px-2 text-butter-fg">
                  <StickyNote size={12} /> note
                </span>
              )}
            </span>
          </span>
        </button>
        {!t.done && (
          <button onClick={() => (startFocus(t.id), go('focus'))} aria-label={`Focus on ${t.title}`} className="press hidden h-10 w-10 place-items-center rounded-full bg-sunk sm:grid">
            <Play size={16} fill="currentColor" />
          </button>
        )}
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Hide subtasks' : 'Show subtasks'}
          className="press grid h-10 w-10 place-items-center rounded-full hover:bg-sunk"
        >
          <ChevronDown size={20} className={cx('transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      {t.subtasks.length > 0 && !open && (
        <div className="flex gap-1 px-4 pb-3" aria-hidden>
          {t.subtasks.map((s) => (
            <span key={s.id} className="h-1.5 flex-1 rounded-full" style={{ background: s.done ? hueFgVar(t.hue) : hueVar(t.hue) }} />
          ))}
        </div>
      )}
      {open && (
        <div className="border-t border-line bg-paper/60 px-4 py-3">
          <ul className="flex flex-col gap-1">
            {t.subtasks.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-sunk">
                  <input type="checkbox" checked={s.done} onChange={() => toggleSubtask(t.id, s.id)} className="h-5 w-5 accent-[var(--color-ink)]" />
                  <span className={cx('font-semibold', s.done && 'text-ink-3 line-through')}>{s.title}</span>
                </label>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (step.trim()) addSubtask(t.id, step.trim())
              setStep('')
            }}
          >
            <input value={step} onChange={(e) => setStep(e.target.value)} placeholder="+ Add a subtask" className="mt-1 w-full rounded-xl bg-transparent px-1 py-1.5 font-semibold outline-none placeholder:text-ink-3" />
          </form>
          {note && (
            <p className="mt-2 flex gap-2 rounded-xl bg-butter px-3 py-2 text-[14px] font-semibold">
              <StickyNote size={15} className="mt-0.5 shrink-0 text-butter-fg" /> {note.text}
            </p>
          )}
        </div>
      )}
    </li>
  )
}

type View = 'doc' | 'cards'

/** The To-do tab: the same tasks as a document you type into (Doc) or as cards (Cards) */
export function Todo() {
  const [view, setView] = useState<View>(() => {
    try { return localStorage.getItem('piecework.todoView') === 'cards' ? 'cards' : 'doc' } catch { return 'doc' }
  })
  const pick = (v: View) => {
    setView(v)
    try { localStorage.setItem('piecework.todoView', v) } catch { /* ignore */ }
  }
  return (
    <div className={cx('mx-auto px-4 pt-6 sm:px-6 lg:pt-10', view === 'doc' ? 'max-w-[1200px]' : 'max-w-3xl')}>
      <header className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-[30px] font-black tracking-tight sm:text-[36px]">To-do</h1>
        <LiquidNavbar
          className="pw-nav"
          compact={false}
          items={[{ label: 'Doc' }, { label: 'Cards' }]}
          active={view === 'doc' ? 0 : 1}
          onChange={(i) => pick(i === 0 ? 'doc' : 'cards')}
        />
      </header>
      {view === 'doc' ? <TodoDoc /> : <TodoCards />}
    </div>
  )
}

function TodoCards() {
  const tasks = useStore((s) => s.tasks)
  const [title, setTitle] = useState('')
  const [showDone, setShowDone] = useState(false)
  const today = isoDay()
  const tomorrow = addDays(today, 1)
  const open = tasks.filter((t) => !t.done)
  const sort = (a: Task, b: Task) => Number(b.doing) - Number(a.doing) || (a.start ?? 9999) - (b.start ?? 9999)
  const groups: [string, Task[]][] = [
    ['Overdue', open.filter((t) => t.day && t.day < today).sort(sort)],
    ['Today', open.filter((t) => t.day === today).sort(sort)],
    ['Tomorrow', open.filter((t) => t.day === tomorrow).sort(sort)],
    ['Later', open.filter((t) => t.day && t.day > tomorrow).sort((a, b) => a.day!.localeCompare(b.day!))],
    ['Someday', open.filter((t) => !t.day).sort(sort)],
  ]
  const done = tasks.filter((t) => t.done)

  return (
    <div>
      <p className="mb-5 text-[15px] font-semibold text-ink-2">Everything, with its subtasks. Give a task a time to put it on your day.</p>

      <form
        className="card mb-7 flex items-center gap-2 p-2 pl-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          addTask({ title: title.trim(), day: today, start: null })
          setTitle('')
        }}
      >
        <Plus size={20} className="text-ink-3" strokeWidth={3} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task for today" className="min-w-0 flex-1 bg-transparent py-2 text-[16px] font-bold outline-none placeholder:text-ink-3" aria-label="New task" />
        <button className="btn-primary press min-h-10! px-4!" disabled={!title.trim()}>Add</button>
      </form>

      {groups.map(([label, list]) =>
        list.length === 0 ? null : (
          <section key={label} className="mb-7">
            <h2 className={cx('mb-2.5 text-[14px] font-black uppercase tracking-wider', label === 'Overdue' ? 'text-rose-fg' : 'text-ink-3')}>
              {label} <span className="font-bold opacity-70">{list.length}</span>
            </h2>
            <ul className="flex flex-col gap-2.5">
              {list.map((t) => (
                <Row key={t.id} t={t} />
              ))}
            </ul>
          </section>
        ),
      )}
      {open.length === 0 && (
        <div className="card grid place-items-center gap-2 px-6 py-14 text-center">
          <span className="text-4xl" aria-hidden>🎈</span>
          <p className="text-[18px] font-extrabold">All clear</p>
          <p className="text-ink-2">Add something above, or enjoy it.</p>
        </div>
      )}
      {done.length > 0 && (
        <section className="mb-7">
          <button onClick={() => setShowDone((s) => !s)} className="press mb-2.5 flex items-center gap-1 text-[14px] font-black uppercase tracking-wider text-ink-3" aria-expanded={showDone}>
            Done <span className="font-bold opacity-70">{done.length}</span>
            <ChevronDown size={16} className={cx('transition-transform', showDone && 'rotate-180')} />
          </button>
          {showDone && (
            <ul className="flex flex-col gap-2.5">
              {done.map((t) => (
                <Row key={t.id} t={t} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
