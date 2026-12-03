import { useEffect, useRef, useState } from 'react'
import { grid, revealOrder, type Painting } from '@/lib/paintings'
import { hash, rng } from '@/lib/jigsaw'
import type { Canvas } from '@/lib/types'

// The tiles still to come, scrambled face up beside a mystery painting. Glancing at
// them is half the fun of guessing. The tile on top is the next one to drop.

const SHOW = 30

export function Pile({ painting, canvas }: { painting: Painting; canvas: Canvas }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { cols, rows } = grid(painting, canvas)
  const left = revealOrder(painting, canvas).slice(canvas.pieces.length)
  const tw = w < 420 ? 34 : 42
  const th = tw / ((painting.aspect * rows) / cols)
  const H = 132

  return (
    <div>
      <div ref={box} className="relative overflow-hidden rounded-2xl bg-white/[.04] shadow-[inset_0_0_0_1px_rgb(255_255_255/.06)]" style={{ height: H }} aria-hidden>
        {w > 0 &&
          left
            .slice(0, SHOW)
            .reverse()
            .map((i, k, arr) => {
              const r = rng(hash(`${canvas.id}:${i}`))
              const x = 10 + r() * (w - tw - 20)
              const y = 8 + r() * (H - th - 16)
              const rot = r() * 70 - 35
              const top = k === arr.length - 1
              return (
                <span
                  key={i}
                  className={top ? 'pw-pile-top' : undefined}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: y,
                    width: tw,
                    height: th,
                    transform: `rotate(${rot.toFixed(1)}deg)`,
                    borderRadius: 3,
                    backgroundImage: `url("${painting.src}")`,
                    backgroundSize: `${tw * cols}px ${th * rows}px`,
                    backgroundPosition: `${-(i % cols) * tw}px ${-Math.floor(i / cols) * th}px`,
                    boxShadow: '0 6px 12px -6px rgb(0 0 0 / .8), inset 0 0 0 1px rgb(255 255 255 / .16)',
                  }}
                />
              )
            })}
      </div>
      <p className="mt-1.5 text-center text-[12.5px] font-bold text-white/45">
        {left.length} tiles in the pile · one drops in for every focused minute
      </p>
    </div>
  )
}
