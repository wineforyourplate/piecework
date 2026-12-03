import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Footprints, Pause, Play, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { activeCanvas, patchSettings, useStore } from '@/lib/store'
import { isMystery, paintingById, pieceCount, revealOrder } from '@/lib/paintings'
import { Easel } from '@/components/Easel'
import { cx } from '@/lib/ui'
import type { Canvas } from '@/lib/types'
import { canWalk, hung, walking } from '@/lib/museum'

// the walk-through building: three.js and the museum code load only when it opens
const Museum3D = lazy(() => import('@/museum3d'))

// Your museum: every painting you've finished. Where the device can draw it, it's a 3D
// building you walk through (src/museum3d). The flat view below is the fallback and lives
// at #/gallery/flat: a hall the camera walks through on its own, stopping on each painting
// with the day it joined. Tap one to stop and look closer. Political satire hangs in its
// own wing, which you can switch off.

/** shown while the 3D chunk downloads: the same dark doorway the museum opens on */
function Arriving({ works, minutes }: { works: number; minutes: number }) {
  return (
    <div className="fixed inset-0 z-[5] grid place-items-center bg-[#060504] px-6 text-center text-white" role="status">
      <div>
        <p className="font-art text-[40px] font-semibold italic leading-tight sm:text-[52px]">Your museum</p>
        <p className="mt-1 font-semibold text-white/70">
          {works} {works === 1 ? 'work' : 'works'} · {minutes.toLocaleString('en-GB')} focused minutes
        </p>
        <p className="mt-10 text-[13px] font-bold uppercase tracking-[0.18em] text-white/45">Opening the doors…</p>
      </div>
    </div>
  )
}

/** A finished painting on the wall. Hover any piece to see which minute paid for it. */
function Framed({ c }: { c: Canvas }) {
  const p = paintingById(c.paintingId)
  const [hover, setHover] = useState<number | null>(null)
  const piece = hover === null ? null : c.pieces.find((x) => x.i === hover)
  const minute = piece ? c.pieces.indexOf(piece) + 1 : 0
  const tasks = [...new Set(c.pieces.map((x) => x.taskTitle))]
  const days = new Set(c.pieces.map((x) => x.at.slice(0, 10))).size
  return (
    <figure className="flex flex-col items-center">
      <div className="w-full rounded-[4px] border-[10px] border-[#3b2f22] bg-[#3b2f22] shadow-[0_0_0_2px_#c9a45c,0_24px_40px_-18px_#000]">
        <Easel painting={p} canvas={c} revealed={revealOrder(p, c)} outlines={false} rounded={0} onHover={setHover} />
      </div>
      <figcaption className="mt-4 w-full max-w-[280px] rounded-md bg-[#f6efe2] px-4 py-3 text-ink shadow-[0_6px_14px_-8px_#000]">
        <p className="font-art text-[17px] font-semibold italic leading-tight">{p.title}</p>
        <p className="text-[13px] font-bold text-ink-2">
          {p.artist}, {p.year}
        </p>
        <p className="mt-1.5 min-h-[36px] text-[12.5px] font-semibold leading-snug text-ink-3">
          {piece
            ? `Minute ${minute} · ${piece.taskTitle} · ${new Date(piece.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`
            : `${c.pieces.length} focused minutes over ${days} ${days === 1 ? 'day' : 'days'}, on ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}. Hover a piece.`}
        </p>
      </figcaption>
    </figure>
  )
}

const added = (c: Canvas) => new Date(c.doneAt!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function Tour({ rooms, onOpen }: { rooms: { name: string; sub: string; satire?: boolean; items: Canvas[] }[]; onOpen: (c: Canvas) => void }) {
  const hall = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  const frames = useRef<(HTMLDivElement | null)[]>([])
  const stops = rooms.flatMap((r) => r.items)
  const [idx, setIdx] = useState(0)
  const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [playing, setPlaying] = useState(!calm)
  const [ready, setReady] = useState(0)

  // move the camera to the current painting
  useEffect(() => {
    const h = hall.current, w = wall.current, f = frames.current[idx]
    if (!h || !w || !f) return
    const W = h.clientWidth, H = h.clientHeight
    const fr = f.getBoundingClientRect(), wr = w.getBoundingClientRect()
    const k = wr.width / w.offsetWidth || 1 // the wall's current scale
    const fx = (fr.left - wr.left) / k, fy = (fr.top - wr.top) / k
    const fw = fr.width / k, fh = fr.height / k
    const s = Math.min((W * 0.62) / fw, (H * 0.66) / fh, 1.7)
    w.style.transform = `translate(${W / 2 - (fx + fw / 2) * s}px, ${H * 0.45 - (fy + fh / 2) * s}px) scale(${s})`
  }, [idx, ready, stops.length])

  useEffect(() => {
    if (!playing || stops.length < 2) return
    const t = setInterval(() => !document.hidden && setIdx((i) => (i + 1) % stops.length), 5200)
    return () => clearInterval(t)
  }, [playing, stops.length])

  useEffect(() => {
    const re = () => setReady((n) => n + 1)
    addEventListener('resize', re)
    return () => removeEventListener('resize', re)
  }, [])

  const cur = stops[idx]
  const p = cur && paintingById(cur.paintingId)
  const step = (d: number) => (setPlaying(false), setIdx((i) => (i + d + stops.length) % stops.length))
  let n = -1

  return (
    <div
      ref={hall}
      className="relative h-[min(68vh,600px)] min-h-[420px] overflow-hidden rounded-[28px] bg-[#2b2018]"
      onKeyDown={(e) => (e.key === 'ArrowRight' ? step(1) : e.key === 'ArrowLeft' ? step(-1) : null)}
      tabIndex={0}
      aria-label="Museum tour"
    >
      <div ref={wall} className={cx('pw-hall', calm && 'pw-hall-calm')}>
        {rooms.map((r) => (
          <div key={r.name} className="contents">
            <div className="pw-room-sign">
              {r.name}
              <small>{r.sub}</small>
            </div>
            {r.items.map((c) => {
              const k = ++n
              const pp = paintingById(c.paintingId)
              return (
                <button
                  key={c.id}
                  className={cx('pw-hung', r.satire && 'pw-hung-satire')}
                  onClick={() => (setPlaying(false), setIdx(k), onOpen(c))}
                  aria-label={`${pp.title}, ${pp.artist}. Added ${added(c)}`}
                >
                  <div ref={(el) => void (frames.current[k] = el)} className="pw-frame">
                    <img src={pp.src} alt="" onLoad={() => setReady((x) => x + 1)} />
                  </div>
                  <span className="pw-placard">
                    <b>{pp.title}</b>
                    {pp.artist}, {pp.year}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {stops.length > 1 && (
        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 gap-1.5" aria-hidden>
          {stops.map((c, k) => (
            <i key={c.id} className={cx('h-[7px] rounded-full transition-all', k === idx ? 'w-5 bg-white' : 'w-[7px] bg-white/25')} />
          ))}
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
        {cur && p && (
          <div className="pointer-events-auto max-w-[420px] rounded-2xl bg-[#140e0a]/55 px-4 py-3 backdrop-blur-md">
            <p className="font-art text-[21px] font-semibold italic leading-tight">{p.title}</p>
            <p className="text-[14px] font-semibold text-white/80">
              {p.artist}, {p.year}
            </p>
            <p className="mt-1.5 text-[11.5px] font-bold tracking-wide text-peach/90">
              Added {added(cur)} · {cur.pieces.length} focused minutes
            </p>
          </div>
        )}
        {stops.length > 1 && (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-[#140e0a]/55 p-1.5 backdrop-blur-md">
            <button onClick={() => step(-1)} className="press grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Previous painting">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => setPlaying((x) => !x)} className="press grid h-10 w-10 place-items-center rounded-full bg-peach text-ink" aria-label={playing ? 'Pause the tour' : 'Play the tour'}>
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="translate-x-px" />}
            </button>
            <button onClick={() => step(1)} className="press grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Next painting">
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function Gallery() {
  const canvases = useStore((s) => s.canvases)
  const active = useStore(activeCanvas)
  const satire = useStore((s) => s.settings.satire !== false)
  const [open, setOpen] = useState<Canvas | null>(null)
  const done = canvases.filter((c) => c.doneAt).sort((a, b) => a.doneAt!.localeCompare(b.doneAt!))
  const isSat = (c: Canvas) => paintingById(c.paintingId).wing === 'satire'
  const rooms = [
    { name: 'The main hall', sub: 'Paintings you finished', items: done.filter((c) => !isSat(c)) },
    ...(satire ? [{ name: 'The satire wing', sub: 'Laughing at the powerful since 1805', satire: true, items: done.filter(isSat) }] : []),
  ].filter((r) => r.items.length > 0)
  const ap = active && !active.doneAt ? paintingById(active.paintingId) : null
  const minutes = done.reduce((a, c) => a + c.pieces.length, 0)

  if (walking('gallery', canvases, satire)) {
    const hanging = hung(canvases, satire)
    return (
      <Suspense fallback={<Arriving works={new Set(hanging.map((c) => c.paintingId)).size} minutes={hanging.reduce((a, c) => a + c.pieces.length, 0)} />}>
        <Museum3D done={hanging} />
      </Suspense>
    )
  }

  return (
    <div className="min-h-dvh bg-wall text-white">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-art text-[34px] font-semibold italic leading-tight sm:text-[42px]">Your museum</h1>
            <p className="font-semibold text-white/65">
              {done.length === 0 ? 'Nothing hung yet. Your first finished painting goes here.' : `${done.length} ${done.length === 1 ? 'work' : 'works'} · ${minutes} focused minutes`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {rooms.length > 0 && canWalk() && (
              <a href="#/gallery" className="press flex items-center gap-2 rounded-full bg-peach px-3.5 py-2 text-[14px] font-bold text-ink">
                <Footprints size={16} aria-hidden />
                Walk in
              </a>
            )}
            <label className="flex cursor-pointer items-center gap-2 rounded-full bg-white/[.07] px-3.5 py-2 text-[14px] font-bold">
              <input type="checkbox" checked={satire} onChange={(e) => patchSettings({ satire: e.target.checked })} className="h-4 w-4 accent-[var(--color-peach)]" />
              Satire wing
            </label>
          </div>
        </div>

        {rooms.length > 0 ? (
          <Tour rooms={rooms} onOpen={setOpen} />
        ) : (
          <div className="grid h-[320px] place-items-center rounded-[28px] bg-[#2b2018] p-6 text-center">
            <div>
              <p className="font-art text-[24px] font-semibold italic">An empty hall, for now</p>
              <p className="mt-1 text-white/65">Finish your mystery painting and it hangs here, with the day it joined.</p>
            </div>
          </div>
        )}

        {ap && active && (
          <a href="#/focus" className="press mt-6 flex items-center gap-4 rounded-[22px] bg-white/[.05] p-3 pr-5">
            <div className="w-24 shrink-0 overflow-hidden rounded-xl">
              <Easel painting={ap} canvas={active} revealed={active.pieces.map((x) => x.i)} outlines={false} rounded={10} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-black uppercase tracking-[0.16em] text-white/50">On the easel</p>
              <p className="font-art truncate text-[19px] font-semibold italic">{isMystery(active) ? 'A mystery painting' : ap.title}</p>
              <p className="text-[14px] font-bold text-white/60">
                {active.pieces.length} of {pieceCount(ap, active)} {isMystery(active) ? 'tiles' : 'pieces'} · keep going in Focus
              </p>
            </div>
            <ChevronRight size={20} className="text-white/50" />
          </a>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-night/85 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Painting" onClick={() => setOpen(null)}>
          <div className="pop mx-auto flex min-h-full max-w-md flex-col items-center justify-center py-8" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setOpen(null)} className="press mb-4 grid h-10 w-10 place-items-center self-end rounded-full bg-white/10" aria-label="Close">
              <X size={18} />
            </button>
            <Framed c={open} />
          </div>
        </div>
      )}
    </div>
  )
}
