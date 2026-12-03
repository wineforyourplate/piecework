import { useId, useMemo } from 'react'
import { cutFor, type Painting } from '@/lib/paintings'
import type { Canvas } from '@/lib/types'

// The signature element: a public-domain painting cut into jigsaw pieces. Pieces
// you have earned are sharp; the rest sit under frosted blur. The piece being
// earned right now sharpens continuously across its minute.
// A mystery canvas (one with its own grid) shows nothing but empty slots: no blur,
// no hint of the picture. Each tile you earn drops into its slot from above.

export function Easel({
  painting,
  revealed,
  live = null,
  liveProgress = 0,
  fresh = null,
  outlines = true,
  onHover,
  className = '',
  rounded = 18,
  canvas,
}: {
  canvas?: Canvas | null
  painting: Painting
  revealed: number[]
  live?: number | null
  liveProgress?: number
  fresh?: number | null
  outlines?: boolean
  onHover?: (i: number | null) => void
  className?: string
  rounded?: number
}) {
  const id = useId().replace(/:/g, '')
  const c = useMemo(() => cutFor(painting, canvas), [painting, canvas?.grid?.[0], canvas?.grid?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = useMemo(() => new Set(revealed), [revealed])
  const mystery = !!canvas?.grid
  const blur = c.w / 55
  const p = Math.max(0, Math.min(1, liveProgress))
  const done = revealed.length >= c.paths.length

  return (
    <svg
      viewBox={`0 0 ${c.w} ${c.h}`}
      className={`block h-auto w-full select-none ${className}`}
      role="img"
      aria-label={mystery && !done ? `Mystery painting: ${revealed.length} of ${c.paths.length} tiles in place` : `${painting.title} by ${painting.artist}: ${revealed.length} of ${c.paths.length} pieces in focus`}
      onMouseLeave={() => onHover?.(null)}
    >
      <defs>
        <clipPath id={`frame-${id}`}>
          <rect width={c.w} height={c.h} rx={(rounded * c.w) / 600} />
        </clipPath>
        <filter id={`fog-${id}`} x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={blur} edgeMode="duplicate" />
          <feColorMatrix type="saturate" values="0.45" />
        </filter>
        <filter id={`live-${id}`} x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation={blur * (1 - p) * 0.9} edgeMode="duplicate" />
          <feColorMatrix type="saturate" values={String(0.45 + 0.55 * p)} />
        </filter>
        <clipPath id={`got-${id}`}>
          {revealed.map((i) => (mystery && i === fresh ? null : <path key={i} d={c.paths[i]} />))}
        </clipPath>
        {live !== null && (
          <clipPath id={`now-${id}`}>
            <path d={c.paths[live]} />
          </clipPath>
        )}
      </defs>

      <g clipPath={`url(#frame-${id})`}>
        <rect width={c.w} height={c.h} fill={mystery ? '#16121b' : '#2b2530'} />
        {!mystery && (
          <>
            <image href={painting.src} width={c.w} height={c.h} preserveAspectRatio="xMidYMid slice" filter={`url(#fog-${id})`} />
            <rect width={c.w} height={c.h} fill="#fbf7f2" opacity={0.18} />
          </>
        )}
        {revealed.length > 0 && (
          <image href={painting.src} width={c.w} height={c.h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#got-${id})`} />
        )}
        {live !== null && !mystery && (
          <image
            href={painting.src}
            width={c.w}
            height={c.h}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#now-${id})`}
            filter={`url(#live-${id})`}
            opacity={0.35 + 0.65 * p}
          />
        )}
        {outlines && !done && (
          <g fill="none" stroke="#fff" strokeWidth={c.w / 600} strokeOpacity={mystery ? 0.13 : 0.22}>
            {c.paths.map((d, i) => (set.has(i) || i === live ? null : <path key={i} d={d} />))}
          </g>
        )}
        {live !== null && (
          <path d={c.paths[live]} fill="none" stroke="#fff" strokeOpacity={0.95} strokeWidth={c.w / 300} className="piece-live" />
        )}
        {mystery && fresh !== null && set.has(fresh) && (
          // the tile you just earned falls into its slot: big, then settling
          <g key={`drop-${fresh}-${revealed.length}`} className="pw-drop">
            <clipPath id={`drop-${id}`}>
              <path d={c.paths[fresh]} />
            </clipPath>
            <image href={painting.src} width={c.w} height={c.h} preserveAspectRatio="xMidYMid slice" clipPath={`url(#drop-${id})`} />
            <path d={c.paths[fresh]} fill="none" stroke="#fff" strokeWidth={c.w / 250} className="pw-drop-ring" />
          </g>
        )}
        {!mystery && fresh !== null && set.has(fresh) && (
          <path key={`fresh-${fresh}-${revealed.length}`} d={c.paths[fresh]} fill="#fff" stroke="#c9a45c" strokeWidth={c.w / 200}>
            <animate attributeName="fill-opacity" from="0.55" to="0" dur="1.2s" fill="freeze" />
            <animate attributeName="stroke-opacity" from="1" to="0" dur="2.4s" fill="freeze" />
          </path>
        )}
        {onHover && (
          <g fill="transparent">
            {c.paths.map((d, i) => (
              <path key={i} d={d} onMouseEnter={() => onHover(i)} />
            ))}
          </g>
        )}
      </g>
    </svg>
  )
}
