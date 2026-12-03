// Shapes mirror the planned Lemma tables (see DESIGN.md §Resource map), so the
// localStorage store can be swapped for LemmaClient records without touching screens.

/** to do → on it → done. `done` stays the truth for done; `doing` marks the one you're in the middle of. */
export type Status = 'todo' | 'doing' | 'done'

export type Hue = 'lav' | 'peach' | 'mint' | 'sky' | 'butter' | 'rose' | 'sage'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface Note {
  id: string
  text: string
  at: string // ISO
  /** a "note for next time": shown first thing when this task's next session starts */
  next: boolean
  /** set once it has been read at the start of a later session */
  seenAt?: string
}

export interface Task {
  id: string
  title: string
  emoji: string
  hue: Hue
  /** yyyy-mm-dd, or null for Someday */
  day: string | null
  /** minutes from midnight, or null for "anytime" that day */
  start: number | null
  minutes: number
  subtasks: Subtask[]
  notes: Note[]
  done: boolean
  doneAt?: string
  /** "on it": started, not finished */
  doing: boolean
  /** focused minutes spent on this task, all sessions */
  focused: number
  createdAt: string
  /** handed to an agent (e.g. 'researcher'); empty means it's yours */
  assignee?: string | null
  /** what the agent should do: the task's description */
  brief?: string
  /** place in the Doc view; tasks without one sort by when they were made */
  rank?: number
}

/** One revealed jigsaw piece: which minute of which task paid for it */
export interface Piece {
  i: number // piece index in the cut
  at: string
  taskId: string | null
  taskTitle: string
}

export interface Canvas {
  id: string
  paintingId: string
  startedAt: string
  pieces: Piece[]
  doneAt?: string
  /** a mystery canvas: its own grid (cols, rows) and a random tile order. Older canvases
   *  don't have one and keep the painting's original cut and edges-first order. */
  grid?: [number, number]
}

export type Mode = 'focus' | 'short' | 'long'

export interface TimerState {
  mode: Mode
  status: 'idle' | 'running' | 'paused'
  taskId: string | null
  /** total length of this round in ms */
  planned: number
  /** ms already elapsed before the current run segment */
  banked: number
  /** epoch ms when the current running segment started */
  since: number | null
  /** focus rounds finished today (drives the long break) */
  rounds: number
  /** pieces already paid out for this round */
  paid: number
  /** epoch ms the round began; its minutes are logged on that day, even if it's stopped days later */
  startedAt?: number
}

/** One stretch of focus, for the daily log. The task is optional and can be linked later. */
export interface FocusLog {
  id: string
  day: string // yyyy-mm-dd
  at: string // ISO start
  minutes: number
  taskId: string | null
  /** kept so the log still reads right after a task is deleted */
  taskTitle: string | null
  source: 'timer' | 'manual'
}

export type Typeface = 'calm' | 'editorial' | 'rounded'

export type TickStyle = 'wall' | 'pocket' | 'metronome' | 'wood' | 'grandfather' | 'soft'

export interface Settings {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number
  autoBreak: boolean
  tick: boolean
  tickStyle: TickStyle
  tickVolume: number // 0..1
  tickRate: 0.5 | 1 | 2 // ticks per second
  tickTockAlternate: boolean
  tickLastMinutes: number // 0 = whole session
  chime: boolean
  typeface: Typeface
  /** prototype only: one "minute" lasts this many real seconds */
  demoMinuteSec: number
  /** connector ids (gmail, outlook, …) Piecework's agents should leave alone */
  agentOff: string[]
  /** 'glass': lit backdrop, frosted chrome. 'paper': the original flat look. */
  surface: 'glass' | 'paper'
  /** the satire wing: shown in the museum and dealt as mystery paintings */
  satire?: boolean
}

/** One piece of work an agent (or Claude) did for a task. Mirrors the `jobs` table. */
export type JobStatus = 'queued' | 'working' | 'needs_you' | 'ready' | 'filed' | 'failed'
export interface JobStep { step: string; state: 'done' | 'doing' | 'todo'; note?: string }
export interface Job {
  id: string
  taskId: string | null
  agent: string
  kind: string
  title: string
  status: JobStatus
  depth: string
  brief: string
  progress: JobStep[]
  question: string | null
  summary: string | null
  resultMd: string | null
  stats: Record<string, unknown> | null
  filePath: string | null
  conversationId: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  error: string | null
}
