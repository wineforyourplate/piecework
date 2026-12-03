import { useEffect, useState } from 'react'
import { MASCOT } from './quests'

// A coach mark: everything dims except one real part of the app, with a line
// from Arch next to it. It never blocks: taps go through to the app.

type Rect = { x: number; y: number; w: number; h: number }

export function Spotlight({
  find,
  children,
  pad = 8,
  radius = 18,
  onMissing,
}: {
  /** returns the element to light up; asked again every frame, so it can appear late */
  find: () => Element | null | undefined
  children: React.ReactNode
  pad?: number
  radius?: number
  onMissing?: () => void
}) {
  const [r, setR] = useState<Rect | null>(null)
  useEffect(() => {
    let raf = 0
    let misses = 0
    let prev = ''
    const tick = () => {
      const el = find()
      if (el) {
        misses = 0
        const b = el.getBoundingClientRect()
        const next = { x: b.left - pad, y: b.top - pad, w: b.width + pad * 2, h: b.height + pad * 2 }
        const key = `${Math.round(next.x)},${Math.round(next.y)},${Math.round(next.w)},${Math.round(next.h)}`
        if (key !== prev) ((prev = key), setR(next))
      } else if (++misses === 180 && onMissing) onMissing()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [find, pad, onMissing])

  if (!r) return null
  const vw = window.innerWidth
  const vh = window.innerHeight
  // the tip goes where it covers none of the lit part: below, else above, else at the top edge
  const room = 160
  const where = vh - (r.y + r.h) >= room + 14 ? 'below' : r.y >= room + 14 ? 'above' : 'top'
  const width = Math.min(320, vw - 32)
  const left = Math.max(16, Math.min(vw - width - 16, r.x + r.w / 2 - width / 2))
  const pos = where === 'below' ? { left, top: r.y + r.h + 14, width } : where === 'above' ? { left, bottom: vh - r.y + 14, width } : { left, top: 16, width }
  return (
    <div className="pw-tour-spot-layer" aria-live="polite">
      <div className="pw-tour-spot" style={{ left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: radius }} />
      <div
        className="pw-tour-tip pop"
        style={pos}
        role="dialog"
        aria-label="Tip from Arch"
      >
        <img src={MASCOT} alt="" width={40} height={40} referrerPolicy="no-referrer" className="h-10 w-10 flex-none object-contain" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
