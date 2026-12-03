import type { KeyboardEvent, MouseEvent } from 'react'
import { AGENTS, agentLabel, useJobs } from '@/lib/jobs'
import { openJob } from '@/lib/route'
import { cx } from '@/lib/ui'
import type { JobStatus, Task } from '@/lib/types'

// The task stays yours; an agent only helps. This is the quiet tag that says which
// agent is on it and where its work stands. Tapping it opens that work in the Desk.

const STATE: Partial<Record<JobStatus, string>> = {
  queued: 'helping…',
  working: 'helping…',
  needs_you: 'has a question',
  ready: 'done · review',
}

export function HelperTag({ task, className }: { task: Task; className?: string }) {
  const { data: jobs } = useJobs()
  if (!task.assignee) return null
  // jobs come newest first; a bake-off isn't the helper's own run
  const job = jobs?.find((j) => j.taskId === task.id && j.kind !== 'compare')
  const agent = (AGENTS as Record<string, { name: string; emoji: string }>)[task.assignee]
  const name = agent?.name || agentLabel(task.assignee)
  const state = job ? STATE[job.status] : undefined
  const open = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation()
    e.preventDefault()
    openJob(job?.id ?? null)
  }
  // a span, not a button: it sits inside rows that are buttons themselves
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && open(e)}
      onMouseDown={(e) => e.stopPropagation()}
      draggable={false}
      aria-label={`${name}${state ? `, ${state}` : ''}. Open in Desk`}
      className={cx(
        'inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-black/[.05] px-2 py-px align-middle text-[12px] font-bold leading-[18px] opacity-80 hover:bg-black/[.09] hover:opacity-100',
        className,
      )}
    >
      <span aria-hidden>{agent?.emoji || '🤝'}</span>
      {name}
      {state && <span className={cx('font-semibold', job?.status === 'needs_you' && 'text-butter-fg')}>· {state}</span>}
    </span>
  )
}
