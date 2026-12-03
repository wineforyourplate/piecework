import { addDays, isoDay } from '@/lib/store'
import type { Conn } from '@/lib/connections'
import type { Hue, Job, Task } from '@/lib/types'
import type { QuestId } from './prefs'

// What the first-day tour is made of, and the small judgement calls it makes
// from the person's own tasks: which task to focus on, which one a helper can
// take, and the five things to do next.

export const MASCOT = 'https://lemma.work/teammates/cast/arch-sm.webp'

export const QUESTS: { id: QuestId; title: string; teaches: string; emoji: string }[] = [
  { id: 'dump', title: 'Dump your day', teaches: 'Ask turns a messy list into tasks', emoji: '🗒️' },
  { id: 'focus', title: 'Focus 10 min', teaches: 'each focused minute drops a tile', emoji: '⏱️' },
  { id: 'apps', title: 'Check your apps', teaches: 'what Piecework can and can’t do', emoji: '🔌' },
  { id: 'help', title: 'Get help once', teaches: 'helpers work, you keep the task', emoji: '🔎' },
  { id: 'skills', title: 'Pick your skills', teaches: 'one assistant, many skills', emoji: '🧰' },
  { id: 'updates', title: 'Your daily update', teaches: 'when you hear from Piecework', emoji: '☀️' },
]
export const questIndex = (id: QuestId) => QUESTS.findIndex((q) => q.id === id)
export const questTitle = (id: QuestId) => QUESTS.find((q) => q.id === id)?.title || id

/** The six skills published to the pod's /skills, each in one plain line. */
export const SKILLS: { id: string; emoji: string; name: string; line: string }[] = [
  { id: 'cite-sources', emoji: '🔗', name: 'Sources you can check', line: 'Every fact in a report links to where it came from' },
  { id: 'diagrams', emoji: '🧭', name: 'Explain it visually', line: 'A diagram or chart when a picture says it faster' },
  { id: 'slides', emoji: '🎞️', name: 'Decks', line: 'A slide deck from a short brief, as PDF or PowerPoint' },
  { id: 'documents', emoji: '📄', name: 'Reports and docs', line: 'A polished write-up as PDF or Word' },
  { id: 'inbox-triage', emoji: '✉️', name: 'Inbox help', line: 'Sorts Gmail or Outlook and drafts replies for you to send' },
  { id: 'daily-update', emoji: '☀️', name: 'Daily update', line: 'A short morning plan and evening wrap of your day' },
]
export const ALL_SKILLS = SKILLS.map((s) => s.id)

/** The apps the tour cares about: mail and calendar. */
export const CORE_APPS = ['gmail', 'outlook', 'google_calendar']

const MAIL = (c: { connected: Conn[] } | undefined) => !!c?.connected.some((x) => x.id === 'gmail' || x.id === 'outlook')
const CAL = (c: { connected: Conn[] } | undefined) => !!c?.connected.some((x) => x.id === 'google_calendar' || x.id === 'outlook')

const open = (tasks: Task[]) => {
  const today = isoDay()
  return tasks.filter((t) => !t.done && (t.day === null || t.day >= addDays(today, -7)))
}
const todayFirst = (a: Task, b: Task) => {
  const today = isoDay()
  const k = (t: Task) => (t.day === today ? 0 : t.day && t.day > today ? 1 : 2)
  return k(a) - k(b) || (a.start ?? 9999) - (b.start ?? 9999)
}

const NOT_DESK_WORK = /\b(gym|walk|lunch|dinner|breakfast|sleep|nap|run|yoga|workout|commute|shower)\b/i
const bucket = (t: Task) => {
  const today = isoDay()
  return t.day === today ? 0 : t.day && t.day > today ? 1 : 2
}

/** A short task to try focus on: today's desk work, shortest first, never one a helper has. */
export function focusCandidates(tasks: Task[]) {
  return open(tasks)
    .filter((t) => !t.assignee && !NOT_DESK_WORK.test(t.title))
    .sort((a, b) => bucket(a) - bucket(b) || Number(isNew(b)) - Number(isNew(a)) || a.minutes - b.minutes)
    .slice(0, 4)
}
/** made in the last hour: likely what they just dumped */
const isNew = (t: Task) => Date.now() - Date.parse(t.createdAt) < 3600_000

const RESEARCHY = /\b(research|review|compare|look into|find|scout|read|study|analy[sz]e|investigate|check out|competitor|market|options|best|launch|pricing|explore|prep|learn|understand|who|which)\b/i
const PERSONAL = /\b(gym|walk|lunch|dinner|call|meet|meeting|sleep|run|yoga|pay|book|buy|pick up|reply|email|send)\b/i

/** Tasks a helper could do the reading for, best first. */
export function helpCandidates(tasks: Task[]) {
  const score = (t: Task) => (RESEARCHY.test(t.title) ? 3 : 0) + (t.minutes >= 45 ? 1 : 0) + (isNew(t) ? 1 : 0) - (PERSONAL.test(t.title) ? 3 : 0)
  return open(tasks)
    .filter((t) => !t.assignee)
    .sort((a, b) => score(b) - score(a) || todayFirst(a, b) || b.minutes - a.minutes)
    .slice(0, 4)
}

/** Tasks a helper can really take on: research-like, not errands. */
export const helpFits = (tasks: Task[]) => helpCandidates(tasks).filter((t) => RESEARCHY.test(t.title) && !PERSONAL.test(t.title))

const cast = (n: string) => `https://lemma.work/teammates/cast/${n}-sm.webp`
/** The helpers on the "You're not working alone" card (Lemma cast characters). */
export const CREW: { name: string; img: string }[] = [
  { name: 'Researcher', img: cast('kite') },
  { name: 'Analyst', img: cast('prism') },
  { name: 'Writer', img: cast('spool') },
  { name: 'Designer', img: cast('bloom') },
  { name: 'Inbox', img: cast('bean') },
]
export const RESEARCHER_IMG = CREW[0].img

/** Ready-made tasks to try a helper on when nothing on the list fits. */
export const STARTERS: { title: string; emoji: string; hue: Hue; minutes: number; takes: string }[] = [
  { title: 'Find the 3 best note-taking apps', emoji: '🗂️', hue: 'lav', minutes: 15, takes: 'about 15 min' },
  { title: 'Sum up this week’s AI news', emoji: '📰', hue: 'sky', minutes: 10, takes: 'about 10 min' },
  { title: 'Plan a weekend in Goa', emoji: '🏝️', hue: 'mint', minutes: 15, takes: 'about 15 min' },
]

export type NextThing = {
  id: string
  emoji: string
  text: string
} & (
  | { kind: 'ask'; prompt: string }
  | { kind: 'help'; taskId: string }
  | { kind: 'focus'; taskId: string | null }
  | { kind: 'go'; hash: string }
)

const q = (t: Task) => `“${t.title.length > 34 ? t.title.slice(0, 32).trimEnd() + '…' : t.title}”`

/** Five next things from the person's own tasks, apps and skills. Each is one tap. */
export function nextThings(tasks: Task[], conns: { connected: Conn[] } | undefined, skills: string[], jobs: Job[]): NextThing[] {
  const on = (s: string) => skills.includes(s)
  // what they just dumped first, then today's
  const live = open(tasks).sort((a, b) => Number(isNew(b)) - Number(isNew(a)) || bucket(a) - bucket(b))
  const used = new Set<string>()
  // skill work is desk work: never "a deck about calling Rohan"
  const find = (re: RegExp) => live.find((t) => !used.has(t.id) && !t.assignee && re.test(t.title) && !PERSONAL.test(t.title) && !NOT_DESK_WORK.test(t.title))
  const out: NextThing[] = []
  const add = (n: NextThing, t?: Task) => {
    if (out.length >= 5 || out.some((x) => x.id === n.id)) return
    if (t) used.add(t.id)
    out.push(n)
  }

  let t = on('slides') ? find(/\b(deck|slides?|pitch|presentation|keynote)\b/i) : undefined
  if (t) add({ id: `deck-${t.id}`, emoji: '🎞️', text: `Turn ${q(t)} into a first-draft deck`, kind: 'ask', prompt: `Make a first-draft slide deck for my task "${t.title}". Ask me what you need before you start.` }, t)

  if (on('inbox-triage') && MAIL(conns))
    add({ id: 'inbox', emoji: '✉️', text: 'Sort yesterday’s inbox and draft replies', kind: 'ask', prompt: 'Go through my inbox from the last day: tell me what needs me, and draft replies for me to approve. Don’t send anything.' })

  t = on('diagrams') ? find(/\b(strategy|process|flow|roadmap|launch|pipeline|funnel|architecture|framework|journey|pricing|go[- ]to[- ]market|gtm)\b/i) : undefined
  if (t) add({ id: `diagram-${t.id}`, emoji: '🧭', text: `Explain ${q(t)} as one diagram`, kind: 'ask', prompt: `Explain my task "${t.title}" as one clear diagram. Ask me for anything you need to know first.` }, t)

  t = on('documents') ? find(/\b(report|memo|brief|proposal|docs?|write[- ]?up|one[- ]pager|spec|policy|update for|investor update)\b/i) : undefined
  if (t) add({ id: `doc-${t.id}`, emoji: '📄', text: `Draft ${q(t)} as a one-pager`, kind: 'ask', prompt: `Draft "${t.title}" as a polished one-page document. Ask me for the key points first.` }, t)

  const helped = new Set(jobs.map((j) => j.taskId))
  t = helpCandidates(live.filter((x) => !used.has(x.id) && !helped.has(x.id)))[0]
  if (t && RESEARCHY.test(t.title)) add({ id: `help-${t.id}`, emoji: '🔎', text: `Get help researching ${q(t)}`, kind: 'help', taskId: t.id }, t)

  if (!MAIL(conns)) add({ id: 'connect', emoji: '🔌', text: 'Connect Gmail or Outlook so I can read your inbox', kind: 'go', hash: '#/settings/connectors' })
  else if (on('daily-update') && CAL(conns))
    add({ id: 'tomorrow-cal', emoji: '📅', text: 'Plan tomorrow around your calendar', kind: 'ask', prompt: 'Look at my calendar for tomorrow and plan my open tasks around it. Put the tasks on tomorrow with times.' })

  t = live.find((x) => !used.has(x.id) && !x.assignee && x.subtasks.length === 0 && x.minutes >= 45 && !PERSONAL.test(x.title) && !NOT_DESK_WORK.test(x.title))
  if (t) add({ id: `steps-${t.id}`, emoji: '🪜', text: `Break ${q(t)} into small steps`, kind: 'ask', prompt: `Break my task "${t.title}" into 3 to 6 small steps and add them as its subtasks.` }, t)

  t = focusCandidates(live.filter((x) => !used.has(x.id)))[0]
  if (t) add({ id: `focus-${t.id}`, emoji: '⏱️', text: `Do a 25-minute round on ${q(t)}`, kind: 'focus', taskId: t.id }, t)

  add({ id: 'plan-tomorrow', emoji: '🗓️', text: 'Move what’s left today to tomorrow', kind: 'ask', prompt: 'Move every task from today that is not done to tomorrow, keeping their times where they make sense.' })
  add({ id: 'focus-free', emoji: '⏱️', text: 'Start a 25-minute round, any task', kind: 'focus', taskId: null })
  add({ id: 'mystery', emoji: '🧩', text: 'Take a guess at your mystery painting', kind: 'go', hash: '#/focus' })
  return out.slice(0, 5)
}

// ---------- ?demo only: a stand-in for the assistant, so the tour can be tried without touching the pod ----------

const EMOJI: [RegExp, string, Hue][] = [
  [/\b(call|phone|ring)\b/i, '📞', 'sky'],
  [/\b(deck|slides?|pitch|presentation)\b/i, '🎯', 'lav'],
  [/\b(gym|run|workout|yoga)\b/i, '🏋️', 'rose'],
  [/\b(review|launch|read)\b/i, '🚀', 'peach'],
  [/\b(reply|email|mail|send)\b/i, '✉️', 'butter'],
  [/\b(lunch|dinner|walk)\b/i, '🚶', 'mint'],
]

export function demoParse(text: string): Partial<Task>[] {
  const today = isoDay()
  return text
    .split(/[\n,;]+|\band\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .slice(0, 8)
    .map((raw) => {
      let s = raw
      let minutes = 25
      let start: number | null = null
      const d = s.match(/(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)\b/i)
      if (d) {
        minutes = /^h/i.test(d[2]) ? Number(d[1]) * 60 : Number(d[1])
        s = s.replace(d[0], '')
      }
      const tm = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
      if (tm) {
        start = ((Number(tm[1]) % 12) + (tm[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(tm[2] || 0)
        s = s.replace(tm[0], '')
        if (/gym/i.test(raw)) minutes = 60
      } else if (/\btonight\b/i.test(s)) {
        start = 20 * 60
        minutes = 60
        s = s.replace(/\btonight\b/i, '')
      }
      const day = /\btomorrow\b/i.test(s) ? addDays(today, 1) : today
      s = s.replace(/\b(tomorrow|today|for)\s*$/i, '').replace(/\btomorrow\b/i, '').replace(/\s+/g, ' ').trim()
      const hit = EMOJI.find(([re]) => re.test(raw))
      return { title: s.charAt(0).toUpperCase() + s.slice(1), emoji: hit?.[1] || '✨', hue: hit?.[2] || 'sage', minutes, start, day }
    })
}
