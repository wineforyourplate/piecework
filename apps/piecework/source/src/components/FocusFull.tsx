import { useEffect, useRef, useState } from 'react'
import { Minimize2, Pause, Play, Square } from 'lucide-react'
import { Easel } from '@/components/Easel'
import { cx } from '@/lib/ui'
import type { Painting } from '@/lib/paintings'
import type { Canvas } from '@/lib/types'

// While a focus round runs: the painting fills the screen on black, and a small
// glass bar floats over its bottom edge. The countdown in it is always visible;
// pause, stop and leave-full-screen tuck away when you stop moving and come back
// on any move, tap or key.

// Dark enough to read white text over a pale painting.
const OVER_ART = 'pw-dark-glass bg-[rgb(16_12_20/.58)]!'

export function FocusFull({
  painting,
  canvas,
  revealed,
  live,
  liveProgress,
  fresh,
  display,
  paused,
  title,
  pieces,
  onPause,
  onStop,
  onExit,
}: {
  painting: Painting
  canvas?: Canvas | null
  revealed: number[]
  live: number | null
  liveProgress: number
  fresh: number | null
  display: string
  paused: boolean
  title: string
  pieces: string
  onPause: () => void
  onStop: () => void
  onExit: () => void
}) {
  const [awake, setAwake] = useState(true)
  const sleep = useRef<number | undefined>(undefined)

  const wake = () => {
    setAwake(true)
    clearTimeout(sleep.current)
    sleep.current = window.setTimeout(() => setAwake(false), 2800)
  }

  // The navbar works like the macOS Dock here: hidden, and it slides up when the
  // pointer reaches the bottom edge, on a scroll down, or a tap near the bottom.
  const dockOff = useRef<number | undefined>(undefined)
  const dock = (on: boolean, linger = 0) => {
    clearTimeout(dockOff.current)
    if (on) document.documentElement.dataset.dock = ''
    else dockOff.current = window.setTimeout(() => delete document.documentElement.dataset.dock, linger)
  }
  useEffect(() => {
    document.documentElement.dataset.full = ''
    return () => {
      clearTimeout(dockOff.current)
      delete document.documentElement.dataset.full
      delete document.documentElement.dataset.dock
    }
  }, [])

  useEffect(() => {
    wake()
    const key = (e: KeyboardEvent) => {
      wake()
      if (e.key === 'Escape') onExit()
      if (e.key === ' ' && !(e.target as HTMLElement).closest('button,input,textarea')) {
        e.preventDefault()
        onPause()
      }
    }
    window.addEventListener('keydown', key)
    return () => (window.removeEventListener('keydown', key), clearTimeout(sleep.current))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // the bar stays up while paused, so you can see how to carry on
  const show = awake || paused

  // On a laptop the painting fills the height, so the title and the bar float over
  // it. On a phone held upright there's black space above and below; use it.
  const [room, setRoom] = useState(false)
  useEffect(() => {
    const fit = () => {
      const w = Math.min(window.innerWidth - 24, (window.innerHeight - 24) * painting.aspect)
      setRoom(window.innerHeight - 24 - w / painting.aspect >= 150)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [painting.aspect])

  const titleChip = (
    <p className={cx(OVER_ART, 'max-w-full truncate rounded-full px-3.5 py-1.5 text-[13px] font-bold text-white/85 transition-opacity duration-500', show ? 'opacity-100' : 'opacity-0')}>
      {title} · {pieces}
    </p>
  )
  const bar = (
    <div className={cx(OVER_ART, 'pw-full-bar pointer-events-auto flex items-center rounded-full p-1.5 transition-transform duration-500')}>
      <span className="tnum flex h-11 min-w-[76px] items-center justify-center px-3 text-[20px] font-black" role="timer" aria-live="off">
        {display}
      </span>
      <span className={cx('grid transition-[grid-template-columns,opacity] duration-500', show ? 'grid-cols-[1fr] opacity-100' : 'pointer-events-none grid-cols-[0fr] opacity-0')}>
        <span className="flex min-w-0 items-center gap-1 overflow-hidden">
          <button onClick={onPause} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-peach text-ink" aria-label={paused ? 'Resume' : 'Pause'}>
            {paused ? <Play size={18} fill="currentColor" className="translate-x-px" /> : <Pause size={18} fill="currentColor" />}
          </button>
          <button onClick={onStop} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white" aria-label="Stop. Earned pieces stay">
            <Square size={15} fill="currentColor" />
          </button>
          <button onClick={onExit} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white" aria-label="Leave full screen">
            <Minimize2 size={18} />
          </button>
        </span>
      </span>
    </div>
  )

  return (
    <div
      className={cx('fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-black text-white', !show && 'cursor-none')}
      onPointerMove={(e) => {
        wake()
        if (e.pointerType === 'mouse') dock(e.clientY > window.innerHeight - 70, 700)
      }}
      onPointerDown={(e) => {
        wake()
        if (e.pointerType !== 'mouse') dock(e.clientY > window.innerHeight - 140, 4000)
      }}
      onWheel={(e) => {
        wake()
        if (e.deltaY > 8) dock(true)
        else if (e.deltaY < -8) dock(false)
      }}
      role="dialog"
      aria-label={`Focusing: ${title}`}
    >
      {room && <div className="flex max-w-full justify-center px-3">{titleChip}</div>}

      {/* The painting as big as the screen allows, with a 12px frame of black. */}
      <div
        className="relative"
        style={{
          width: `min(calc(100vw - 24px), calc((100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * ${painting.aspect}))`,
        }}
      >
        <Easel painting={painting} canvas={canvas} revealed={revealed} live={live} liveProgress={liveProgress} fresh={fresh} rounded={10} />
        {!room && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3">{titleChip}</div>
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">{bar}</div>
          </>
        )}
      </div>

      {room && bar}
    </div>
  )
}
