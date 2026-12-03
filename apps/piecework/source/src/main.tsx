import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BarChart3, CalendarDays, ListTodo, Timer, Inbox, SlidersHorizontal } from 'lucide-react'
import { bootTimer, fmt, minuteMs, remaining, useNow } from './lib/timer'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthGuard } from 'lemma-sdk/react'
import { exampleState, hydrate, useStore } from './lib/store'
import { startSync } from './lib/sync'
import { lemma } from './lemma-client'
import { cx } from './lib/ui'
import { go, parse, closeTask, type Page } from './lib/route'
import { canWalk, prefetchMuseum, walking } from './lib/museum'
import { LiquidNavbar, type LiquidNavItem } from './components/ui/liquid-glass-navbar'
import { Today } from './app/Today'
import { Todo } from './app/Todo'
import { Focus } from './app/Focus'
import { Log } from './app/Log'
import { Gallery } from './app/Gallery'
import { Desk } from './app/Desk'
import { useJobs } from './lib/jobs'
import { Settings } from './app/Settings'
import { TaskSheet } from './app/TaskSheet'
import { Toasts } from './components/Toasts'
import { AskChat } from './components/AskChat'
import { Onboarding, useAskKey } from './onboarding'
import './styles.css'

const ico = (I: typeof Timer) => <I size={18} strokeWidth={1.9} aria-hidden />

// Each tab plays its own little scene when tapped (the navbar's fx).
const NAV: { page: Page; item: LiquidNavItem; wide: boolean }[] = [
  { page: 'today', item: { label: 'Today', icon: ico(CalendarDays), fx: 'pop' }, wide: false },
  { page: 'todo', item: { label: 'To-do', icon: ico(ListTodo), fx: 'wave' }, wide: false },
  { page: 'focus', item: { label: 'Focus', icon: ico(Timer), fx: 'spin' }, wide: false },
  { page: 'desk', item: { label: 'Desk', icon: ico(Inbox), fx: 'drop' }, wide: false },
  { page: 'log', item: { label: 'Log', icon: ico(BarChart3), fx: 'glow' }, wide: false },
  // Settings sits in the pill on wide screens; on phones it's the gear on the Log page
  { page: 'settings', item: { label: 'Settings', icon: ico(SlidersHorizontal), fx: 'spin' }, wide: true },
]

/** pages painted on the dark gallery wall get the dark water */
const DARK: Page[] = ['focus', 'gallery']

function useWide() {
  const q = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const f = () => setWide(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return wide
}

function TimerPill({ onPage }: { onPage: Page }) {
  const t = useStore((s) => s.timer)
  const now = useNow(t.status === 'running', 500)
  if (t.status === 'idle' || onPage === 'focus') return null
  const rem = remaining(t, now) * (60000 / minuteMs())
  return (
    <button
      onClick={() => go('focus')}
      className="pw-timer press fixed bottom-[92px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-4 py-2.5 font-extrabold text-white shadow-lg"
    >
      <span className={cx('h-2.5 w-2.5 rounded-full', t.mode === 'focus' ? 'bg-peach' : 'bg-mint', t.status === 'running' && 'animate-pulse')} />
      <span className="tnum">{fmt(rem)}</span>
      <span className="font-semibold text-white/70">{t.status === 'paused' ? 'paused' : t.mode === 'focus' ? 'focusing' : 'break'}</span>
    </button>
  )
}

function App() {
  const [route, setRoute] = useState(parse)
  const wide = useWide()
  useEffect(() => {
    bootTimer()
    const f = () => setRoute(parse())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const { page, task } = route
  // a new tab opens at its top, not at the scroll position the last tab was left at
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  const typeface = useStore((s) => s.settings.typeface)
  useEffect(() => {
    document.documentElement.dataset.type = typeface
  }, [typeface])
  const surface = useStore((s) => s.settings.surface)
  useEffect(() => {
    document.documentElement.dataset.surface = surface
  }, [surface])

  // Desk gets a dot when something is waiting on you
  const { data: jobs } = useJobs()
  const waiting = (jobs || []).filter((j) => j.status === 'ready' || j.status === 'needs_you').length
  const nav = NAV.filter((n) => wide || !n.wide).map((n) =>
    n.page === 'desk' && waiting
      ? { ...n, item: { ...n.item, icon: <span className="relative inline-grid">{ico(Inbox)}<span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-peach-fg ring-2 ring-white" aria-label={`${waiting} waiting`} /></span> } }
      : n,
  )
  const active = Math.max(0, nav.findIndex((n) => n.page === page))
  const askKey = useAskKey() // the first-day tour writes to Ask's daily thread
  const dark = DARK.includes(page)

  // the 3D museum takes the whole screen and brings its own controls
  const canvases = useStore((s) => s.canvases)
  const satire = useStore((s) => s.settings.satire !== false)
  const walk = walking(page, canvases, satire)
  const hasHung = canvases.some((c) => c.doneAt)
  useEffect(() => {
    if (!hasHung || !canWalk()) return
    const t = setTimeout(prefetchMuseum, 3000)
    return () => clearTimeout(t)
  }, [hasHung])

  return (
    <div className={cx('min-h-dvh', dark && 'bg-wall', page === 'focus' && 'pw-night')}>
      <main className="min-w-0 pb-32">
        {page === 'today' && <Today />}
        {page === 'todo' && <Todo />}
        {page === 'focus' && <Focus />}
        {page === 'log' && <Log />}
        {page === 'desk' && <Desk />}
        {page === 'gallery' && <Gallery />}
        {page === 'settings' && <Settings />}
      </main>

      {/* floating glass pill, all screen sizes */}
      {!walk && (
      <div className="pw-dock pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        <LiquidNavbar
          className={cx('pw-nav pointer-events-auto', dark && 'pw-nav-dark')}
          items={nav.map((n) => n.item)}
          active={active}
          tone={dark ? 'dark' : 'light'}
          onChange={(i) => go(nav[i].page)}
        />
      </div>
      )}

      {!walk && <TimerPill onPage={page} />}
      {!DEMO && !walk && <AskChat key={askKey} hidden={!!task} dark={dark} />}
      {task && <TaskSheet id={task} onClose={closeTask} />}
      <Toasts />
      <Onboarding page={page} task={task} />
    </div>
  )
}

const DEMO = new URLSearchParams(location.search).has('demo')

function Loader({ text }: { text: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper text-center">
      <div>
        <div className="mx-auto mb-3 h-10 w-10 rounded-full border-4 border-plum-tint border-t-plum" style={{ animation: 'spin 0.9s linear infinite' }} aria-hidden />
        <p className="font-semibold text-ink-2">{text}</p>
      </div>
    </div>
  )
}

/** Load this person's tasks, log and easel from the pod before showing anything. */
function Boot() {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(DEMO ? 'ready' : 'loading')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (DEMO) {
      hydrate(exampleState())
      return
    }
    let gone = false
    startSync()
      .then(() => !gone && setState('ready'))
      .catch((e) => {
        console.error(e)
        if (!gone) (setErr(String(e?.message || e)), setState('error'))
      })
    return () => void (gone = true)
  }, [])
  if (state === 'loading') return <Loader text="Getting your day…" />
  if (state === 'error')
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
        <div>
          <p className="font-art text-[26px] font-semibold">Couldn't load your day</p>
          <p className="mb-4 text-ink-2">{err}</p>
          <button className="btn-primary press" onClick={() => location.reload()}>Try again</button>
        </div>
      </div>
    )
  return <App />
}

const queryClient = new QueryClient()

// keep one root across hot reloads in dev
const w = window as unknown as { __pwRoot?: ReturnType<typeof createRoot> }
w.__pwRoot ??= createRoot(document.getElementById('root')!)
w.__pwRoot.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {DEMO ? (
        <Boot />
      ) : (
        <AuthGuard client={lemma} loadingFallback={<Loader text="Checking it's you…" />}>
          <Boot />
        </AuthGuard>
      )}
    </QueryClientProvider>
  </React.StrictMode>,
)
