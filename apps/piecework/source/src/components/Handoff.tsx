import { useState } from 'react'
import { ArrowRight, Loader2 } from 'lucide-react'
import { patchTask } from '@/lib/store'
import { cx } from '@/lib/ui'
import { openJob } from '@/lib/route'
import { AGENTS, agentLabel, isActive, startJob, useJobs, useRefreshJobs, type AgentId } from '@/lib/jobs'
import { toast } from './Toasts'
import type { Task } from '@/lib/types'

const DEPTHS = [
  ['quick', 'Quick', '~5 min'],
  ['standard', 'Standard', '~15 min'],
  ['deep', 'Deep', '~45 min'],
] as const

const STATUS_LABEL: Record<string, string> = { queued: 'Queued', working: 'Working…', needs_you: 'Has a question', ready: 'Ready', filed: 'Filed', failed: 'Failed' }

/** "Get help": the task stays yours; an agent can help with it and report on the Desk. */
export function Handoff({ t }: { t: Task }) {
  const { data: jobs } = useJobs()
  const refresh = useRefreshJobs()
  const [depth, setDepth] = useState<string>('standard')
  const [busy, setBusy] = useState(false)
  const mine = (jobs || []).filter((j) => j.taskId === t.id && j.kind !== 'compare')
  const running = mine.some(isActive)
  const who = t.assignee || ''

  async function start() {
    if (!who || busy) return
    setBusy(true)
    try {
      const id = await startJob(t, who as AgentId, depth)
      refresh()
      toast(`${agentLabel(who)} is helping`, { emoji: '🔎', action: { label: 'Watch', run: () => openJob(id) } })
    } catch (e) {
      console.error('[piecework handoff]', e)
      toast("Couldn't start the agent. Try again?", { emoji: '⚠️' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mb-6">
      <h3 className="mb-0.5 text-[13px] font-black uppercase tracking-wider text-ink-3">Get help</h3>
      <p className="mb-2 text-[13px] font-semibold text-ink-3">It stays your task. A helper works on it and leaves what it found on the Desk.</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Get help">
        <button role="radio" aria-checked={!who} onClick={() => patchTask(t.id, { assignee: null })} className={cx('press rounded-full px-4 py-2 font-bold', !who ? 'pw-ink-glass relative' : 'bg-sunk')}>
          Just me
        </button>
        {(Object.keys(AGENTS) as AgentId[]).map((a) => (
          <button key={a} role="radio" aria-checked={who === a} onClick={() => patchTask(t.id, { assignee: a })} className={cx('press rounded-full px-4 py-2 font-bold', who === a ? 'pw-ink-glass relative' : 'bg-sunk')}>
            {AGENTS[a].emoji} {AGENTS[a].name}
          </button>
        ))}
      </div>

      {who && (
        <div className="mt-3 rounded-2xl bg-card p-3 shadow-[0_1px_0_rgb(42_34_51/.05)]">
          <p className="mb-1.5 text-[13px] font-semibold text-ink-3">{(AGENTS as Record<string, { blurb: string }>)[who]?.blurb}</p>
          <textarea
            value={t.brief || ''}
            onChange={(e) => patchTask(t.id, { brief: e.target.value })}
            rows={5}
            placeholder={'What should it find out? Paste links, list the questions you\'d ask, and say what you\'ll do with the answer.'}
            className="w-full resize-y rounded-xl bg-sunk/60 px-3 py-2.5 font-medium outline-none placeholder:text-ink-3 focus:bg-sunk"
            aria-label="Brief for the agent"
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {DEPTHS.map(([id, label, time]) => (
              <button key={id} onClick={() => setDepth(id)} className={cx('press rounded-full px-3 py-1.5 text-[13.5px] font-bold', depth === id ? 'bg-ink text-white' : 'bg-sunk text-ink-2')}>
                {label} <span className="font-semibold opacity-60">{time}</span>
              </button>
            ))}
            <button onClick={start} disabled={busy || running} className="btn-primary press ml-auto min-h-10! px-4! text-[14px]">
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}
              {running ? 'Helping…' : mine.length ? 'Ask again' : 'Ask for help'}
            </button>
          </div>
        </div>
      )}

      {mine.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5">
          {mine.map((j) => (
            <li key={j.id}>
              <button onClick={() => openJob(j.id)} className="press flex w-full items-center gap-3 rounded-2xl border border-line px-3.5 py-2.5 text-left hover:bg-card">
                <span aria-hidden>{j.agent === 'compare' ? '⚖️' : '🔎'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{`${agentLabel(j.agent)}'s report`}</span>
                  <span className="block text-[12.5px] font-bold text-ink-3">{STATUS_LABEL[j.status] || j.status}</span>
                </span>
                <ArrowRight size={16} className="text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
