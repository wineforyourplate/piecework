import { useQuery, useQueryClient } from '@tanstack/react-query'
import { lemma } from '@/lemma-client'
import { isoDay } from './store'
import type { Job, JobStatus, Task } from './types'

// Agent work lives in the `jobs` table (RLS: only your own rows). An agent run
// writes its progress and result to its row; the app only reads, starts runs
// and files results.

const J = 'jobs'
type Row = Record<string, any>

export const AGENTS = {
  researcher: { name: 'Researcher', emoji: '🔎', blurb: 'Reads the web with a team of scouts and leaves a cited, visual report.' },
} as const
export type AgentId = keyof typeof AGENTS

export const agentLabel = (a: string) =>
  a === 'claude' ? 'Researcher' : a === 'compare' ? 'Bake-off' : (AGENTS as Record<string, { name: string }>)[a]?.name || a

const fromRow = (r: Row): Job => ({
  id: String(r.id),
  taskId: r.task_id ?? null,
  agent: r.agent || 'researcher',
  kind: r.kind || 'research',
  title: r.title || 'Untitled',
  status: (r.status || 'queued') as JobStatus,
  depth: r.depth || 'standard',
  brief: r.brief || '',
  progress: Array.isArray(r.progress) ? r.progress : [],
  question: r.question ?? null,
  summary: r.summary ?? null,
  resultMd: r.result_md ?? null,
  stats: r.stats ?? null,
  filePath: r.file_path ?? null,
  conversationId: r.conversation_id ?? null,
  startedAt: r.started_at ?? null,
  finishedAt: r.finished_at ?? null,
  createdAt: r.created_at || new Date().toISOString(),
  error: r.error ?? null,
})

export const isActive = (j: Job) => j.status === 'queued' || j.status === 'working'

/** All your jobs, newest first. Polls while anything is running. */
export function useJobs() {
  return useQuery({
    queryKey: ['jobs'],
    queryFn: async () => {
      const rows = (await lemma.records.listAll(J)) as Row[]
      return rows.map(fromRow).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    },
    refetchInterval: (q) => ((q.state.data as Job[] | undefined)?.some(isActive) ? 6000 : 45000),
    refetchOnWindowFocus: true,
  })
}

export function useRefreshJobs() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['jobs'] })
}

function contextLine() {
  const d = new Date()
  const day = d.toLocaleDateString('en-GB', { weekday: 'short' })
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  return `[context: today ${isoDay()} (${day}), now ${d.toTimeString().slice(0, 5)}, timezone ${tz}]`
}

/** Hand a task to an agent: make the job row, open the agent's conversation and send the brief. */
export async function startJob(task: Task, agent: AgentId, depth: string) {
  const brief = (task.brief || '').trim() || task.title
  const job = (await lemma.records.create(J, {
    task_id: task.id,
    agent,
    kind: 'research',
    title: task.title,
    status: 'queued',
    depth,
    brief,
    progress: [],
  })) as Row
  const jobId = String(job.id)
  const conv = await lemma.conversations.createForAgent(agent, { title: `Job · ${task.title}`.slice(0, 120) })
  await lemma.records.update(J, jobId, { conversation_id: String(conv.id) })
  await lemma.conversations.messages.send(String(conv.id), {
    content: `${contextLine()}
New research job.

job_id: ${jobId}
task_id: ${task.id}
task: ${task.title}
depth: ${depth}

Brief:
${brief}

Follow your method and the playbook that fits. Keep the job row updated as you go, and finish by setting it to ready with the full report.`,
  })
  return jobId
}

export const setJobStatus = (id: string, status: JobStatus) => lemma.records.update(J, id, { status })
export const removeJob = (id: string) => lemma.records.delete(J, id)
