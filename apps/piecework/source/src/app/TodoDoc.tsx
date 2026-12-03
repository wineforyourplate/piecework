import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Check, ChevronRight, Maximize2, Play, StickyNote } from 'lucide-react'
import {
  addDays, addTask, canDemote, demoteTask, get, insertSubtask, insertSubtasks, isoDay, patchSubtask, patchTask,
  promoteSubtask, rankAll, rankOf, removeSubtask, removeTask, toggleSubtask, toggleTask, useStore, waitingNote,
} from '@/lib/store'
import { clock, cx, dur } from '@/lib/ui'
import { go, openTask } from '@/lib/route'
import { startFocus } from '@/lib/timer'
import { toast } from '@/components/Toasts'
import { OnIt } from '@/components/OnIt'
import { HelperTag } from '@/components/HelperTag'
import type { Subtask, Task } from '@/lib/types'

// The To-do list as a document. Sections are H2s, tasks are H3s with a checkbox,
// subtasks are a checklist under them. You edit it like text:
//   Enter            new subtask (from a task: its first subtask; from a subtask: the next one)
//   Enter on empty   that line becomes a task of its own (so Enter twice = a new task)
//   Tab / Shift+Tab  indent a task into the one above / out-dent a subtask into a task
//   Backspace        on an empty line removes it
//   ⌘/Ctrl+Enter     check it off
// Pasting several lines makes several items.

type At = 'start' | 'end' | number
type Sec = { id: string; label: string; tasks: Task[]; warn?: boolean; addDay?: string | null; addLabel?: string }
type Line =
  | { key: string; kind: 'task'; task: Task; sec: Sec }
  | { key: string; kind: 'sub'; task: Task; sub: Subtask; i: number; sec: Sec }
  | { key: string; kind: 'add'; sec: Sec }

// ---------- caret helpers ----------
function caretOf(el: HTMLElement) {
  const sel = getSelection()
  if (!sel || !sel.rangeCount) return { start: 0, end: 0 }
  const r = sel.getRangeAt(0)
  if (!el.contains(r.startContainer)) return { start: 0, end: 0 }
  const pre = document.createRange()
  pre.selectNodeContents(el)
  pre.setEnd(r.startContainer, r.startOffset)
  const start = pre.toString().length
  pre.setEnd(r.endContainer, r.endOffset)
  return { start, end: pre.toString().length }
}

function placeCaret(el: HTMLElement, at: At) {
  const sel = getSelection()
  if (!sel) return
  el.normalize()
  const r = document.createRange()
  const node = el.firstChild
  if (!node || node.nodeType !== Node.TEXT_NODE) {
    r.selectNodeContents(el)
    r.collapse(at === 'start' || at === 0)
  } else {
    const len = node.textContent!.length
    r.setStart(node, at === 'start' ? 0 : at === 'end' ? len : Math.min(at, len))
    r.collapse(true)
  }
  sel.removeAllRanges()
  sel.addRange(r)
}

/** Is the caret on the first (dir -1) or last (dir 1) visual line of the element? */
function onEdge(el: HTMLElement, dir: -1 | 1) {
  const sel = getSelection()
  if (!sel || !sel.rangeCount) return true
  const r = sel.getRangeAt(0).cloneRange()
  r.collapse(dir < 0)
  const rect = r.getClientRects()[0]
  if (!rect) return true
  const box = el.getBoundingClientRect()
  const lh = parseFloat(getComputedStyle(el).lineHeight) || 22
  return dir < 0 ? rect.top - box.top < lh * 0.7 : box.bottom - rect.bottom < lh * 0.7
}

/** The caret position under a point, if it falls inside `el` */
function caretAt(el: HTMLElement, x: number, y: number): number | null {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null }
  let node: Node | null = null
  let offset = 0
  const p = d.caretPositionFromPoint?.(x, y)
  if (p) ((node = p.offsetNode), (offset = p.offset))
  else {
    const r = document.caretRangeFromPoint?.(x, y)
    if (r) ((node = r.startContainer), (offset = r.startOffset))
  }
  if (!node || !el.contains(node)) return null
  const pre = document.createRange()
  pre.selectNodeContents(el)
  pre.setEnd(node, offset)
  return pre.toString().length
}

const cleanLine = (s: string) => s.replace(/^\s*([-*•–]|\d+[.)]|\[[ xX]?\])\s+/, '').trim()

// ---------- one editable line ----------
function Editable({
  value, label, ph, phAlways, className, elRef, onText, onKey, onPaste, onLeave,
}: {
  value: string
  label: string
  ph: string
  phAlways?: boolean
  className?: string
  elRef: (el: HTMLElement | null) => void
  onText: (s: string) => void
  onKey: (e: KeyboardEvent<HTMLElement>) => void
  onPaste?: (e: ClipboardEvent<HTMLElement>) => void
  onLeave?: () => void
}) {
  const ref = useRef<HTMLElement | null>(null)
  // The text lives in the DOM while you type; outside edits (the sheet, the
  // assistant) are copied in only when you're not in this line.
  useLayoutEffect(() => {
    const el = ref.current
    if (el && document.activeElement !== el && el.textContent !== value) el.textContent = value
  })
  return (
    <span
      ref={(el) => {
        ref.current = el
        elRef(el)
      }}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      data-ph={ph}
      spellCheck
      className={cx('pw-doc-line', phAlways && 'pw-ph-always', className)}
      onInput={(e) => {
        const el = e.currentTarget
        if (!el.textContent) el.innerHTML = ''
        onText(el.textContent || '')
      }}
      onKeyDown={onKey}
      onPaste={onPaste}
      onBlur={(e) => {
        const el = e.currentTarget
        if (!onLeave) return
        // only when you clicked elsewhere in the app, not when the window lost focus
        setTimeout(() => {
          if (document.hasFocus() && document.activeElement !== el) onLeave()
        }, 0)
      }}
    />
  )
}

function Box({ on, small, label, onClick }: { on: boolean; small?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      className={cx(
        'press grid shrink-0 place-items-center border-2 transition-colors',
        small ? 'h-[18px] w-[18px] rounded-[6px]' : 'h-[22px] w-[22px] rounded-[7px]',
        on ? 'border-ink bg-ink text-white' : 'border-line-2 bg-white hover:border-ink-3',
      )}
    >
      {on && <Check size={small ? 12 : 14} strokeWidth={3.5} />}
    </button>
  )
}

// ---------- folding, remembered on this device ----------
function useFolds(key: string, init: string[] = []) {
  const [set, setSet] = useState<Set<string>>(() => {
    try {
      const v = localStorage.getItem(key)
      return new Set(v ? (JSON.parse(v) as string[]) : init)
    } catch {
      return new Set(init)
    }
  })
  const flip = (id: string, to?: boolean) =>
    setSet((s) => {
      const n = new Set(s)
      if (to ?? !n.has(id)) n.add(id)
      else n.delete(id)
      try { localStorage.setItem(key, JSON.stringify([...n])) } catch { /* ignore */ }
      return n
    })
  return [set, flip] as const
}

export function TodoDoc() {
  const tasks = useStore((s) => s.tasks)
  const [foldSec, flipSec] = useFolds('piecework.doc.sections', ['done'])
  const [foldTask, flipTask] = useFolds('piecework.doc.tasks')
  // tasks you check off here stay where they are until you leave the page,
  // so the line you just ticked doesn't jump away under your cursor
  const [kept, setKept] = useState<Set<string>>(() => new Set())
  const els = useRef(new Map<string, HTMLElement>())
  useEffect(rankAll, [tasks.length > 0])
  const want = useRef<{ key: string; at: At } | null>(null)

  const today = isoDay()
  const tomorrow = addDays(today, 1)
  const byRank = (a: Task, b: Task) => rankOf(a) - rankOf(b) || a.id.localeCompare(b.id)
  const live = tasks.filter((t) => !t.done || kept.has(t.id))
  const secs: Sec[] = [
    { id: 'overdue', label: 'Overdue', warn: true, tasks: live.filter((t) => t.day && t.day < today) },
    { id: 'today', label: 'Today', addDay: today, addLabel: 'Add a task for today', tasks: live.filter((t) => t.day === today) },
    { id: 'tomorrow', label: 'Tomorrow', addDay: tomorrow, addLabel: 'Add a task for tomorrow', tasks: live.filter((t) => t.day === tomorrow) },
    { id: 'later', label: 'Later', tasks: live.filter((t) => t.day && t.day > tomorrow) },
    { id: 'someday', label: 'Someday', addDay: null, addLabel: 'Add a task for someday', tasks: live.filter((t) => !t.day) },
    { id: 'done', label: 'Done', tasks: tasks.filter((t) => t.done && !kept.has(t.id)) },
  ]
    .map((s) => ({ ...s, tasks: [...s.tasks].sort(byRank) }))
    .filter((s) => s.tasks.length > 0 || s.addDay !== undefined)

  // every line you can type in, top to bottom, for the arrow keys
  const lines: Line[] = []
  for (const sec of secs) {
    if (foldSec.has(sec.id)) continue
    for (const task of sec.tasks) {
      lines.push({ key: `t:${task.id}`, kind: 'task', task, sec })
      if (!foldTask.has(task.id)) task.subtasks.forEach((sub, i) => lines.push({ key: `s:${task.id}:${sub.id}`, kind: 'sub', task, sub, i, sec }))
    }
    if (sec.addDay !== undefined) lines.push({ key: `a:${sec.id}`, kind: 'add', sec })
  }

  useLayoutEffect(() => {
    const w = want.current
    if (!w) return
    const el = els.current.get(w.key)
    if (!el) return
    want.current = null
    el.focus()
    placeCaret(el, w.at)
  })

  const reg = (key: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(key, el)
    else els.current.delete(key)
  }
  /** focus a line after the store change lands (or now, if it's already there) */
  const focusLine = (key: string, at: At) => {
    want.current = { key, at }
    const el = els.current.get(key)
    if (el && document.activeElement !== el) {
      want.current = null
      el.focus()
      placeCaret(el, at)
    }
  }
  const later = (key: string, at: At) => (want.current = { key, at })

  const rankAfter = (sec: Sec, id: string) => {
    const i = sec.tasks.findIndex((t) => t.id === id)
    const a = rankOf(sec.tasks[i])
    const b = sec.tasks[i + 1] ? rankOf(sec.tasks[i + 1]) : null
    return b === null ? Math.max(a + 60000, Date.now()) : (a + b) / 2
  }
  const rankEnd = (sec: Sec) => Math.max(Date.now(), ...sec.tasks.map((t) => rankOf(t) + 60000))

  const check = (task: Task) => {
    if (!task.done) setKept((k) => new Set(k).add(task.id))
    toggleTask(task.id)
  }

  function onKey(line: Line, e: KeyboardEvent<HTMLElement>) {
    if (e.nativeEvent.isComposing) return
    const el = e.currentTarget
    const text = el.textContent || ''
    const { start, end } = caretOf(el)
    const idx = lines.findIndex((l) => l.key === line.key)
    const prev = lines[idx - 1]
    const next = lines[idx + 1]

    if (e.key === 'Escape') return el.blur()

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      if (line.kind === 'task') check(line.task)
      if (line.kind === 'sub') toggleSubtask(line.task.id, line.sub.id)
      return
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const before = text.slice(0, start)
      const after = text.slice(end)
      if (line.kind === 'add') return
      if (line.kind === 'task') {
        const t = line.task
        if (after || before !== text) {
          el.textContent = before
          patchTask(t.id, { title: before })
        }
        if (foldTask.has(t.id) && t.subtasks.length) {
          // folded: its subtasks are hidden, so Enter starts the next task instead
          const id = addTask({ title: after, day: t.day, start: null, hue: t.hue, rank: rankAfter(line.sec, t.id) }).id
          return later(`t:${id}`, 'start')
        }
        const sid = insertSubtask(t.id, 0, after)
        return later(`s:${t.id}:${sid}`, 'start')
      }
      // a subtask
      const { task: t, sub, i } = line
      if (!text.trim()) {
        // Enter on an empty subtask: it becomes a task under this one's parent
        const id = promoteSubtask(t.id, sub.id, rankAfter(line.sec, t.id))
        if (id) later(`t:${id}`, 'start')
        return
      }
      el.textContent = before
      patchSubtask(t.id, sub.id, { title: before })
      const sid = insertSubtask(t.id, i + 1, after)
      return later(`s:${t.id}:${sid}`, 'start')
    }

    if (e.key === 'Tab') {
      e.preventDefault()
      if (line.kind === 'sub' && e.shiftKey) {
        const id = promoteSubtask(line.task.id, line.sub.id, rankAfter(line.sec, line.task.id))
        if (id) later(`t:${id}`, start)
      }
      if (line.kind === 'task' && !e.shiftKey) {
        const i = line.sec.tasks.findIndex((t) => t.id === line.task.id)
        const above = line.sec.tasks[i - 1]
        if (!above) return
        if (!canDemote(line.task)) {
          toast('This one has a time, notes or focus on it, so it stays a task', { emoji: '📌' })
          return
        }
        flipTask(above.id, false)
        const sid = demoteTask(line.task.id, above.id)
        if (sid) later(`s:${above.id}:${sid}`, start)
      }
      return
    }

    if (e.key === 'Backspace' && start === 0 && end === 0) {
      if (line.kind === 'add' || !prev || prev.kind === 'add') {
        if (line.kind === 'sub' && !text) {
          e.preventDefault()
          removeSubtask(line.task.id, line.sub.id)
          later(`t:${line.task.id}`, 'end')
        }
        return
      }
      if (line.kind === 'sub') {
        e.preventDefault()
        if (!text) {
          removeSubtask(line.task.id, line.sub.id)
          return later(prev.key, 'end')
        }
        // join this subtask onto the one above it
        if (prev.kind === 'sub' && prev.task.id === line.task.id) {
          const at = prev.sub.title.length
          patchSubtask(line.task.id, prev.sub.id, { title: prev.sub.title + text })
          const pel = els.current.get(prev.key)
          if (pel) pel.textContent = prev.sub.title + text
          removeSubtask(line.task.id, line.sub.id)
          return later(prev.key, at)
        }
        return
      }
      if (line.kind === 'task' && !text && line.task.subtasks.length === 0 && canDemote(line.task)) {
        e.preventDefault()
        removeTask(line.task.id)
        return later(prev.key, 'end')
      }
      return
    }

    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.metaKey) {
      const dir = e.key === 'ArrowUp' ? -1 : 1
      const to = dir < 0 ? prev : next
      if (!to || !onEdge(el, dir)) return
      e.preventDefault()
      focusLine(to.key, dir < 0 ? 'end' : 'start')
    }
  }

  function onText(line: Line, s: string) {
    if (line.kind === 'task') patchTask(line.task.id, { title: s })
    if (line.kind === 'sub') patchSubtask(line.task.id, line.sub.id, { title: s })
    if (line.kind === 'add' && s.trim()) {
      // typing into the empty line at the end of a section makes the task right away
      const el = els.current.get(line.key)
      if (el) el.innerHTML = ''
      const id = addTask({ title: s, day: line.sec.addDay ?? null, start: null, rank: rankEnd(line.sec) }).id
      later(`t:${id}`, 'end')
    }
  }

  function onPaste(line: Line, e: ClipboardEvent<HTMLElement>) {
    const raw = e.clipboardData.getData('text/plain')
    if (!raw.includes('\n')) return
    const items = raw.split(/\r?\n/).map(cleanLine).filter(Boolean)
    if (!items.length) return
    e.preventDefault()
    const el = e.currentTarget
    const text = el.textContent || ''
    const { start, end } = caretOf(el)
    const before = text.slice(0, start)
    const after = text.slice(end)
    if (line.kind === 'add') {
      // a pasted list at the end of a section: one task per line
      let r = rankEnd(line.sec)
      let last = ''
      for (const title of items) last = addTask({ title, day: line.sec.addDay ?? null, start: null, rank: r++ }).id
      return later(`t:${last}`, 'end')
    }
    const [first, ...rest] = items
    if (!rest.length) return
    rest[rest.length - 1] += after
    if (line.kind === 'task') {
      el.textContent = before + first
      patchTask(line.task.id, { title: before + first })
      flipTask(line.task.id, false)
      const ids = insertSubtasks(line.task.id, 0, rest)
      return later(`s:${line.task.id}:${ids[ids.length - 1]}`, 'end')
    }
    el.textContent = before + first
    patchSubtask(line.task.id, line.sub.id, { title: before + first })
    const ids = insertSubtasks(line.task.id, line.i + 1, rest)
    later(`s:${line.task.id}:${ids[ids.length - 1]}`, 'end')
  }

  /** Leaving a line you never typed in removes it, so empty rows don't pile up */
  function onLeave(line: Line) {
    if (line.kind === 'add') return
    const t = get().tasks.find((x) => x.id === line.task.id)
    if (!t) return
    if (line.kind === 'task' && !t.title.trim() && !t.subtasks.length && canDemote(t)) removeTask(t.id)
    if (line.kind === 'sub') {
      const sub = t.subtasks.find((x) => x.id === line.sub.id)
      if (sub && !sub.title.trim()) removeSubtask(t.id, sub.id)
    }
  }

  const lineProps = (line: Line) => ({
    elRef: reg(line.key),
    onText: (s: string) => onText(line, s),
    onKey: (e: KeyboardEvent<HTMLElement>) => onKey(line, e),
    onPaste: (e: ClipboardEvent<HTMLElement>) => onPaste(line, e),
    onLeave: line.kind === 'add' ? undefined : () => onLeave(line),
  })

  return (
    <article
      className="pw-doc px-4 pb-14 pt-7 sm:px-12 sm:pt-10 lg:px-16"
      onMouseDown={(e) => {
        // Like a document: a click anywhere on the page, beside a line, between lines or
        // below the last one, puts the caret in the nearest line instead of nowhere.
        if (e.button !== 0 || (e.target as HTMLElement).closest('.pw-doc-line, button, a, input, textarea')) return
        let best: HTMLElement | null = null
        let bestD = Infinity
        for (const el of els.current.values()) {
          const r = el.getBoundingClientRect()
          if (!r.height) continue
          const d = e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0
          if (d < bestD || (d === bestD && d === 0)) ((bestD = d), (best = el))
          if (d === 0) break
        }
        if (!best) return
        e.preventDefault()
        const r = best.getBoundingClientRect()
        const y = Math.min(Math.max(e.clientY, r.top + 2), r.bottom - 2)
        const x = Math.min(Math.max(e.clientX, r.left + 1), r.right - 1)
        const at = e.clientX < r.left ? 'start' : (caretAt(best, x, y) ?? 'end')
        best.focus()
        placeCaret(best, at)
      }}
    >
      <p className="mb-6 hidden text-[13px] font-semibold text-ink-3 sm:block">
        <kbd>Enter</kbd> adds a subtask · <kbd>Enter</kbd> on an empty one makes it a task · <kbd>Tab</kbd> <kbd>⇧Tab</kbd> to indent ·{' '}
        <kbd>⌘ Enter</kbd> checks it off
      </p>

      {secs.map((sec) => {
        const folded = foldSec.has(sec.id)
        return (
          <section key={sec.id} className="mb-8 last:mb-0">
            <h2 className="group -ml-1 mb-2 flex items-center">
              <button
                type="button"
                onClick={() => flipSec(sec.id)}
                aria-expanded={!folded}
                className={cx('press flex items-center gap-1.5 rounded-lg py-0.5 pl-0.5 pr-2 text-left text-[22px] font-black tracking-tight hover:bg-sunk', sec.warn && 'text-rose-fg')}
              >
                <ChevronRight size={20} strokeWidth={3} className={cx('text-ink-3 transition-transform', !folded && 'rotate-90')} />
                {sec.label}
                <span className="text-[15px] font-bold text-ink-3">{sec.tasks.length || ''}</span>
              </button>
            </h2>

            {!folded && (
              <div className="flex flex-col">
                {sec.tasks.map((task) => {
                  const tf = foldTask.has(task.id)
                  const note = waitingNote(task)
                  const tLine = lines.find((l) => l.key === `t:${task.id}`)!
                  const doneSubs = task.subtasks.filter((x) => x.done).length
                  return (
                    <div key={task.id} className="pw-doc-task group/t relative mt-1.5">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => flipTask(task.id)}
                          aria-label={tf ? `Show subtasks of ${task.title}` : `Hide subtasks of ${task.title}`}
                          aria-expanded={!tf}
                          tabIndex={task.subtasks.length ? 0 : -1}
                          className={cx(
                            'press mt-[5px] grid h-6 w-5 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-sunk',
                            !task.subtasks.length && 'invisible',
                          )}
                        >
                          <ChevronRight size={16} strokeWidth={3} className={cx('transition-transform', !tf && 'rotate-90')} />
                        </button>
                        <span className="mt-[6px]">
                          <Box on={task.done} label={task.done ? `Mark ${task.title} not done` : `Mark ${task.title} done`} onClick={() => check(task)} />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 py-[3px]">
                          <h3 className={cx('min-w-0 text-[18px] font-extrabold leading-[28px]', task.done && 'text-ink-3 line-through')}>
                            <span className="mr-2 inline-block select-none" aria-hidden>{task.emoji}</span>
                            <Editable value={task.title} label="Task" ph="Untitled task" phAlways {...lineProps(tLine)} />
                          </h3>
                          <button
                            type="button"
                            onClick={() => openTask(task.id)}
                            className="flex flex-wrap items-center gap-x-1.5 text-[13px] font-bold text-ink-3 hover:text-ink-2"
                            aria-label={`Open ${task.title}`}
                          >
                            {task.doing && <OnIt />}
                            {task.start !== null && <span>{clock(task.start)}</span>}
                            <span>{dur(task.minutes)}</span>
                            {task.subtasks.length > 0 && tf && <span>· {doneSubs}/{task.subtasks.length}</span>}
                            <HelperTag task={task} />
                            {note && <StickyNote size={13} className="text-butter-fg" />}
                          </button>
                        </div>
                        <div className="mt-[3px] flex shrink-0 gap-0.5 opacity-0 transition-opacity group-focus-within/t:opacity-100 group-hover/t:opacity-100 [@media(hover:none)]:hidden">
                          {!task.done && (
                            <button
                              type="button"
                              onClick={() => (startFocus(task.id), go('focus'))}
                              className="press grid h-8 w-8 place-items-center rounded-full text-ink-2 hover:bg-sunk"
                              aria-label={`Focus on ${task.title}`}
                            >
                              <Play size={14} fill="currentColor" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openTask(task.id)}
                            className="press grid h-8 w-8 place-items-center rounded-full text-ink-2 hover:bg-sunk"
                            aria-label={`Open ${task.title}`}
                          >
                            <Maximize2 size={14} />
                          </button>
                        </div>
                      </div>

                      {!tf && task.subtasks.length > 0 && (
                        <ul className="ml-[58px] mt-0.5 flex flex-col">
                          {task.subtasks.map((sub) => {
                            const sLine = lines.find((l) => l.key === `s:${task.id}:${sub.id}`)!
                            return (
                              <li key={sub.id} className="flex items-start gap-2.5 py-[3px]">
                                <span className="mt-[4px]">
                                  <Box small on={sub.done} label={sub.done ? `Mark ${sub.title} not done` : `Mark ${sub.title} done`} onClick={() => toggleSubtask(task.id, sub.id)} />
                                </span>
                                <Editable
                                  value={sub.title}
                                  label="Subtask"
                                  ph="Subtask"
                                  className={cx('min-w-0 flex-1 text-[16px] font-semibold leading-[26px]', sub.done && 'text-ink-3 line-through')}
                                  {...lineProps(sLine)}
                                />
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )
                })}

                {sec.addDay !== undefined && (
                  <div className="mt-1.5 flex items-start gap-2">
                    <span className="w-5 shrink-0" />
                    <span className="mt-[6px] h-[22px] w-[22px] shrink-0 rounded-[7px] border-2 border-dashed border-line-2" aria-hidden />
                    <Editable
                      value=""
                      label={sec.addLabel!}
                      ph={sec.addLabel!}
                      phAlways
                      className="min-w-0 flex-1 py-[3px] text-[18px] font-extrabold leading-[28px]"
                      {...lineProps(lines.find((l) => l.key === `a:${sec.id}`)!)}
                    />
                  </div>
                )}
              </div>
            )}
          </section>
        )
      })}
    </article>
  )
}
