import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, Check, CircleDashed, ExternalLink, FolderCheck, Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { useStore } from '@/lib/store'
import { cx, hueVar } from '@/lib/ui'
import { openJob, openTask, parse } from '@/lib/route'
import { agentLabel, isActive, removeJob, setJobStatus, useJobs, useRefreshJobs } from '@/lib/jobs'
import type { Hue, Job, Task } from '@/lib/types'
import { ReportBody, outline, parseReport } from '@/components/Report'
import { toast } from '@/components/Toasts'

const STATUS: Record<Job['status'], { label: string; cls: string; dot: string }> = {
  queued: { label: 'Queued', cls: 'bg-sunk text-ink-2', dot: 'bg-ink-3' },
  working: { label: 'In progress', cls: 'bg-butter text-butter-fg', dot: 'bg-butter-fg' },
  needs_you: { label: 'Question for you', cls: 'bg-peach text-peach-fg', dot: 'bg-peach-fg' },
  ready: { label: 'Done · to review', cls: 'bg-mint text-mint-fg', dot: 'bg-mint-fg' },
  filed: { label: 'Reviewed', cls: 'bg-sunk text-ink-2', dot: 'bg-line-2' },
  failed: { label: 'Stopped partway', cls: 'bg-rose text-rose-fg', dot: 'bg-rose-fg' },
}

/** the four piles a person thinks in */
type Pile = 'all' | 'you' | 'progress' | 'done'
const PILES: { id: Pile; label: string; has: (j: Job) => boolean }[] = [
  { id: 'all', label: 'All', has: () => true },
  { id: 'you', label: 'Needs you', has: (j) => j.status === 'needs_you' || j.status === 'ready' || j.status === 'failed' },
  { id: 'progress', label: 'In progress', has: (j) => j.status === 'queued' || j.status === 'working' },
  { id: 'done', label: 'Reviewed', has: (j) => j.status === 'filed' },
]
type Sort = 'new' | 'old' | 'task'

const took = (j: Job) => {
  if (!j.startedAt || !j.finishedAt) return null
  const m = Math.round((new Date(j.finishedAt).getTime() - new Date(j.startedAt).getTime()) / 60000)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
const assignedAt = (j: Job) => j.startedAt || j.createdAt
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date(); y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })
}

function stepProgress(j: Job) {
  if (!j.progress.length) return j.status === 'queued' ? 0.04 : 0.1
  const done = j.progress.filter((s) => s.state === 'done').length
  const doing = j.progress.some((s) => s.state === 'doing') ? 0.5 : 0
  return Math.min(0.97, (done + doing) / j.progress.length)
}
const stepsDone = (j: Job) => (j.progress.length ? `${j.progress.filter((s) => s.state === 'done').length} of ${j.progress.length} steps` : null)

/** One line of the journal: when, what, for which task, by whom, and where it stands. */
function Entry({ j, task, showTask = true }: { j: Job; task?: Task; showTask?: boolean }) {
  const st = STATUS[j.status]
  const p = j.resultMd ? parseReport(j.resultMd).props : {}
  const when =
    j.status === 'queued' || j.status === 'working'
      ? stepsDone(j) || 'starting'
      : j.finishedAt
        ? `done ${hhmm(j.finishedAt)}${took(j) ? ` · ${took(j)}` : ''}`
        : null
  return (
    <button onClick={() => openJob(j.id)} className="pw-job press flex w-full gap-3 rounded-lg border border-line bg-white px-3.5 py-3 text-left hover:border-line-2 sm:gap-4 sm:px-4">
      <span className="w-11 shrink-0 pt-0.5 text-[13px] font-bold tabular-nums text-ink-3">{hhmm(assignedAt(j))}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className={cx('mt-[7px] h-2 w-2 shrink-0 rounded-full', st.dot, (j.status === 'working' || j.status === 'queued') && 'animate-pulse')} aria-hidden />
          <span className="line-clamp-2 text-[15.5px] font-extrabold leading-snug">{p.title || j.title}</span>
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-4 text-[12.5px] font-bold">
          {showTask && (
            <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-ink" style={{ background: task ? `color-mix(in srgb, ${hueVar(task.hue)} 60%, white)` : 'var(--color-sunk)' }}>
              {task ? `${task.emoji} ${task.title}` : 'No task'}
            </span>
          )}
          <span className="rounded-md bg-sunk px-1.5 py-0.5 text-ink-2">🔎 {agentLabel(j.agent)}</span>
          {p.skill && <span className="rounded-md bg-sunk px-1.5 py-0.5 text-ink-2">{p.skill}</span>}
          {when && <span className="font-semibold text-ink-3 sm:hidden">{when}</span>}
        </span>
        {j.status === 'needs_you' && j.question && <span className="ml-4 mt-2 block rounded-md bg-peach/50 px-2.5 py-1.5 text-[13.5px] font-semibold">{j.question}</span>}
        {(j.status === 'working' || j.status === 'queued') && (
          <span className="ml-4 mt-2 block h-1 overflow-hidden rounded-full bg-ink/8">
            <span className="block h-full rounded-full bg-butter-fg/70 transition-[width] duration-700" style={{ width: `${stepProgress(j) * 100}%` }} />
          </span>
        )}
      </span>
      <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
        <span className={cx('rounded-md px-1.5 py-0.5 text-[11.5px] font-black', st.cls)}>{st.label}</span>
        {when && <span className="text-[12px] font-semibold text-ink-3">{when}</span>}
      </span>
      <span className={cx('mt-0.5 self-start rounded-md px-1.5 py-0.5 text-[11px] font-black sm:hidden', st.cls)}>{st.label.split(' ·')[0]}</span>
    </button>
  )
}

function Steps({ j }: { j: Job }) {
  const steps = j.progress.length ? j.progress : [{ step: 'Waiting for the agent to start', state: 'doing' as const }]
  return (
    <ol className="mt-2 flex flex-col gap-1">
      {steps.map((s, i) => (
        <li key={i} className="flex items-start gap-3 rounded-xl px-1 py-1.5">
          <span
            className={cx(
              'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full',
              s.state === 'done' ? 'bg-mint text-mint-fg' : s.state === 'doing' ? 'bg-butter text-butter-fg' : 'border-2 border-dashed border-line-2 text-transparent',
            )}
          >
            {s.state === 'done' ? <Check size={13} strokeWidth={3.5} /> : s.state === 'doing' ? <Loader2 size={13} className="animate-spin" /> : <CircleDashed size={12} />}
          </span>
          <span className="min-w-0">
            <span className={cx('block font-bold', s.state === 'todo' && 'text-ink-3')}>{s.step}</span>
            {s.note && <span className="block text-[13.5px] font-medium text-ink-2">{s.note}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Reader({ j, task, onBack }: { j: Job; task?: Task; onBack: () => void }) {
  const refresh = useRefreshJobs()
  const parsed = useMemo(() => (j.resultMd ? parseReport(j.resultMd) : null), [j.resultMd])
  const toc = useMemo(() => (parsed ? outline(parsed.body) : []), [parsed])
  const noop = useCallback(() => {}, [])
  const p = parsed?.props || {}
  const hue: Hue = task?.hue || 'lav'
  const st = STATUS[j.status]

  const props: [string, React.ReactNode][] = [
    ['Status', <span className={cx('rounded-md px-2 py-0.5 text-[13px] font-bold', st.cls)}>{j.status === 'ready' ? 'Ready for review' : st.label}</span>],
    ['Task', task ? <button className="font-semibold underline decoration-line-2 underline-offset-4 hover:decoration-ink" onClick={() => openTask(task.id)}>{task.emoji} {task.title}</button> : <span className="text-ink-3">—</span>],
    ['By', <span className="font-semibold">{agentLabel(j.agent)}</span>],
    ['Playbook', p.skill ? <span className="rounded-md bg-lav px-2 py-0.5 text-[13px] font-bold text-lav-fg">{p.skill}</span> : null],
    ['Depth', <span className="capitalize">{p.depth || j.depth}</span>],
    ['Asked', <span>{new Date(j.startedAt || j.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{took(j) ? ` · took ${took(j)}` : ''}</span>],
    ['Sources', p.sources ? <span>{p.sources}</span> : null],
    ['Confidence', p.confidence ? <span className="rounded-md bg-mint px-2 py-0.5 text-[13px] font-bold text-mint-fg">{p.confidence}</span> : null],
  ]

  return (
    <article className="pw-reader relative min-h-dvh overflow-hidden bg-card sm:mx-4 sm:mt-4 sm:min-h-0 sm:rounded-2xl sm:border sm:border-line lg:mx-auto lg:max-w-[1180px]">
      <div className="h-28 sm:h-36" style={{ background: `linear-gradient(120deg, ${hueVar(hue)}, color-mix(in srgb, ${hueVar(hue)} 45%, white) 60%, var(--color-sky))` }} />
      <button onClick={onBack} className="press absolute left-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/70 backdrop-blur sm:left-5 sm:top-5" aria-label="Back to Desk">
        <ArrowLeft size={20} />
      </button>
      <div className="mx-auto flex max-w-[1080px] gap-8 px-5 pb-36 sm:px-10">
        <div className="min-w-0 max-w-[760px] flex-1">
          <div className="-mt-10 text-[64px] leading-none" aria-hidden>{p.icon || (j.agent === 'compare' ? '⚖️' : '🔎')}</div>
          <h1 className="font-art mt-3 text-[30px] font-semibold leading-tight tracking-tight sm:text-[40px]">{p.title || j.title}</h1>

          <dl className="mt-5 grid grid-cols-[110px_1fr] gap-y-1 border-b border-line pb-4 text-[14.5px] sm:grid-cols-[150px_1fr]">
            {props.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="py-1 font-semibold text-ink-3">{k}</dt>
                <dd className="py-1">{v}</dd>
              </div>
            ))}
          </dl>

          {j.status === 'needs_you' && j.question && (
            <div className="pw-callout warn mt-5"><span className="pw-callout-ic">🙋</span><p><b>The agent needs you.</b> {j.question}</p></div>
          )}
          {j.status === 'failed' && (
            <div className="pw-callout warn mt-5"><span className="pw-callout-ic">⚠️</span><p><b>This run failed.</b> {j.error || 'No reason given.'}</p></div>
          )}

          {isActive(j) && (
            <section className="mt-6">
              <h2 className="text-[20px] font-extrabold">Working on it</h2>
              <p className="text-ink-2">You can leave this page. It keeps going and lands here when it's ready.</p>
              <Steps j={j} />
            </section>
          )}

          {parsed ? (
            <div className="mt-2"><ReportBody body={parsed.body} onCite={noop} /></div>
          ) : (
            !isActive(j) && <p className="mt-6 text-ink-2">No report on this one yet.</p>
          )}

          {!isActive(j) && j.progress.length > 0 && (
            <details className="pw-steps mt-8">
              <summary className="cursor-pointer font-bold text-ink-3">How the agent worked</summary>
              <Steps j={j} />
            </details>
          )}
        </div>

        {toc.length > 2 && (
          <nav className="sticky top-6 hidden h-max w-48 shrink-0 pt-8 text-[13.5px] xl:block" aria-label="On this page">
            <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-ink-3">On this page</p>
            {toc.map((h) => (
              <a key={h.id} href={'#' + h.id} onClick={(e) => (e.preventDefault(), document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' }))} className="block border-l-2 border-transparent py-1 pl-3 font-semibold text-ink-2 hover:border-plum hover:text-ink">
                {h.label}
              </a>
            ))}
          </nav>
        )}
      </div>

      {/* the dock */}
      <div className="pw-reader-dock pointer-events-none fixed inset-x-0 bottom-[96px] z-20 flex justify-center px-3">
        <div className="pw-strip pointer-events-auto flex gap-1.5 rounded-full p-1.5">
          {j.status === 'ready' && (
            <button className="btn-primary press min-h-10! px-4! text-[14px]" onClick={async () => (await setJobStatus(j.id, 'filed'), refresh(), toast('Marked as reviewed', { emoji: '✅' }))}>
              <FolderCheck size={16} /> Mark reviewed
            </button>
          )}
          {task && <button className="btn-soft press min-h-10! px-4! text-[14px]" onClick={() => openTask(task.id)}>Open task</button>}
          {isActive(j) && <button className="btn-soft press min-h-10! px-4! text-[14px]" onClick={() => refresh()}><RefreshCw size={15} /> Refresh</button>}
          {p.url && <a className="btn-soft press min-h-10! px-4! text-[14px]" href={p.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Source</a>}
          <button
            className="press grid h-10 w-10 place-items-center rounded-full text-ink-3 hover:bg-rose hover:text-rose-fg"
            aria-label="Delete this report"
            onClick={async () => {
              if (!confirm(`Delete "${j.title}" from your Desk? The file in /me stays.`)) return
              await removeJob(j.id)
              refresh()
              onBack()
            }}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
    </article>
  )
}

export function Desk() {
  const { data: jobs, isLoading, error } = useJobs()
  const tasks = useStore((s) => s.tasks)
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  const [pile, setPile] = useState<Pile>('all')
  const [sort, setSort] = useState<Sort>('new')
  const sel = parse().job
  const all = (jobs || []).filter((j) => j.kind !== 'compare')
  const current = (jobs || []).find((j) => j.id === sel)

  if (current) return <Reader key={current.id} j={current} task={current.taskId ? byId.get(current.taskId) : undefined} onBack={() => openJob(null)} />

  const shown = all
    .filter(PILES.find((x) => x.id === pile)!.has)
    .sort((a, b) => (sort === 'old' ? (assignedAt(a) < assignedAt(b) ? -1 : 1) : assignedAt(a) < assignedAt(b) ? 1 : -1))

  // group by day, or by task
  const groups: { key: string; label: React.ReactNode; items: Job[] }[] = []
  for (const j of shown) {
    const t = j.taskId ? byId.get(j.taskId) : undefined
    const key = sort === 'task' ? j.taskId || 'none' : dayLabel(assignedAt(j))
    let g = groups.find((x) => x.key === key)
    if (!g) {
      const label =
        sort === 'task' ? (
          t ? (
            <button className="inline-flex items-center gap-2 normal-case tracking-normal text-ink hover:underline" onClick={() => openTask(t.id)}>
              <span className="grid h-6 w-6 place-items-center rounded-md text-[14px]" style={{ background: hueVar(t.hue) }}>{t.emoji}</span>
              <span className="text-[15px] font-extrabold">{t.title}</span>
            </button>
          ) : 'No task'
        ) : key
      g = { key, label, items: [] }
      groups.push(g)
    }
    g.items.push(j)
  }

  const count = (id: Pile) => all.filter(PILES.find((x) => x.id === id)!.has).length

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 lg:pt-10">
      <h1 className="text-[30px] font-black tracking-tight sm:text-[36px]">Desk</h1>
      <p className="mb-5 text-[15px] font-semibold text-ink-2">Everything your agents worked on, with the task it was for.</p>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Show">
          {PILES.map((x) => (
            <button key={x.id} role="tab" aria-selected={pile === x.id} onClick={() => setPile(x.id)} className={cx('press rounded-lg px-3 py-1.5 text-[14px] font-bold', pile === x.id ? 'bg-ink text-white' : 'border border-line bg-white text-ink-2')}>
              {x.label} <span className="opacity-60">{count(x.id)}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[13.5px] font-bold text-ink-3">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-lg border border-line bg-white px-2 py-1.5 font-bold text-ink outline-none">
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="task">By task</option>
          </select>
        </label>
      </div>

      {isLoading && <div className="h-24 animate-pulse rounded-lg border border-line bg-white" />}
      {error && <div className="rounded-lg border border-line bg-white p-4 font-semibold text-rose-fg">Couldn't load your Desk. {String((error as Error).message || error)}</div>}
      {!isLoading && !error && !all.length && (
        <div className="grid place-items-center gap-2 rounded-lg border border-line bg-white px-6 py-12 text-center">
          <span className="text-4xl" aria-hidden>🗂️</span>
          <p className="text-[18px] font-extrabold">Nothing here yet</p>
          <p className="text-ink-2">Open any task and ask the Researcher to help. What it does shows up here, under that task.</p>
        </div>
      )}
      {!isLoading && !!all.length && !shown.length && <p className="py-10 text-center font-semibold text-ink-3">Nothing in this pile.</p>}

      {groups.map((g) => (
        <section key={g.key} className="mb-6">
          <h2 className="mb-2 text-[13px] font-black uppercase tracking-wider text-ink-3">{g.label}</h2>
          <div className="flex flex-col gap-2">
            {g.items.map((j) => <Entry key={j.id} j={j} task={j.taskId ? byId.get(j.taskId) : undefined} showTask={sort !== 'task'} />)}
          </div>
        </section>
      ))}
    </div>
  )
}
