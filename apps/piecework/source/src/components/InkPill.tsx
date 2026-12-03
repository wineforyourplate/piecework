import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { animate, motion, useMotionValue, useTransform, useVelocity } from 'motion/react'
import { cx } from '@/lib/ui'

/** The selected-day marker, as a drop of dark liquid glass.
 *
 *  It lives once in the row (not inside each day), so it can travel: the edge
 *  facing the new day leaves first and the other edge catches up, so the drop
 *  stretches across the gap, pulls itself together and wobbles to rest. It
 *  flattens a little while it moves. Mark each choice with `data-pick={key}`;
 *  the row must be `relative`, and the labels `relative` so they sit on top. */
export function LiquidPill({ row, pick, className, look = 'lens' }: { row: RefObject<HTMLElement | null>; pick: string | null; className?: string; look?: 'lens' | 'soft' | 'light' }) {
  const left = useMotionValue(0)
  const right = useMotionValue(0)
  const width = useTransform(() => right.get() - left.get())
  const speed = useVelocity(left)
  const scaleY = useTransform(speed, [-2400, 0, 2400], [0.84, 1, 0.84], { clamp: true })
  const [box, setBox] = useState<{ top: number; height: number } | null>(null)
  const placed = useRef(false)
  const current = useRef(pick)
  current.current = pick

  const measure = (jump: boolean) => {
    const host = row.current
    const key = current.current
    const el = key ? host?.querySelector<HTMLElement>(`[data-pick="${key}"]`) : null
    if (!host || !el) {
      setBox(null)
      placed.current = false
      return
    }
    // layout offsets, not screen rects, so zoom and transforms can't skew them
    let L = 0
    let T = 0
    for (let n: HTMLElement | null = el; n && n !== host; n = n.offsetParent as HTMLElement | null) {
      L += n.offsetLeft
      T += n.offsetTop
    }
    const R = L + el.offsetWidth
    setBox({ top: T, height: el.offsetHeight })
    if (jump || !placed.current) {
      left.jump(L)
      right.jump(R)
      placed.current = true
      return
    }
    const goingRight = L > left.get()
    const lead = { type: 'spring' as const, stiffness: 560, damping: 30, mass: 0.8 }
    const trail = { type: 'spring' as const, stiffness: 230, damping: 19, mass: 0.9, delay: 0.03 }
    animate(left, L, goingRight ? trail : lead)
    animate(right, R, goingRight ? lead : trail)
  }

  // On the first render the row's ref is attached only after this child's layout
  // effect runs, so measure again in a microtask once it's there.
  useLayoutEffect(() => {
    if (row.current) measure(false)
    else queueMicrotask(() => measure(true))
  }, [pick]) // eslint-disable-line react-hooks/exhaustive-deps
  // re-place (without animating) when the row itself changes size; observing
  // once matters, because a fresh observer fires at once and would cut the move short
  useEffect(() => {
    const host = row.current
    if (!host) return
    let first = true
    const ro = new ResizeObserver(() => (first ? (first = false) : measure(true)))
    ro.observe(host)
    return () => ro.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!box) return null
  return (
    <motion.span
      className={cx(look === 'light' ? 'pw-pill-light' : look === 'soft' ? 'pw-ink-soft' : 'pw-ink-glass', 'pointer-events-none absolute', className)}
      style={{ left, width, top: box.top, height: box.height, scaleY }}
      aria-hidden
    />
  )
}
