import type { Hue, Task } from './types'

export const HUES: Hue[] = ['lav', 'peach', 'mint', 'sky', 'butter', 'rose', 'sage']

export const hueBg: Record<Hue, string> = {
  // pw-hue: the glass look gives task colour a soft top highlight (styles.css)
  lav: 'bg-lav pw-hue', peach: 'bg-peach pw-hue', mint: 'bg-mint pw-hue', sky: 'bg-sky pw-hue', butter: 'bg-butter pw-hue', rose: 'bg-rose pw-hue', sage: 'bg-sage pw-hue',
}
export const hueFg: Record<Hue, string> = {
  lav: 'text-lav-fg', peach: 'text-peach-fg', mint: 'text-mint-fg', sky: 'text-sky-fg', butter: 'text-butter-fg', rose: 'text-rose-fg', sage: 'text-sage-fg',
}
export const hueVar = (h: Hue) => `var(--color-${h})`
export const hueFgVar = (h: Hue) => `var(--color-${h}-fg)`

export const EMOJI = ['✨', '🎯', '✉️', '📚', '🧩', '☕️', '🚶', '🏋️', '🗓️', '✈️', '🌐', '🖼️', '💻', '📞', '🧘', '🍳', '🛒', '🧺', '💊', '🪴', '✍️', '🎨', '🎧', '🧠', '💡', '📦', '🧾', '🐶', '🛏️', '🚿']

export const clock = (min: number) => {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  const ap = h < 12 ? 'am' : 'pm'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${h12} ${ap}` : `${h12}:${String(m).padStart(2, '0')} ${ap}`
}

export const nowMin = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

export const dur = (min: number) => (min < 60 ? `${min} min` : min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h ${min % 60} min`)

/** focus minutes as "1 h 25 min" / "40 min" / "2 h" */
export const hm = (min: number) => (min < 60 ? `${min} min` : min % 60 === 0 ? `${min / 60} h` : `${Math.floor(min / 60)} h ${min % 60} min`)

export const subProgress = (t: Task) => (t.subtasks.length ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length}` : null)

export const ago = (iso: string) => {
  const d = new Date(iso)
  const mins = Math.round((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (sameDay) return `today, ${time}`
  const y = new Date(Date.now() - 86400000)
  if (d.toDateString() === y.toDateString()) return `yesterday, ${time}`
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + `, ${time}`
}

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
