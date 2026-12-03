import { useSyncExternalStore } from 'react'

interface Toast { id: number; text: string; emoji?: string; action?: { label: string; run: () => void } }
let list: Toast[] = []
const subs = new Set<() => void>()
let n = 0
const emit = () => subs.forEach((f) => f())

export function toast(text: string, opts: { emoji?: string; action?: Toast['action']; ms?: number } = {}) {
  const t = { id: ++n, text, emoji: opts.emoji, action: opts.action }
  list = [...list.slice(-2), t]
  emit()
  setTimeout(() => {
    list = list.filter((x) => x.id !== t.id)
    emit()
  }, opts.ms ?? 3200)
}

export function Toasts() {
  const items = useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => list)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="pw-toast pop pointer-events-auto flex items-center gap-3 rounded-full bg-ink py-2.5 pl-4 pr-2.5 text-[15px] font-bold text-white shadow-xl">
          {t.emoji && <span aria-hidden>{t.emoji}</span>}
          <span>{t.text}</span>
          {t.action ? (
            <button className="rounded-full bg-white/15 px-3 py-1 text-[14px] hover:bg-white/25" onClick={t.action.run}>
              {t.action.label}
            </button>
          ) : (
            <span className="w-1.5" />
          )}
        </div>
      ))}
    </div>
  )
}
