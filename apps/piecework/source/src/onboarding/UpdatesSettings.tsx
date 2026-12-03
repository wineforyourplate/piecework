import { useQuery } from '@tanstack/react-query'
import { lemma } from '@/lemma-client'
import { go } from '@/lib/route'
import { useConnections } from '@/lib/connections'
import { cx } from '@/lib/ui'
import { DEMO, patchUpdates, setSkills, usePrefs, type UpdatePrefs } from './prefs'
import { ALL_SKILLS, SKILLS } from './quests'
import { replayTour } from './flow'
import './onboarding.css'

// Settings › Updates and Settings › Skills, plus the tour's Replay row in
// General. Only preferences are saved here (the `preferences` table); nothing
// is scheduled yet.

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="font-art text-[26px] font-semibold tracking-tight">{title}</h2>
      {children && <p className="mt-1 max-w-xl text-[14.5px] leading-relaxed text-ink-2">{children}</p>}
    </div>
  )
}

function Group({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      {label && <p className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[.08em] text-ink-3">{label}</p>}
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </div>
  )
}

function Row({ title, hint, children, off }: { title: React.ReactNode; hint?: React.ReactNode; children?: React.ReactNode; off?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3.5">
      <div className={cx('min-w-0', off && 'opacity-55')}>
        <p className="font-semibold">{title}</p>
        {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
      </div>
      <div className="flex flex-none items-center gap-2.5">{children}</div>
    </div>
  )
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={cx('press relative h-7 w-12 rounded-full transition-colors', on ? 'bg-ink' : 'bg-line-2')}>
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left]', on ? 'left-6' : 'left-1')} />
    </button>
  )
}

function Time({ value, set, label, disabled }: { value: string; set: (v: string) => void; label: string; disabled?: boolean }) {
  return (
    <input
      type="time"
      value={value}
      step={900}
      disabled={disabled}
      onChange={(e) => e.target.value && set(e.target.value)}
      aria-label={label}
      className="pw-time tnum w-[100px] rounded-full bg-sunk px-3 py-1.5 text-center text-[14px] font-semibold outline-none focus:ring-2 focus:ring-plum disabled:opacity-45"
    />
  )
}

/** Up to how many updates a month these settings could send (before the quiet rules skip any). */
export function monthlyMax(u: UpdatePrefs) {
  const weekdays = 21.7
  return Math.round((u.morning.on ? weekdays : 0) + (u.evening.on ? weekdays : 0) + (u.friday.on ? 4.3 : 0))
}

/** Your share of this month's Lemma allowance so far. */
function useAllowance() {
  const { data: conns } = useConnections()
  return useQuery({
    queryKey: ['allowance', conns?.orgId],
    enabled: !!conns?.orgId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const r = await lemma.request<{ windows?: { key: string; used_percent: number }[] }>('GET', '/usage/me/limits', { params: { organization_id: conns!.orgId } })
      const w = r.windows?.find((x) => x.key === 'user_monthly')
      return w ? w.used_percent : null
    },
  })
}

export function UpdatesSection() {
  const u = usePrefs((p) => p.updates)
  const { data: used } = useAllowance()
  const max = monthlyMax(u)
  const pct = used == null ? null : used < 1 ? '<1' : String(Math.round(used))
  return (
    <>
      <Head title="Updates">What you hear from Piecework, and when. Each update is written only when it has something to say.</Head>
      <Group label="Check-ins">
        <Row title="☀️ Morning plan" hint="Weekdays · what to start with" off={!u.morning.on}>
          <Time label="Morning plan time" value={u.morning.at} disabled={!u.morning.on} set={(at) => patchUpdates({ morning: { ...u.morning, at } })} />
          <Toggle label="Morning plan" on={u.morning.on} set={(on) => patchUpdates({ morning: { ...u.morning, on } })} />
        </Row>
        <Row title="🌙 Evening wrap" hint="Weekdays · done, not done, waiting" off={!u.evening.on}>
          <Time label="Evening wrap time" value={u.evening.at} disabled={!u.evening.on} set={(at) => patchUpdates({ evening: { ...u.evening, at } })} />
          <Toggle label="Evening wrap" on={u.evening.on} set={(on) => patchUpdates({ evening: { ...u.evening, on } })} />
        </Row>
        <Row title="📅 Friday review" hint="Your week in one page" off={!u.friday.on}>
          <Time label="Friday review time" value={u.friday.at} disabled={!u.friday.on} set={(at) => patchUpdates({ friday: { ...u.friday, at } })} />
          <Toggle label="Friday review" on={u.friday.on} set={(on) => patchUpdates({ friday: { ...u.friday, on } })} />
        </Row>
        <Row title="🔔 When a helper finishes" hint="A dot on Desk · no message">
          <Toggle label="Badge when a helper finishes" on={u.helperBadge} set={(helperBadge) => patchUpdates({ helperBadge })} />
        </Row>
      </Group>
      <Group label="Staying quiet">
        <Row title="Only when something changed" hint="Skips days with nothing new">
          <Toggle label="Only when something changed" on={u.onlyChanged} set={(onlyChanged) => patchUpdates({ onlyChanged })} />
        </Row>
        <Row title="Pause when I’m away" hint={`After ${u.awayDays} days without opening Piecework`}>
          {u.pauseAway && (
            <div className="flex items-center gap-1 rounded-full bg-sunk p-1">
              <button className="press grid h-7 w-7 place-items-center rounded-full text-[16px] hover:bg-white" onClick={() => patchUpdates({ awayDays: Math.max(1, u.awayDays - 1) })} aria-label="Fewer days">
                −
              </button>
              <span className="tnum w-6 text-center text-[14px] font-semibold">{u.awayDays}</span>
              <button className="press grid h-7 w-7 place-items-center rounded-full text-[16px] hover:bg-white" onClick={() => patchUpdates({ awayDays: Math.min(14, u.awayDays + 1) })} aria-label="More days">
                +
              </button>
            </div>
          )}
          <Toggle label="Pause when I'm away" on={u.pauseAway} set={(pauseAway) => patchUpdates({ pauseAway })} />
        </Row>
        <Row title="Where" hint="In the app · email and WhatsApp soon">
          <span className="rounded-full bg-sunk px-3 py-1 text-[13px] font-semibold text-ink-2">App</span>
        </Row>
      </Group>
      <div className="px-1 text-[13.5px] leading-relaxed text-ink-3">
        <p>
          <b className="font-semibold text-ink-2">This month: 0 sent</b> · up to {max} a month with these settings, fewer once quiet days are skipped.
        </p>
        <p>
          Each update is one short assistant run, a small slice of your Lemma allowance{pct !== null && !DEMO ? ` (you’ve used ${pct}% of this month’s so far)` : ''}. Skipped days cost nothing.
        </p>
      </div>
    </>
  )
}

export function SkillsSection() {
  const saved = usePrefs((p) => p.skills)
  const on = saved ?? ALL_SKILLS
  const set = (id: string, v: boolean) => setSkills(ALL_SKILLS.filter((s) => (s === id ? v : on.includes(s))))
  return (
    <>
      <Head title="Skills">One assistant, many skills. It can use every one of these whenever you ask; the ones you pick are the ones it suggests.</Head>
      <Group>
        {SKILLS.map((s) => (
          <Row key={s.id} title={`${s.emoji} ${s.name}`} hint={s.line}>
            <Toggle label={s.name} on={on.includes(s.id)} set={(v) => set(s.id, v)} />
          </Row>
        ))}
      </Group>
      <p className="px-1 text-[13.5px] text-ink-3">Turning a skill on costs nothing until it’s used.</p>
    </>
  )
}

/** General › First day: replay the tour. */
export function TourReplay() {
  const n = usePrefs((p) => p.tour.done.length)
  return (
    <Group label="First day">
      <Row title="First-day tour" hint={`Six short quests with Arch · ${n} of 6 done`}>
        <button className="btn-soft press" onClick={() => (go('today'), setTimeout(replayTour, 0))}>
          Replay
        </button>
      </Row>
    </Group>
  )
}
