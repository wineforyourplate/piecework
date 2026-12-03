import { Volume1, Volume2, VolumeX } from 'lucide-react'
import { patchSettings, useStore } from '@/lib/store'
import { VOICES, tick } from '@/lib/sound'
import { cx } from '@/lib/ui'
import type { TickStyle } from '@/lib/types'

export function SoundPanel({ dark = false }: { dark?: boolean }) {
  const s = useStore((x) => x.settings)
  const chip = (on: boolean) =>
    cx('press relative rounded-full px-3.5 py-2 text-[14px] font-bold', on ? (dark ? 'bg-white text-ink' : 'pw-ink-glass') : dark ? 'bg-white/10 text-white/80 hover:bg-white/15' : 'bg-sunk hover:bg-line')
  const preview = (style: TickStyle) => {
    let k = 0
    const iv = setInterval(() => {
      tick(style, s.tickVolume || 0.3, s.tickTockAlternate && k % 2 === 1)
      if (++k >= 4) clearInterval(iv)
    }, 1000 / s.tickRate)
  }
  const muted = !s.tick || s.tickVolume === 0
  const VolIcon = muted ? VolumeX : s.tickVolume < 0.5 ? Volume1 : Volume2
  const sub = dark ? 'text-white/55' : 'text-ink-3'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={() => patchSettings({ tick: !s.tick })}
          className={cx('press grid h-11 w-11 shrink-0 place-items-center rounded-full', dark ? 'bg-white/10' : 'bg-sunk')}
          aria-label={s.tick ? 'Turn ticking off' : 'Turn ticking on'}
          aria-pressed={s.tick}
        >
          <VolIcon size={20} />
        </button>
        <label className="flex flex-1 flex-col gap-1">
          <span className={cx('text-[13px] font-bold', sub)}>Tick volume · {Math.round(s.tickVolume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.tickVolume}
            onChange={(e) => patchSettings({ tickVolume: Number(e.target.value), tick: true })}
            className="w-full accent-[var(--color-peach)]"
          />
        </label>
      </div>

      <div>
        <p className={cx('mb-2 text-[13px] font-bold', sub)}>Clock</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(VOICES) as TickStyle[]).map((k) => (
            <button key={k} className={chip(s.tickStyle === k)} onClick={() => (patchSettings({ tickStyle: k, tick: true }), preview(k))} title={VOICES[k].blurb}>
              {VOICES[k].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={cx('mb-2 text-[13px] font-bold', sub)}>Speed</p>
          <div className="flex gap-2">
            {([0.5, 1, 2] as const).map((r) => (
              <button key={r} className={chip(s.tickRate === r)} onClick={() => patchSettings({ tickRate: r })}>
                {r === 0.5 ? 'Slow' : r === 1 ? '1 / sec' : 'Fast'}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className={cx('mb-2 text-[13px] font-bold', sub)}>Tick when</p>
          <div className="flex gap-2">
            {[0, 5, 1].map((m) => (
              <button key={m} className={chip(s.tickLastMinutes === m)} onClick={() => patchSettings({ tickLastMinutes: m })}>
                {m === 0 ? 'Always' : `Last ${m} min`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className={cx('flex items-center gap-2 text-[14px] font-bold', dark ? 'text-white/80' : 'text-ink-2')}>
        <input type="checkbox" checked={s.tickTockAlternate} onChange={(e) => patchSettings({ tickTockAlternate: e.target.checked })} className="h-4 w-4 accent-[var(--color-peach)]" />
        Tick-tock (alternate a lower note)
      </label>
    </div>
  )
}
