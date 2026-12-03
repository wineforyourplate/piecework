import { useEffect, useRef, useState } from 'react'
import { Bell, Check, ChevronDown, Compass, FlaskConical, Lock, Plug, RefreshCw, SlidersHorizontal, Sparkles, Timer, User, Volume2 } from 'lucide-react'
import { clearExamples, patchSettings, useStore } from '@/lib/store'
import { cx } from '@/lib/ui'
import { SoundPanel } from '@/components/SoundPanel'
import { toast } from '@/components/Toasts'
import { abilitiesOf, connect, useConnections, type Conn } from '@/lib/connections'
import type { Typeface } from '@/lib/types'
import { SkillsSection, TourReplay, UpdatesSection } from '@/onboarding'

type Section = 'general' | 'focus' | 'sound' | 'updates' | 'skills' | 'connectors' | 'labs'

const SECTIONS: { id: Section; label: string; icon: typeof User }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'sound', label: 'Sound', icon: Volume2 },
  { id: 'updates', label: 'Updates', icon: Bell },
  { id: 'skills', label: 'Skills', icon: Sparkles },
  { id: 'connectors', label: 'Connectors', icon: Plug },
  { id: 'labs', label: 'Labs', icon: FlaskConical },
]

const sectionFromHash = (): Section => {
  const s = location.hash.split('/')[2] as Section
  return SECTIONS.some((x) => x.id === s) ? s : 'general'
}

const TYPES: { id: Typeface; name: string; blurb: string; sans: string; art: string; artWeight: number; titleWeight: number }[] = [
  { id: 'calm', name: 'Calm', blurb: 'Figtree + Fraunces. Light and quiet.', sans: 'Figtree', art: 'Fraunces', artWeight: 500, titleWeight: 600 },
  { id: 'editorial', name: 'Editorial', blurb: 'Instrument Sans + Serif. Size over weight.', sans: 'Instrument Sans', art: 'Instrument Serif', artWeight: 400, titleWeight: 600 },
  { id: 'rounded', name: 'Rounded', blurb: 'The original Nunito, a step lighter.', sans: 'Nunito', art: 'Fraunces', artWeight: 600, titleWeight: 700 },
]

/* ---------- small building blocks ---------- */

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <h2 className="font-art text-[26px] font-semibold tracking-tight">{title}</h2>
      {children && <p className="mt-1 max-w-xl text-[14.5px] leading-relaxed text-ink-2">{children}</p>}
    </div>
  )
}

function Group({ label, children, className }: { label?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('mb-6', className)}>
      {label && <p className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[.08em] text-ink-3">{label}</p>}
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </div>
  )
}

function Row({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
      </div>
      <div className="flex-none">{children}</div>
    </div>
  )
}

function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => set(!on)}
      className={cx('press relative h-7 w-12 rounded-full transition-colors', on ? 'bg-ink' : 'bg-line-2')}
    >
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left]', on ? 'left-6' : 'left-1')} />
    </button>
  )
}

function Stepper({ value, set, min, max, unit = 'min', label }: { value: number; set: (n: number) => void; min: number; max: number; unit?: string; label: string }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-sunk p-1">
      <button className="press grid h-8 w-8 place-items-center rounded-full text-[17px] hover:bg-white" onClick={() => set(Math.max(min, value - 1))} aria-label={`Less ${label}`}>
        −
      </button>
      <span className="tnum w-16 text-center text-[14.5px] font-semibold">
        {value} {unit}
      </span>
      <button className="press grid h-8 w-8 place-items-center rounded-full text-[17px] hover:bg-white" onClick={() => set(Math.min(max, value + 1))} aria-label={`More ${label}`}>
        +
      </button>
    </div>
  )
}

/* ---------- sections ---------- */

function General() {
  const s = useStore((x) => x.settings)
  const { data } = useConnections()
  const me = data?.me
  return (
    <>
      <Head title="General" />
      <Group label="Profile">
        <div className="flex items-center gap-4 px-5 py-4">
          <div className="grid h-12 w-12 flex-none place-items-center rounded-full bg-plum-tint font-art text-[20px] font-semibold text-plum">
            {(me?.name || 'Y').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-semibold">{me?.name || 'Signed in'}</p>
            <p className="truncate text-[13px] text-ink-3">{me?.email ? `${me.email} · ` : ''}Signed in with Lemma</p>
          </div>
        </div>
      </Group>
      <TourReplay />
      <Group label="Museum">
        <a href="#/gallery" className="press flex items-center gap-4 px-5 py-4 hover:bg-sunk/50">
          <div className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-wall text-[22px]" aria-hidden>🖼️</div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Your museum</p>
            <p className="text-[13px] text-ink-3">Every painting you've solved, on a tour that plays itself.</p>
          </div>
          <span className="text-ink-3" aria-hidden>›</span>
        </a>
      </Group>
      <Group label="Look">
        <div className="grid grid-cols-2 gap-3 p-4" role="radiogroup" aria-label="Look">
          {(
            [
              { id: 'glass', name: 'Glass', blurb: 'Soft light behind, frosted controls. Matches the navbar.' },
              { id: 'paper', name: 'Paper', blurb: 'The original flat paper.' },
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              role="radio"
              aria-checked={s.surface === o.id}
              onClick={() => patchSettings({ surface: o.id })}
              className={cx('press overflow-hidden rounded-2xl border-2 text-left', s.surface === o.id ? 'border-ink' : 'border-line hover:border-line-2')}
            >
              <div
                className="relative h-20"
                style={{
                  background:
                    o.id === 'glass'
                      ? 'radial-gradient(60% 70% at 10% 10%, #dcd3ff, transparent 70%), radial-gradient(60% 70% at 95% 20%, #ffd9c2, transparent 70%), radial-gradient(60% 70% at 30% 100%, #c9eedb, transparent 70%), #f8f3ee'
                      : '#fbf7f2',
                }}
              >
                <div
                  className="absolute inset-x-4 bottom-3 h-7 rounded-full"
                  style={
                    o.id === 'glass'
                      ? { background: 'rgb(255 255 255 / .55)', backdropFilter: 'blur(10px)', boxShadow: 'inset 0 1px 0 #fff, 0 8px 18px -10px rgb(42 34 51 / .45)' }
                      : { background: '#f3ede5' }
                  }
                />
                <div className="absolute left-4 top-3 h-6 w-16 rounded-lg bg-lav" />
              </div>
              <div className="p-3">
                <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                  {s.surface === o.id && <Check size={14} strokeWidth={2.4} />}
                  {o.name}
                </p>
                <p className="text-[12.5px] leading-snug text-ink-3">{o.blurb}</p>
              </div>
            </button>
          ))}
        </div>
      </Group>
      <Group label="Type">
        <div className="grid gap-3 p-4 sm:grid-cols-3" role="radiogroup" aria-label="Type">
          {TYPES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={s.typeface === t.id}
              onClick={() => patchSettings({ typeface: t.id })}
              className={cx('press rounded-2xl border-2 p-4 text-left', s.typeface === t.id ? 'border-ink bg-paper' : 'border-line hover:border-line-2')}
            >
              <p style={{ fontFamily: t.art, fontWeight: t.artWeight }} className="text-[22px] leading-tight">
                Thursday
              </p>
              <p style={{ fontFamily: t.sans, fontWeight: t.titleWeight }} className="mt-1 text-[14.5px]">
                Pitch deck: story slides
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold">
                {s.typeface === t.id && <Check size={14} strokeWidth={2.4} />}
                {t.name}
              </p>
              <p className="text-[12.5px] leading-snug text-ink-3">{t.blurb}</p>
            </button>
          ))}
        </div>
      </Group>
    </>
  )
}

function Focus() {
  const s = useStore((x) => x.settings)
  const timer = useStore((x) => x.timer)
  return (
    <>
      <Head title="Focus">One focused minute earns one puzzle piece.</Head>
      <Group label="Rhythm">
        <Row title="Focus round">
          <Stepper label="focus" value={s.focusMin} set={(n) => patchSettings({ focusMin: n })} min={5} max={120} />
        </Row>
        <Row title="Short break">
          <Stepper label="short break" value={s.shortMin} set={(n) => patchSettings({ shortMin: n })} min={1} max={30} />
        </Row>
        <Row title="Long break">
          <Stepper label="long break" value={s.longMin} set={(n) => patchSettings({ longMin: n })} min={5} max={60} />
        </Row>
        <Row title="Long break every">
          <Stepper label="rounds" value={s.longEvery} set={(n) => patchSettings({ longEvery: n })} min={2} max={8} unit="rounds" />
        </Row>
      </Group>
      <Group label="Between rounds">
        <Row title="Start breaks on their own" hint="The break timer begins the moment a round ends.">
          <Toggle label="Start breaks on their own" on={s.autoBreak} set={(v) => patchSettings({ autoBreak: v })} />
        </Row>
        <Row title="Chime when a round ends">
          <Toggle label="Chime when a round ends" on={s.chime} set={(v) => patchSettings({ chime: v })} />
        </Row>
      </Group>
      {timer.status !== 'idle' && <p className="px-1 text-[13px] font-semibold text-ink-3">Changes apply from the next round.</p>}
    </>
  )
}

function Sound() {
  return (
    <>
      <Head title="Sound">The clock that ticks while you focus.</Head>
      <div className="card p-5">
        <SoundPanel />
      </div>
    </>
  )
}

function Logo({ c, size = 36 }: { c: Pick<Conn, 'icon' | 'title'>; size?: number }) {
  const [bad, setBad] = useState(false)
  return c.icon && !bad ? (
    <img src={c.icon} alt="" width={size} height={size} onError={() => setBad(true)} className="flex-none rounded-[10px] border border-line bg-white object-contain p-1" style={{ width: size, height: size }} />
  ) : (
    <div className="grid flex-none place-items-center rounded-[10px] bg-sunk font-semibold text-ink-2" style={{ width: size, height: size }}>
      {c.title.slice(0, 1)}
    </div>
  )
}

function ConnectedApp({ c }: { c: Conn }) {
  const off = useStore((x) => x.settings.agentOff)
  const [open, setOpen] = useState(false)
  const on = !off.includes(c.id)
  const a = abilitiesOf(c.id)
  return (
    <div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-paper">
        <Logo c={c} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{c.title}</p>
          <p className="truncate text-[13px] text-ink-3">{c.account?.email || c.account?.name || 'Connected'}</p>
        </div>
        {on ? (
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-mint-fg">
            <span className="h-2 w-2 rounded-full bg-[#2fa36b]" /> In use
          </span>
        ) : (
          <span className="text-[12.5px] font-semibold text-ink-3">Off for agents</span>
        )}
        <ChevronDown size={18} className={cx('text-ink-3 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="space-y-3 bg-paper px-5 pb-4 pt-1 sm:pl-[68px]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] font-semibold">Piecework's agents can use this</p>
            <Toggle
              label={`Agents can use ${c.title}`}
              on={on}
              set={(v) => patchSettings({ agentOff: v ? off.filter((x) => x !== c.id) : [...off, c.id] })}
            />
          </div>
          <ul className={cx('space-y-1.5 text-[13.5px]', !on && 'opacity-50')}>
            <li className="flex items-center gap-2">
              <Check size={15} className="text-mint-fg" strokeWidth={2.4} /> {a.reads}
            </li>
            {a.drafts && (
              <li className="flex items-center gap-2">
                <Check size={15} className="text-mint-fg" strokeWidth={2.4} /> {a.drafts}
              </li>
            )}
            <li className="flex items-center gap-2 text-ink-2">
              <Lock size={14} className="text-ink-3" /> Sending, posting and deleting always come back to you
            </li>
          </ul>
          {a.skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12.5px] text-ink-3">Used by</span>
              {a.skills.map((s) => (
                <span key={s} className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[12px] font-medium text-ink-2">
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ConnectButton({ orgId, c, label }: { orgId: string; c: Conn; label: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await connect(orgId, c.authConfigId)
        } catch (e) {
          setBusy(false)
          toast(String((e as Error)?.message || e), { emoji: '⚠️' })
        }
      }}
      className={cx('press relative rounded-full px-4 py-1.5 text-[13.5px] font-semibold', label === 'Connect' ? 'pw-ink-glass' : 'bg-sunk text-ink', busy && 'opacity-60')}
    >
      {busy ? 'Opening…' : label}
    </button>
  )
}

function SkeletonRows({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-3.5">
          <div className="h-9 w-9 animate-pulse rounded-[10px] bg-sunk" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-32 animate-pulse rounded bg-sunk" />
            <div className="h-3 w-44 animate-pulse rounded bg-sunk" />
          </div>
        </div>
      ))}
    </>
  )
}

function Connectors() {
  const { data, isLoading, error, refetch, isFetching } = useConnections()
  return (
    <>
      <Head title="Connectors">
        Apps you've connected in Lemma show up here on their own, and Piecework's agents use them when a task needs them. A reply goes back through the inbox the
        thread came from. Nothing is sent, posted or deleted without you.
      </Head>

      <Group label="Always on">
        <div className="flex items-center gap-3 px-5 py-3.5">
          <div className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-plum text-white">
            <Compass size={19} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Lemma browser</p>
            <p className="text-[13px] text-ink-3">Reads the web for research, leads, creators and comparisons</p>
          </div>
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-mint-fg">
            <span className="h-2 w-2 rounded-full bg-[#2fa36b]" /> On
          </span>
        </div>
      </Group>

      {error ? (
        <div className="card mb-6 p-5">
          <p className="font-semibold">Couldn't read your connections from Lemma</p>
          <p className="mb-3 text-[13.5px] text-ink-3">{String((error as Error)?.message || error)}</p>
          <button className="btn-soft press" onClick={() => refetch()}>
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : (
        <>
          <Group label={data ? `Connected in Lemma · ${data.connected.length}` : 'Connected in Lemma'}>
            {isLoading || !data ? (
              <SkeletonRows n={4} />
            ) : data.connected.length ? (
              data.connected.map((c) => <ConnectedApp key={c.id} c={c} />)
            ) : (
              <p className="px-5 py-4 text-[14px] text-ink-3">Nothing connected yet. Connect an app below and it works everywhere in Lemma.</p>
            )}
          </Group>

          {data && data.attention.length > 0 && (
            <Group label="Needs reconnecting">
              {data.attention.map((c) => (
                <div key={c.id} className="flex items-center gap-3 px-5 py-3.5">
                  <Logo c={c} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.title}</p>
                    <p className="text-[13px] text-peach-fg">Signed out. Reconnect so agents can use it again.</p>
                  </div>
                  <ConnectButton orgId={data.orgId} c={c} label="Reconnect" />
                </div>
              ))}
            </Group>
          )}

          {data && data.available.length > 0 && (
            <Group label="More apps in your Lemma org">
              {data.available.map((c) => (
                <div key={c.id} className="flex items-center gap-3 px-5 py-3.5">
                  <Logo c={c} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.title}</p>
                    <p className="truncate text-[13px] text-ink-3">{abilitiesOf(c.id).skills.join(' · ') || c.description || 'Available to connect'}</p>
                  </div>
                  <ConnectButton orgId={data.orgId} c={c} label="Connect" />
                </div>
              ))}
            </Group>
          )}

          <div className="flex items-center justify-between gap-3 px-1 text-[13px] text-ink-3">
            <p>Don't see an app? New apps are added to your Lemma org by an admin.</p>
            <button onClick={() => refetch()} className="press flex flex-none items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold text-ink-2 hover:bg-sunk">
              <RefreshCw size={14} className={cx(isFetching && 'animate-spin')} /> Refresh
            </button>
          </div>
        </>
      )}
    </>
  )
}

function Labs() {
  const s = useStore((x) => x.settings)
  const examples = useStore((x) => x.examples)
  return (
    <>
      <Head title="Labs">Things for trying Piecework out.</Head>
      <Group label="Time">
        <Row title="Speed up time" hint="See pieces arrive without waiting a real minute.">
          <div className="flex gap-1 rounded-full bg-sunk p-1">
            {[60, 10, 3].map((sec) => (
              <button
                key={sec}
                onClick={() => patchSettings({ demoMinuteSec: sec })}
                className={cx('press relative rounded-full px-3 py-1.5 text-[13px] font-semibold', s.demoMinuteSec === sec ? 'pw-ink-glass' : 'hover:bg-white')}
              >
                {sec === 60 ? 'Real' : `${sec}s`}
              </button>
            ))}
          </div>
        </Row>
      </Group>
      {examples && (
        <Group label="Data">
          <Row title="Clear example data" hint="Empties the app so you can start for real.">
            <button
              className="btn-soft press"
              onClick={() => {
                if (confirm('Clear the example tasks and paintings?')) {
                  clearExamples()
                  toast('Cleared. Fresh start.', { emoji: '🧹' })
                }
              }}
            >
              Clear
            </button>
          </Row>
        </Group>
      )}
    </>
  )
}

/* ---------- page ---------- */

export function Settings() {
  const [section, setSection] = useState<Section>(sectionFromHash)
  useEffect(() => {
    const f = () => setSection(sectionFromHash())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  // on phones the sections are a chip row: keep the current one in view (sideways only)
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && el && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = el.offsetLeft - 16
  }, [section])
  const pick = (id: Section) => {
    history.replaceState(null, '', `#/settings/${id}`)
    setSection(id)
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:pt-10">
      <h1 className="font-art mb-5 text-[32px] font-semibold tracking-tight sm:text-[40px] lg:mb-8">Settings</h1>
      <div className="lg:grid lg:grid-cols-[210px_1fr] lg:gap-10">
        <nav ref={navRef} aria-label="Settings sections" className="no-bar -mx-4 mb-6 flex gap-1.5 overflow-x-auto px-4 lg:sticky lg:top-10 lg:mx-0 lg:mb-0 lg:flex-col lg:self-start lg:px-0">
          {SECTIONS.map(({ id, label, icon: I }) => (
            <button
              key={id}
              onClick={() => pick(id)}
              aria-current={section === id ? 'page' : undefined}
              className={cx(
                'press flex flex-none items-center gap-2.5 rounded-full px-4 py-2 text-[14.5px] font-semibold lg:rounded-xl lg:px-3 lg:py-2.5',
                section === id ? 'bg-ink text-white lg:bg-sunk lg:text-ink' : 'bg-card text-ink-2 hover:text-ink lg:bg-transparent lg:hover:bg-sunk/60',
              )}
            >
              <I size={17} strokeWidth={1.9} aria-hidden />
              {label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 max-w-2xl">
          {section === 'general' && <General />}
          {section === 'focus' && <Focus />}
          {section === 'sound' && <Sound />}
          {section === 'connectors' && <Connectors />}
          {section === 'labs' && <Labs />}
          {section === 'updates' && <UpdatesSection />}
          {section === 'skills' && <SkillsSection />}
        </div>
      </div>
    </div>
  )
}
