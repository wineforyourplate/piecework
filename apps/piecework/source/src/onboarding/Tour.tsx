import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useConversationMessages } from 'lemma-sdk/react'
import { ClipboardPaste, Loader2, Mic, X } from 'lucide-react'
import { lemma } from '@/lemma-client'
import { activeCanvas, addTask, get, isoDay, patchTask, setTimer, useStore } from '@/lib/store'
import { refreshFromPod } from '@/lib/sync'
import { minuteMs, onTimer, startFocus } from '@/lib/timer'
import { closeTask, go, openTask, type Page } from '@/lib/route'
import { connect, useConnections, type Conn } from '@/lib/connections'
import { useJobs } from '@/lib/jobs'
import { isMystery, paintingById, pieceCount } from '@/lib/paintings'
import { clock, cx, dur, hueVar } from '@/lib/ui'
import { Easel } from '@/components/Easel'
import { toast } from '@/components/Toasts'
import type { Task } from '@/lib/types'
import { DEMO, flushPrefs, patchTour, patchUpdates, setSkills, usePrefs, usePrefsReady, type QuestId, type UpdatePrefs } from './prefs'
import { ALL_SKILLS, CORE_APPS, CREW, MASCOT, QUESTS, RESEARCHER_IMG, SKILLS, STARTERS, demoParse, focusCandidates, helpFits, nextThings, questIndex, type NextThing } from './quests'
import { CLUES, cluesAt, completeQuest, onPayout } from './reward'
import { advance, closeTour, finishTour, fold, isQuest, skip, useTourUi } from './flow'
import { AGENT, askInBackground, contextLine, openAsk, saveThread, savedThread } from './ask'
import { Spotlight } from './Spotlight'
import './onboarding.css'

// The guided first day: Arch walks you through six quests, and each one does the
// real thing in the real app. See pods/piecework/plan/onboarding.html.

const SR: (new () => any) | undefined =
  typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

/* ---------- shared pieces ---------- */

function Bar({ step, pieces }: { step: QuestId | 'finish'; pieces: number }) {
  const done = usePrefs((p) => p.tour.done)
  const pct = step === 'finish' ? 100 : ((questIndex(step) + (done.includes(step) ? 1 : 0.18)) / QUESTS.length) * 100
  const [bump, setBump] = useState(false)
  useEffect(() => onPayout(() => (setBump(true), setTimeout(() => setBump(false), 600))), [])
  return (
    <div className="pw-tour-bar">
      <button className="pw-tour-x press" onClick={closeTour} aria-label="End the tour">
        <X size={22} strokeWidth={2.6} />
      </button>
      <div className="pw-tour-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Tour progress">
        <span style={{ width: `${pct}%` }} />
      </div>
      <span className={cx('pw-tour-count', bump && 'bump')} aria-label={`${pieces} tiles placed`}>
        🧩 {pieces}
      </span>
    </div>
  )
}

function Coach({ children, img = MASCOT, who = 'Arch' }: { children: React.ReactNode; img?: string; who?: string }) {
  return (
    <div className="pw-tour-coach">
      <img src={img} alt={who} width={64} height={64} referrerPolicy="no-referrer" />
      <div className="pw-tour-bubble pop">{children}</div>
    </div>
  )
}

/** A few short lines that arrive one after another (`i` is the order). */
const In = (i: number) => ({ className: 'pw-tour-in', style: { '--i': i } as React.CSSProperties })

function Card({
  step,
  children,
  cta,
  fit,
  reveal,
}: {
  step: QuestId | 'finish' | 'welcome'
  children: React.ReactNode
  cta: React.ReactNode
  /** short card: its own height, centred */
  fit?: boolean
  /** the buttons arrive after this many staggered lines */
  reveal?: number
}) {
  const pieces = usePrefs((p) => p.tour.tiles || 0)
  const title = step === 'welcome' ? 'Welcome to Piecework' : step === 'finish' ? 'First day done' : QUESTS[questIndex(step)].title
  return (
    <div className="pw-tour">
      <div className="pw-tour-scrim" aria-hidden />
      <section
        className={cx('pw-tour-card', fit && 'fit', reveal != null && 'reveal')}
        style={reveal != null ? ({ '--n': reveal } as React.CSSProperties) : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {step !== 'welcome' && <Bar step={step} pieces={pieces} />}
        <div className="pw-tour-body">{children}</div>
        <div className="pw-tour-cta">{cta}</div>
      </section>
    </div>
  )
}

function Skip({ id, label = 'Skip' }: { id: QuestId; label?: string }) {
  return (
    <button className="pw-tour-skip press" onClick={() => skip(id)}>
      {label}
    </button>
  )
}

/** The slim bar shown while you use the real app mid-quest. */
function Mini({ dark, children, actions }: { dark?: boolean; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className={cx('pw-tour-mini', dark && 'dark')} role="dialog" aria-label="First-day tour">
      <img src={MASCOT} alt="Arch" referrerPolicy="no-referrer" />
      <p>{children}</p>
      {actions && <div className="pw-tour-mini-actions">{actions}</div>}
    </div>
  )
}

function Folded({ dark }: { dark?: boolean }) {
  const pieces = usePrefs((p) => p.tour.tiles || 0)
  const step = usePrefs((p) => p.tour.step)
  const n = isQuest(step) ? questIndex(step) + 1 : 0
  return (
    <button className={cx('pw-tour-pill press', dark && 'dark')} onClick={() => fold(false)}>
      <img src={MASCOT} alt="" referrerPolicy="no-referrer" />
      {n ? `Tour · ${n} of ${QUESTS.length}` : 'Tour'} <span className="opacity-60">· 🧩 {pieces}</span>
      <span className="text-plum">Continue</span>
    </button>
  )
}

function TaskRow({ t, picked, onClick, drop, delay = 0 }: { t: Task; picked?: boolean; onClick?: () => void; drop?: boolean; delay?: number }) {
  const today = isoDay()
  const when = t.day && t.day !== today ? (t.day > today ? new Date(t.day + 'T12:00:00').toLocaleDateString([], { weekday: 'short' }) : 'earlier') : t.start !== null ? clock(t.start) : 'anytime'
  const body = (
    <>
      <span className="e" style={{ background: hueVar(t.hue) }} aria-hidden>
        {t.emoji}
      </span>
      <span className="t">
        {t.title}
        <small>
          {when} · {dur(t.minutes)}
        </small>
      </span>
    </>
  )
  const cls = cx('pw-tour-row', picked && 'picked', drop && 'pw-tour-drop')
  const style = drop ? { animationDelay: `${delay}ms` } : undefined
  return onClick ? (
    <button className={cx(cls, 'press')} style={style} onClick={onClick} aria-pressed={picked}>
      {body}
    </button>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  )
}

function Switch({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className="pw-tour-sw press" />
}

/* ---------- 0 · hello ---------- */

function Welcome() {
  const replay = usePrefs((p) => p.tour.paid.length > 0)
  return (
    <Card
      step="welcome"
      fit
      reveal={5}
      cta={
        <>
          <button className="pw-tour-skip" onClick={closeTour}>
            Not now
          </button>
          <button className="pw-tour-btn go" onClick={() => (patchTour((t) => ({ status: 'on', step: 'dump', startedAt: t.startedAt || new Date().toISOString() })), fold(false))}>
            Let’s plan my day
          </button>
        </>
      }
    >
      <div className="pw-tour-hello">
        <img src={MASCOT} alt="Arch, your assistant" width={112} height={112} referrerPolicy="no-referrer" {...In(0)} className="arch pw-tour-in" />
        <h2 {...In(1)}>Hey, I’m Arch 👋</h2>
        <p {...In(2)}>Let’s plan your day in 6 quick quests.</p>
        <p {...In(3)}>Each one drops tiles into a mystery painting.</p>
        <div {...In(4)} className="pw-tour-in mt-4 flex flex-wrap justify-center gap-2">
          {replay && <span className="pw-tour-chip">🧩 Replay</span>}
          <span className="pw-tour-chip">⏱ ~6 min</span>
          <span className="pw-tour-chip">Skip any</span>
        </div>
      </div>
    </Card>
  )
}

/* ---------- 1 · dump your day ---------- */

function DumpQuest() {
  const [text, setText] = useState('')
  const [phase, setPhase] = useState<'input' | 'working' | 'result'>('input')
  const [before, setBefore] = useState<Set<string> | null>(null)
  const [reply, setReply] = useState('')
  const [err, setErr] = useState('')
  const [listening, setListening] = useState(false)
  const [thread, setThread] = useState<string | null>(savedThread)
  const tasks = useStore((s) => s.tasks)
  const box = useRef<HTMLTextAreaElement>(null)
  const pull = useRef<number | undefined>(undefined)
  const rec = useRef<any>(null)
  const today = isoDay()
  const onToday = tasks.filter((t) => t.day === today && !t.done).length
  const fresh = useMemo(() => (before ? tasks.filter((t) => !before.has(t.id)) : []), [tasks, before])

  const chat = useConversationMessages({
    client: lemma,
    podId: lemma.podId,
    agentName: AGENT,
    conversationId: thread,
    enabled: !DEMO && phase === 'working',
    autoResume: false,
    onMessage: (m) => {
      if (m.kind !== 'TOOL_RETURN') return
      clearTimeout(pull.current)
      pull.current = window.setTimeout(() => void refreshFromPod(), 250)
    },
  })

  useEffect(() => () => rec.current?.stop?.(), [])

  async function send() {
    const t = text.trim()
    if (!t) return
    rec.current?.stop?.()
    setErr('')
    setReply('')
    const ids = new Set(get().tasks.map((x) => x.id))
    setBefore(ids)
    setPhase('working')
    const made = () => get().tasks.filter((x) => !ids.has(x.id)).length
    try {
      if (DEMO) {
        // ?demo: no agent call, the tasks are made in this browser
        const parts = demoParse(t)
        for (const p of parts) {
          await new Promise((r) => setTimeout(r, 380))
          addTask({ title: p.title || 'Task', ...p })
        }
        await new Promise((r) => setTimeout(r, 300))
      } else {
        let id = thread
        let conv = null
        if (!id) {
          conv = await chat.createConversation({ title: `Piecework · ${isoDay()}`, agentName: AGENT, podId: lemma.podId })
          id = conv.id
          setThread(id)
          saveThread(id)
          await new Promise((r) => setTimeout(r, 80))
        }
        await chat.sendMessage(`${contextLine()}\n${t}`, { conversationId: id, knownConversation: conv })
        await refreshFromPod()
      }
      if (made() > 0) {
        setPhase('result')
        completeQuest('dump')
      } else {
        setReply(chat.latestAssistantMessage?.text?.trim() || 'I didn’t catch any to-dos there. Try listing them with commas?')
        setPhase('input')
      }
    } catch (e) {
      console.error('[piecework tour] dump', e)
      setErr('Couldn’t reach Arch just now. Try again?')
      setPhase('input')
    }
  }

  function listen() {
    if (!SR) return
    if (listening) return rec.current?.stop?.()
    const r = new SR()
    const base = text ? text.trimEnd() + ', ' : ''
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    r.continuous = true
    r.onresult = (e: any) => setText(base + Array.from(e.results as ArrayLike<any>).map((x: any) => x[0].transcript).join(' '))
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText()
      if (clip.trim()) setText((v) => (v.trim() ? v.trimEnd() + '\n' : '') + clip.trim())
    } catch {
      box.current?.focus()
      toast('Paste with ⌘V or Ctrl+V', { emoji: '📋' })
    }
  }

  if (phase === 'result') {
    const allToday = fresh.every((t) => t.day === today)
    return (
      <Card step="dump" cta={<button className="pw-tour-btn mint" onClick={advance}>Nice. Next quest</button>}>
        <Coach>
          Done: <b>{fresh.length} {fresh.length === 1 ? 'task' : 'tasks'}</b> on {allToday ? <b>Today</b> : 'your list'}. I gave times to the ones you timed. <b>Ask</b> does this anytime.
        </Coach>
        {fresh.map((t, i) => (
          <TaskRow key={t.id} t={t} drop delay={i * 140} />
        ))}
      </Card>
    )
  }

  const working = phase === 'working'
  return (
    <Card
      step="dump"
      cta={
        <>
          <Skip id="dump" />
          <button className="pw-tour-btn go" disabled={!text.trim() || working} onClick={send}>
            {working ? (
              <>
                <Loader2 size={18} className="animate-spin" /> Planning…
              </>
            ) : (
              'Make it my day'
            )}
          </button>
        </>
      }
    >
      <Coach>
        {working ? (
          <>
            Reading your list<span className="pw-dot">.</span>
            <span className="pw-dot" style={{ animationDelay: '.15s' }}>.</span>
            <span className="pw-dot" style={{ animationDelay: '.3s' }}>.</span>
          </>
        ) : reply ? (
          reply
        ) : (
          <>
            What’s on your plate today? <b>Dump it all</b>, messy is fine.
          </>
        )}
      </Coach>
      <textarea
        ref={box}
        value={text}
        onChange={(e) => setText(e.target.value)}
        readOnly={working}
        placeholder="call Rohan about the pilot 30m, deck for Friday, gym 7pm, reply to Arjun"
        className="pw-tour-input"
        aria-label="Everything on your plate today"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send()
        }}
      />
      <div className="mt-2.5 flex flex-wrap gap-2">
        {SR && (
          <button className={cx('pw-tour-chip press', listening && 'on')} onClick={listen} disabled={working}>
            <Mic size={15} /> {listening ? 'Listening… tap to stop' : 'Say it'}
          </button>
        )}
        <button className="pw-tour-chip press" onClick={paste} disabled={working}>
          <ClipboardPaste size={15} /> Paste a list
        </button>
      </div>
      {working && fresh.length > 0 && (
        <div className="mt-4">
          {fresh.map((t) => (
            <TaskRow key={t.id} t={t} drop />
          ))}
        </div>
      )}
      {err && <p className="mt-3 text-[14px] font-semibold text-rose-fg">{err}</p>}
      {!working && onToday > 0 && (
        <p className="mt-4 text-[14px] text-ink-3">
          You already have {onToday} on today. Add more, or skip this one.
        </p>
      )}
      {DEMO && <p className="mt-3 text-[12.5px] text-ink-3">Demo: tasks are made in this browser; the assistant isn’t called.</p>}
    </Card>
  )
}

/* ---------- 2 · focus 10 minutes ---------- */

function FocusQuest({ page }: { page: Page }) {
  const timer = useStore((s) => s.timer)
  const tasks = useStore((s) => s.tasks)
  const canvas = useStore(activeCanvas)
  const done = usePrefs((p) => p.tour.done.includes('focus'))
  const ui = useTourUi()
  const cands = useMemo(() => focusCandidates(tasks), [tasks])
  const [pick, setPick] = useState<string | null>(() => cands[0]?.id ?? null)
  const [ended, setEnded] = useState<number | null>(null)
  const busy = timer.status !== 'idle' && timer.mode === 'focus'
  const [phase, setPhase] = useState<'pick' | 'running'>(busy && done ? 'running' : 'pick')
  const picked = tasks.find((t) => t.id === pick)
  useEffect(() => {
    if (pick && !cands.some((c) => c.id === pick)) setPick(cands[0]?.id ?? null)
  }, [cands, pick])

  // a round already going counts
  useEffect(() => {
    if (busy && !done) completeQuest('focus')
  }, [busy, done])

  // when the round ends, come back with the next quest
  useEffect(
    () =>
      onTimer((e) => {
        if (e.type === 'round-end' && e.mode === 'focus') (setEnded(e.pieces), fold(false))
      }),
    [],
  )

  function begin() {
    startFocus(pick)
    setTimer({ planned: 10 * minuteMs() })
    completeQuest('focus')
    setPhase('running')
    go('focus')
  }

  if (phase === 'running') {
    if (ui.mini) return <Folded dark={page === 'focus'} />
    return (
      <Mini
        dark={page === 'focus'}
        actions={
          <>
            {ended === null && (
              <button className="pw-tour-btn soft small" onClick={() => fold(true)}>
                Keep going
              </button>
            )}
            <button className="pw-tour-btn go small" onClick={advance}>
              Next quest
            </button>
          </>
        }
      >
        {ended !== null ? (
          <>
            Round done: <b>{ended} {ended === 1 ? 'tile' : 'tiles'}</b> placed. Next quest?
          </>
        ) : (
          <>
            Each focused minute drops <b>a tile</b>. Keep going, or carry on the tour.
          </>
        )}
      </Mini>
    )
  }

  const painting = canvas ? paintingById(canvas.paintingId) : null
  return (
    <Card
      step="focus"
      cta={
        busy ? (
          <button className="pw-tour-btn mint" onClick={advance}>
            Nice. Next quest
          </button>
        ) : (
          <>
            <Skip id="focus" />
            <button className="pw-tour-btn go" onClick={begin}>
              Start 10 minutes
            </button>
          </>
        )
      }
    >
      <Coach>
        {busy ? (
          <>
            You’re already focusing. <b>That counts.</b>
          </>
        ) : picked ? (
          <>
            Let’s do <b>10 minutes</b> on {picked.title}. Each minute drops a tile. Guess the painting.
          </>
        ) : (
          <>
            Let’s do <b>10 minutes</b>. Each minute drops a tile. Guess the painting.
          </>
        )}
      </Coach>
      {painting && canvas && (
        <div className="mx-auto mb-4 max-w-[300px] overflow-hidden rounded-[14px] bg-wall p-2 shadow-[0_14px_30px_-16px_rgb(31_26_38/.6)]">
          <Easel painting={painting} canvas={canvas} revealed={canvas.pieces.map((p) => p.i)} rounded={10} />
          <p className="font-art mt-1.5 px-1 text-[13px] text-white/75">
            {isMystery(canvas) ? 'Mystery painting' : painting.title} · {canvas.pieces.length} of {pieceCount(painting, canvas)} tiles
          </p>
        </div>
      )}
      {!busy && cands.length > 0 && (
        <>
          <p className="mb-2 text-[13px] font-semibold uppercase tracking-[.08em] text-ink-3">On</p>
          {cands.map((t) => (
            <TaskRow key={t.id} t={t} picked={t.id === pick} onClick={() => setPick(t.id === pick ? null : t.id)} />
          ))}
        </>
      )}
    </Card>
  )
}

/* ---------- 3 · check your apps ---------- */

const APP_LINE: Record<string, string> = {
  gmail: 'Reads and drafts mail',
  outlook: 'Reads mail and calendar, drafts replies',
  google_calendar: 'Reads your week',
}

function AppLogo({ c }: { c: Pick<Conn, 'icon' | 'title'> }) {
  const [bad, setBad] = useState(false)
  return c.icon && !bad ? (
    <img src={c.icon} alt="" onError={() => setBad(true)} className="h-9 w-9 flex-none rounded-[10px] border border-line bg-white object-contain p-1" />
  ) : (
    <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-sunk font-bold text-ink-2">{c.title.slice(0, 1)}</span>
  )
}

function AppsQuest() {
  const { data, isLoading, error } = useConnections()
  const [busy, setBusy] = useState<string | null>(null)
  const core = (list: Conn[] | undefined) => (list || []).filter((c) => CORE_APPS.includes(c.id))
  const connected = core(data?.connected)
  const attention = core(data?.attention)
  const available = core(data?.available)
  const others = (data?.connected || []).filter((c) => !CORE_APPS.includes(c.id))
  const any = connected.length > 0

  async function link(c: Conn) {
    if (!data) return
    setBusy(c.id)
    try {
      await flushPrefs() // come back to this quest after Lemma's sign-in
      await connect(data.orgId, c.authConfigId)
    } catch (e) {
      setBusy(null)
      toast(String((e as Error)?.message || e), { emoji: '⚠️' })
    }
  }

  const row = (c: Conn, state: 'ok' | 'reauth' | 'add') => (
    <div key={c.id} className="flex items-center gap-3 px-3.5 py-3">
      <AppLogo c={c} />
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-tight">{c.title}</p>
        <p className="truncate text-[13px] text-ink-3">{state === 'ok' ? c.account?.email || APP_LINE[c.id] : APP_LINE[c.id]}</p>
      </div>
      {state === 'ok' ? (
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-mint-fg">
          <span className="h-2 w-2 rounded-full bg-[#2fa36b]" /> connected
        </span>
      ) : (
        <button className="pw-tour-btn soft small" disabled={!!busy} onClick={() => link(c)}>
          {busy === c.id ? 'Opening…' : state === 'reauth' ? 'Reconnect' : 'Connect'}
        </button>
      )}
    </div>
  )

  return (
    <Card
      step="apps"
      cta={
        <>
          <Skip id="apps" />
          <button className="pw-tour-btn go" onClick={() => (completeQuest('apps'), advance())}>
            Got it
          </button>
        </>
      }
    >
      <Coach>
        {isLoading ? (
          'Checking what you’ve connected in Lemma…'
        ) : any ? (
          <>
            Good news: you’ve already connected these in <b>Lemma</b>. No need to do it again.
          </>
        ) : (
          <>
            Connect mail or calendar and I can <b>read your day</b>. It’s optional.
          </>
        )}
      </Coach>
      <div className="pw-tour-glass overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-3.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-9 w-9 animate-pulse rounded-[10px] bg-sunk" />
                <div className="h-3.5 w-40 animate-pulse rounded bg-sunk" />
              </div>
            ))}
          </div>
        ) : error ? (
          <p className="p-3.5 text-[14px] text-ink-3">Couldn’t read your connections right now. You can check them later in Settings › Connectors.</p>
        ) : connected.length + attention.length + available.length === 0 ? (
          <p className="p-3.5 text-[14px] text-ink-3">Your Lemma org hasn’t added Gmail, Outlook or Calendar yet. An admin can add them.</p>
        ) : (
          <>
            {connected.map((c) => row(c, 'ok'))}
            {attention.map((c) => row(c, 'reauth'))}
            {available.map((c) => row(c, 'add'))}
          </>
        )}
      </div>
      {others.length > 0 && <p className="mt-2 px-1 text-[13.5px] text-ink-3">Also connected: {others.map((c) => c.title).join(', ')}</p>}
      <div className="pw-tour-rule mt-4">
        <div>
          <span aria-hidden>✅</span>
          <span>
            Piecework can <b>read</b> and <b>draft</b>.
          </span>
        </div>
        <div>
          <span aria-hidden>✋</span>
          <span>
            Nothing is sent, posted or deleted <b>without your tap</b>.
          </span>
        </div>
      </div>
      <button className="mt-3 px-1 text-[13.5px] font-semibold text-plum underline-offset-2 hover:underline" onClick={() => (fold(true), go('settings'), setTimeout(() => (location.hash = '#/settings/connectors'), 0))}>
        See every app in Settings › Connectors
      </button>
    </Card>
  )
}

/* ---------- 4 · get help once ---------- */

const findGetHelp = () => {
  const sheet = document.querySelector('.pw-sheet')
  const h = sheet && [...sheet.querySelectorAll('h3')].find((x) => x.textContent?.trim() === 'Get help')
  return h?.parentElement
}
const findDesk = () => document.querySelector('.pw-dock .nimbus-item[aria-label="Desk"]')

function HelpQuest({ task: openId }: { task: string | null }) {
  const tasks = useStore((s) => s.tasks)
  const { data: jobs } = useJobs()
  // only tasks a helper can really take on; errands don't count
  const fits = useMemo(() => helpFits(tasks), [tasks])
  const [pick, setPick] = useState<string | null>(() => fits[0]?.id ?? null)
  // meet the helpers first, then pick something to hand off
  const [phase, setPhase] = useState<'meet' | 'pick' | 'sheet' | 'desk'>('meet')
  const [starter, setStarter] = useState(0)
  const [title, setTitle] = useState('')
  const [back, setBack] = useState(false)
  const seen = useRef<Set<string> | null>(null)
  const prev = useRef<{ id: string; assignee: string | null } | null>(null)
  const opened = useRef(false)
  const t = tasks.find((x) => x.id === pick)

  useEffect(() => {
    if (!pick && fits[0]) setPick(fits[0].id)
  }, [fits, pick])

  const sent = useCallback(() => {
    completeQuest('help')
    prev.current = null
    closeTask()
    setTimeout(() => go('desk'), 0)
    setPhase('desk')
  }, [])

  // the job the person just started from the task sheet
  useEffect(() => {
    if (phase !== 'sheet' || !jobs || !seen.current) return
    if (jobs.some((j) => j.taskId === pick && !seen.current!.has(j.id))) sent()
  }, [jobs, phase, pick, sent])

  // closed the sheet without sending: back to the card, and undo the helper we picked for them
  useEffect(() => {
    if (phase !== 'sheet') return
    if (openId) opened.current = true
    else if (opened.current) {
      undo()
      setBack(true)
      setPhase('pick')
    }
  }, [phase, openId])
  useEffect(() => () => undo(), [])

  // ?demo: don't start a real agent run, just play the rest of the quest
  useEffect(() => {
    if (!DEMO || phase !== 'sheet') return
    const f = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest('button')
      if (b && b.closest('.pw-sheet') && /Ask (for help|again)/.test(b.textContent || '')) {
        e.preventDefault()
        e.stopPropagation()
        toast('Demo: the Researcher would start now', { emoji: '🔎' })
        sent()
      }
    }
    document.addEventListener('click', f, true)
    return () => document.removeEventListener('click', f, true)
  }, [phase, sent])

  function undo() {
    const p = prev.current
    prev.current = null
    const cur = p && get().tasks.find((x) => x.id === p.id)
    if (p && cur && cur.assignee === 'researcher' && !cur.brief) patchTask(p.id, { assignee: p.assignee })
  }

  function openIt(task: Task | undefined = t) {
    if (!task) return
    opened.current = false
    seen.current = new Set((jobs || []).map((j) => j.id))
    prev.current = { id: task.id, assignee: task.assignee ?? null }
    if (task.assignee !== 'researcher') patchTask(task.id, { assignee: 'researcher' })
    setPick(task.id)
    setPhase('sheet')
    openTask(task.id)
  }

  /** Nothing on the list fits: add the ready-made task and hand it off. */
  function tryStarter() {
    const s = STARTERS[starter]
    openIt(addTask({ title: s.title, emoji: s.emoji, hue: s.hue, minutes: s.minutes }))
  }

  function addOne() {
    const s = title.trim()
    if (!s) return
    const n = addTask({ title: s, emoji: '🔎', hue: 'peach', minutes: 45 })
    setPick(n.id)
    setTitle('')
  }

  if (phase === 'sheet')
    return (
      <Spotlight key="sheet" find={findGetHelp}>
        <p>
          It stays <b>your task</b>. Say what you want to know, then tap <b>Ask for help</b>.
        </p>
        <button className="pw-tour-skip press -ml-2 mt-1" onClick={() => (closeTask(), skip('help'))}>
          Skip
        </button>
      </Spotlight>
    )

  if (phase === 'desk')
    return (
      <Spotlight key="desk" find={findDesk} pad={4} radius={999}>
        <p>
          Helpers leave their work <b>here</b>. A dot means something is waiting for you.
        </p>
        <button className="pw-tour-btn go small mt-2 w-full" onClick={advance}>
          Got it
        </button>
      </Spotlight>
    )

  // 1 · you're not working alone: who the helpers are and how handing off works
  if (phase === 'meet')
    return (
      <Card
        step="help"
        fit
        reveal={4}
        cta={
          <>
            <Skip id="help" />
            <button className="pw-tour-btn go" onClick={() => setPhase('pick')}>
              Show me
            </button>
          </>
        }
      >
        <div className="pw-tour-hello">
          <div {...In(0)} className="pw-tour-in pw-tour-crew">
            {CREW.map((c, i) => (
              <figure key={c.name}>
                <img src={c.img} alt="" referrerPolicy="no-referrer" style={{ '--d': `${i * 0.5}s` } as React.CSSProperties} />
                <span>{c.name}</span>
              </figure>
            ))}
          </div>
          <h2 {...In(1)}>You’re not working alone</h2>
          <p {...In(2)}>Hand off a task - they get it halfway there.</p>
          <p {...In(3)}>You just review it and mark it done.</p>
        </div>
      </Card>
    )

  // 2 · pick one to hand off, or try a ready-made one when nothing fits
  const others = fits.filter((c) => c.id !== pick).slice(0, 2)
  return (
    <Card
      step="help"
      fit
      cta={
        <>
          <Skip id="help" label={back ? 'Skip' : 'Not now'} />
          <button className="pw-tour-btn go" onClick={t ? () => openIt() : tryStarter}>
            {t ? 'Hand it off' : 'Try this one'}
          </button>
        </>
      }
    >
      <Coach img={RESEARCHER_IMG} who="Researcher">
        {back ? (
          <>No rush. Send it when you’re ready, or skip this one for later.</>
        ) : t ? (
          <>
            This one’s a good fit - I’ll do the reading, <b>you check it</b>.
          </>
        ) : (
          <>Nothing on your list needs a helper yet - try one of these.</>
        )}
      </Coach>
      {t ? (
        <>
          <TaskRow t={t} picked />
          <div className="pw-tour-glass note">
            🔎 <b>Researcher</b> reads the web, checks each fact and leaves a report on Desk · ~15 min
          </div>
          {others.length > 0 && (
            <>
              <p className="mb-2 mt-4 px-1 text-[12px] font-semibold uppercase tracking-[.1em] text-ink-3">Or pick another</p>
              {others.map((c) => (
                <TaskRow key={c.id} t={c} onClick={() => setPick(c.id)} />
              ))}
            </>
          )}
        </>
      ) : (
        <>
          {STARTERS.map((s, i) => (
            <button key={s.title} className={cx('pw-tour-row press', i === starter && 'picked')} aria-pressed={i === starter} onClick={() => setStarter(i)}>
              <span className="e" style={{ background: hueVar(s.hue) }} aria-hidden>
                {s.emoji}
              </span>
              <span className="t">
                {s.title}
                <small>Researcher · {s.takes}</small>
              </span>
            </button>
          ))}
          <form
            className="mt-1 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              addOne()
            }}
          >
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Or type your own" className="pw-tour-input min-h-0! flex-1 py-2.5!" aria-label="Something to look into" />
            <button className="pw-tour-btn soft small" disabled={!title.trim()}>
              Add
            </button>
          </form>
          <div className="pw-tour-glass note mt-3">It lands on your list and the helper starts. A dot on Desk means it’s ready.</div>
        </>
      )}
    </Card>
  )
}

/* ---------- 5 · pick your skills ---------- */

function SkillsQuest() {
  const saved = usePrefs((p) => p.skills)
  const [on, setOn] = useState<string[]>(() => saved ?? ALL_SKILLS)
  const toggle = (id: string, v: boolean) => setOn((x) => (v ? [...x, id] : x.filter((s) => s !== id)))
  return (
    <Card
      step="skills"
      cta={
        <>
          <Skip id="skills" />
          <button className="pw-tour-btn go" onClick={() => (setSkills(ALL_SKILLS.filter((s) => on.includes(s))), completeQuest('skills'), advance())}>
            {on.length ? `Use these ${on.length}` : 'Suggest none'}
          </button>
        </>
      }
    >
      <Coach>
        I’m one assistant with <b>skills</b>. Pick what I should suggest. I remember everything in one place.
      </Coach>
      {SKILLS.map((s) => (
        <label key={s.id} className="pw-tour-row cursor-pointer">
          <span className="e bg-white/60" aria-hidden>
            {s.emoji}
          </span>
          <span className="t">
            {s.name}
            <small>{s.line}</small>
          </span>
          <Switch on={on.includes(s.id)} set={(v) => toggle(s.id, v)} label={s.name} />
        </label>
      ))}
      <p className="mt-2 px-1 text-[13.5px] text-ink-3">All six are always there when you ask. This only changes what I suggest, and costs nothing until used.</p>
    </Card>
  )
}

/* ---------- 6 · your daily update ---------- */

export function hm12(at: string) {
  const [h, m] = at.split(':').map(Number)
  return clock(h * 60 + m)
}

function UpdatesQuest() {
  const saved = usePrefs((p) => p.updates)
  const [u, setU] = useState<UpdatePrefs>(saved)
  const rows: { key: string; emoji: string; title: string; hint: string; on: boolean; set: (v: boolean) => void }[] = [
    { key: 'morning', emoji: '☀️', title: 'Morning plan', hint: `${hm12(u.morning.at)} · what to start with`, on: u.morning.on, set: (v) => setU({ ...u, morning: { ...u.morning, on: v } }) },
    { key: 'evening', emoji: '🌙', title: 'Evening wrap', hint: `${hm12(u.evening.at)} · done, not done, waiting`, on: u.evening.on, set: (v) => setU({ ...u, evening: { ...u.evening, on: v } }) },
    { key: 'friday', emoji: '📅', title: 'Friday review', hint: 'your week in one page', on: u.friday.on, set: (v) => setU({ ...u, friday: { ...u.friday, on: v } }) },
    { key: 'changed', emoji: '🤫', title: 'Only when something changed', hint: 'skips empty days', on: u.onlyChanged, set: (v) => setU({ ...u, onlyChanged: v }) },
    { key: 'away', emoji: '💤', title: 'Pause when I’m away', hint: `after ${u.awayDays} quiet days`, on: u.pauseAway, set: (v) => setU({ ...u, pauseAway: v }) },
  ]
  return (
    <Card
      step="updates"
      cta={
        <>
          <Skip id="updates" />
          <button className="pw-tour-btn go" onClick={() => (patchUpdates(u), completeQuest('updates'), advance())}>
            Sounds good
          </button>
        </>
      }
    >
      <Coach>
        When should I check in? I stay <b>quiet</b> on days you’re not using me.
      </Coach>
      <div className="pw-tour-glass overflow-hidden">
        {rows.map((r) => (
          <label key={r.key} className="flex cursor-pointer items-center gap-3 px-3.5 py-3">
            <span className="text-[19px]" aria-hidden>
              {r.emoji}
            </span>
            <span className="min-w-0 flex-1 font-bold leading-tight">
              {r.title}
              <small className="block text-[13px] font-semibold text-ink-3">{r.hint}</small>
            </span>
            <Switch on={r.on} set={r.set} label={r.title} />
          </label>
        ))}
      </div>
      <p className="mt-2.5 px-1 text-[13.5px] text-ink-3">In the app now. Email or WhatsApp later. Change it anytime in Settings › Updates.</p>
    </Card>
  )
}

/* ---------- the finish line ---------- */

export function runNext(n: NextThing) {
  if (n.kind === 'ask') {
    if (DEMO) toast('Demo: this would go to Arch in Ask', { emoji: '💬' })
    else
      askInBackground(n.prompt)
        .then(() => toast('Arch is on it', { emoji: '💬', action: { label: 'Open Ask', run: openAsk }, ms: 6000 }))
        .catch(() => toast('Couldn’t reach Arch. Try again?', { emoji: '⚠️' }))
  } else if (n.kind === 'help') {
    const t = get().tasks.find((x) => x.id === n.taskId)
    if (t && !t.assignee) patchTask(t.id, { assignee: 'researcher' })
    go('today', n.taskId)
  } else if (n.kind === 'focus') {
    startFocus(n.taskId)
    go('focus')
  } else location.hash = n.hash
}

function Finish() {
  const skills = usePrefs((p) => p.skills)
  const tasks = useStore((s) => s.tasks)
  const canvas = useStore(activeCanvas)
  const { data: conns } = useConnections()
  const { data: jobs } = useJobs()
  const next = useMemo(() => nextThings(tasks, conns, skills ?? ALL_SKILLS, jobs || []), [tasks, conns, skills, jobs])
  const painting = canvas ? paintingById(canvas.paintingId) : null
  const tourPieces = canvas ? canvas.pieces.filter((p) => p.taskTitle.startsWith('First day')).map((p) => p.i) : []
  // the payoff is tiles placed and a clue unlocked; a first day can't finish a painting
  const total = painting ? pieceCount(painting, canvas) : 0
  const placed = canvas?.pieces.length ?? 0
  const clues = total ? cluesAt(placed, total) : 0
  const toNext = clues < CLUES.length ? Math.ceil(CLUES[clues] * total) - placed : 0
  return (
    <Card
      step="finish"
      cta={
        <button className="pw-tour-btn go" onClick={() => (finishTour(), go('today'))}>
          Go to my day
        </button>
      }
    >
      <div className="pt-2 text-center">
        {painting && canvas && (
          <div className="mx-auto max-w-[320px] overflow-hidden rounded-[14px] bg-wall p-2 shadow-[0_18px_36px_-18px_rgb(31_26_38/.7)]">
            <Easel painting={painting} canvas={canvas} revealed={canvas.pieces.map((p) => p.i)} fresh={tourPieces[tourPieces.length - 1] ?? null} rounded={10} />
          </div>
        )}
        <h2 className="font-art mt-4 text-[28px] font-semibold leading-tight tracking-tight">{clues ? (clues === 1 ? 'Your first clue is in.' : `Clue ${clues} is in.`) : placed ? `${placed} tiles placed.` : 'You’re set.'}</h2>
        {total > 0 && (
          <p className="mx-auto mt-1 max-w-[340px] text-[15px] text-ink-2">
            {placed} of {total} tiles placed{toNext > 0 ? ` · ${toNext} more to ${clues ? 'the next clue' : 'your first clue'}` : ''}.
          </p>
        )}
        {painting && clues > 0 && isMystery(canvas) && (
          <div className="mx-auto mt-3 max-w-[340px] rounded-[14px] bg-wall px-4 py-3 text-left text-[#fbf7f2]">
            <p className="text-[11.5px] font-bold uppercase tracking-[.1em] text-peach">Clue {clues}</p>
            <p className="font-art text-[17px] leading-snug">{painting.clues[clues - 1]}</p>
            <button className="mt-1 text-[13.5px] font-semibold text-white/75 hover:text-white" onClick={() => (finishTour(), go('focus'))}>
              Think you know it? Take a guess on Focus ›
            </button>
          </div>
        )}
        <p className="mx-auto mt-3 max-w-[340px] text-[15px] font-semibold text-ink">Here are 5 things to do next, from your own day:</p>
      </div>
      <div className="mt-3">
        {next.map((n) => (
          <button key={n.id} className="pw-tour-row press" onClick={() => (finishTour(), runNext(n))}>
            <span className="e bg-white/60" aria-hidden>
              {n.emoji}
            </span>
            <span className="t">{n.text}</span>
            <span className="text-[13px] font-bold text-plum">{n.kind === 'ask' ? 'Ask' : n.kind === 'help' ? 'Get help' : n.kind === 'focus' ? 'Start' : 'Open'}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}

/* ---------- the tour ---------- */

export function Tour({ page, task }: { page: Page; task: string | null }) {
  const ready = usePrefsReady()
  const tour = usePrefs((p) => p.tour)
  const ui = useTourUi()
  // ?tour opens it again from the start (handy for demos)
  useEffect(() => {
    if (!ready || !new URLSearchParams(location.search).has('tour')) return
    patchTour({ status: 'on', step: 'welcome' })
  }, [ready])
  if (!ready) return null
  if (tour.status === 'new') return <Welcome />
  if (tour.status !== 'on') return null
  const step = tour.step
  // mid-quest app use: folded to a pill (focus and help draw their own)
  if (ui.mini && step !== 'focus') return <Folded dark={page === 'focus' || page === 'gallery'} />
  switch (step) {
    case 'welcome':
      return <Welcome />
    case 'dump':
      return <DumpQuest />
    case 'focus':
      return <FocusQuest page={page} />
    case 'apps':
      return <AppsQuest />
    case 'help':
      return <HelpQuest task={task} />
    case 'skills':
      return <SkillsQuest />
    case 'updates':
      return <UpdatesQuest />
    case 'finish':
      return <Finish />
    default:
      return null
  }
}
