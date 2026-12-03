import { useEffect, useId, useMemo, useState } from 'react'
import { cutFor, paintingById } from '@/lib/paintings'
import { useStore } from '@/lib/store'
import { lastPayout, onPayout, type Payout } from './reward'
import { questTitle } from './quests'

// The payout: the tiles a quest just dropped, the actual tiles of the mystery
// painting, big in the middle of the screen, then they shrink away to the 🧩
// counter. Nothing to tap. A clue that unlocks says so.

export function PieceShape({ paintingId, canvasId, index, size = 180, glow = true }: { paintingId: string; canvasId?: string; index: number; size?: number; glow?: boolean }) {
  const id = useId().replace(/:/g, '')
  const p = paintingById(paintingId)
  const canvas = useStore((s) => s.canvases.find((x) => x.id === canvasId) ?? null)
  const c = useMemo(() => cutFor(p, canvas), [p, canvas?.grid?.[0], canvas?.grid?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps
  const pw = c.w / c.cols
  const ph = c.h / c.rows
  const [cx, cy] = c.centers[index] || [c.w / 2, c.h / 2]
  const m = 0.85
  const box = `${cx - pw * m} ${cy - ph * m} ${pw * 2 * m} ${ph * 2 * m}`
  return (
    <svg viewBox={box} width={size} height={(size * ph) / pw} className="block overflow-visible" aria-hidden>
      <defs>
        <clipPath id={`pc-${id}`}>
          <path d={c.paths[index]} />
        </clipPath>
        {glow && (
          <filter id={`gl-${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={pw / 14} />
          </filter>
        )}
      </defs>
      {glow && <path d={c.paths[index]} fill="#c9a45c" opacity={0.55} filter={`url(#gl-${id})`} />}
      <image href={p.src} width={c.w} height={c.h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#pc-${id})`} />
      <path d={c.paths[index]} fill="none" stroke="#c9a45c" strokeWidth={pw / 26} />
      <path d={c.paths[index]} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={pw / 80} />
    </svg>
  )
}

export function PieceReward() {
  const [p, setP] = useState<Payout | null>(null)
  useEffect(() => {
    const show = (x: Payout) => {
      setP(x)
      window.setTimeout(() => setP((cur) => (cur?.key === x.key ? null : cur)), 2600)
    }
    // dev only: `dispatchEvent(new Event('pw-dev-piece'))` replays the last payout, for screenshots
    const replay = () => {
      const l = lastPayout()
      if (l) show({ ...l, key: Date.now() })
    }
    if (import.meta.env.DEV) window.addEventListener('pw-dev-piece', replay)
    const off = onPayout(show)
    return () => (off(), window.removeEventListener('pw-dev-piece', replay))
  }, [])
  if (!p) return null
  const size = Math.min(200, window.innerWidth * 0.46)
  const n = p.tiles.length
  return (
    <div key={p.key} className="pw-reward" role="status" aria-live="polite">
      <div className="pw-reward-burst" aria-hidden />
      <div className="pw-reward-piece">
        <div className="relative">
          {p.tiles.slice(1, 3).map((t, k) => (
            <div key={t} className="pw-reward-extra" style={{ transform: k ? 'translate(58%, 18%) rotate(11deg) scale(.6)' : 'translate(-58%, -6%) rotate(-9deg) scale(.6)' }}>
              <PieceShape paintingId={p.paintingId} canvasId={p.canvasId} index={t} size={size} glow={false} />
            </div>
          ))}
          <div className="relative">
            <PieceShape paintingId={p.paintingId} canvasId={p.canvasId} index={p.tiles[0]} size={size} />
          </div>
        </div>
      </div>
      <p className="pw-reward-label">
        <span className="font-art text-[26px] font-semibold">+{n} {n === 1 ? 'tile' : 'tiles'}</span>
        {p.clue ? (
          <span className="block text-[15px] font-bold text-plum">Clue {p.clue} unlocked</span>
        ) : p.finished ? (
          <span className="block text-[15px] font-bold text-plum">Painting finished</span>
        ) : (
          <span className="block text-[14px] font-semibold opacity-80">
            {p.placed} of {p.total} placed
          </span>
        )}
        <span className="block text-[13px] font-semibold opacity-60">{questTitle(p.quest)} · done</span>
      </p>
    </div>
  )
}
