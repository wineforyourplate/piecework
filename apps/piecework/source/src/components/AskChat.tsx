import { useEffect, useMemo, useRef, useState } from 'react'
import { useConversationMessages } from 'lemma-sdk/react'
import type { ConversationMessage } from 'lemma-sdk'
import { ArrowUp, Plus, X } from 'lucide-react'
import { lemma } from '@/lemma-client'
import { isoDay } from '@/lib/store'
import { refreshFromPod } from '@/lib/sync'
import { cx } from '@/lib/ui'

// The bottom-right "Ask" pill and its chat: talk to the pod's `assistant` agent,
// mostly to drop in a pile of to-dos at once. Whatever it writes to the tables is
// pulled back into the store as it happens, so tasks show up without a reload.

const AGENT = 'assistant'
// Arch, from the Lemma cast (served by lemma.work, not bundled).
const MASCOT = 'https://lemma.work/teammates/cast/arch-sm.webp'
const KEY = 'pw-ask'
const CONTEXT = /^\[context:[^\]]*\]\s*/

const EXAMPLES = ['tomorrow: call Rohan 30m, deck for Friday, gym 7pm', 'done with the invoice, 20 min']

/** The agent works in the person's own day: today's date, the time, the timezone. */
function contextLine() {
  const d = new Date()
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
  const dow = d.toLocaleDateString('en-US', { weekday: 'short' })
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `[context: today ${isoDay(d)} (${dow}), now ${time}, timezone ${tz} (${offset})]`
}

/** One conversation per day, so the chat opens on today's thread. */
function savedThread(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    return v && v.day === isoDay() ? v.id : null
  } catch {
    return null
  }
}
function saveThread(id: string | null) {
  try {
    if (id) localStorage.setItem(KEY, JSON.stringify({ day: isoDay(), id }))
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode: the thread just won't survive a reload */
  }
}

type Bubble = { id: string; who: 'me' | 'agent'; text: string }

/** What a person reads: their own messages, and the last text of each agent run. */
function bubbles(messages: ConversationMessage[], running: boolean): Bubble[] {
  const out: Bubble[] = []
  const lastOfRun = new Map<string, number>()
  messages.forEach((m) => {
    if (m.kind !== 'TEXT' || !m.text?.trim()) return
    if (m.role === 'user') out.push({ id: m.id, who: 'me', text: m.text.replace(CONTEXT, '') })
    else if (m.role === 'assistant') {
      const run = m.agent_run_id || m.id
      const at = lastOfRun.get(run)
      if (at !== undefined) out[at] = { id: m.id, who: 'agent', text: m.text }
      else (lastOfRun.set(run, out.length), out.push({ id: m.id, who: 'agent', text: m.text }))
    }
  })
  // while a run is going, its in-between text ("let me look…") stays hidden
  if (running && out.length && out[out.length - 1].who === 'agent') {
    const lastUser = out.map((b) => b.who).lastIndexOf('me')
    return lastUser >= 0 ? out.slice(0, lastUser + 1) : out
  }
  return out
}

export function AskChat({ hidden, dark }: { hidden?: boolean; dark?: boolean }) {
  const [open, setOpen] = useState(false)
  const [thread, setThread] = useState<string | null>(savedThread)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const pull = useRef<number | undefined>(undefined)

  // each tool result may be a write: pull the tables shortly after
  const soon = () => {
    clearTimeout(pull.current)
    pull.current = window.setTimeout(() => void refreshFromPod(), 250)
  }

  const chat = useConversationMessages({
    client: lemma,
    podId: lemma.podId,
    agentName: AGENT,
    conversationId: thread,
    enabled: open || !!pending,
    autoResume: false,
    onMessage: (m) => {
      if (m.kind === 'TOOL_RETURN') soon()
    },
  })

  const running = chat.isRunning || chat.isStreaming || !!pending
  const items = useMemo(() => bubbles(chat.messages, running), [chat.messages, running])
  const shown: Bubble[] = pending && !items.some((b) => b.who === 'me' && b.text === pending) ? [...items, { id: 'pending', who: 'me', text: pending }] : items

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [shown.length, running, open])

  useEffect(() => {
    if (open) setTimeout(() => box.current?.focus(), 60)
  }, [open])

  useEffect(() => {
    if (!open) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [open])

  async function send(text = draft) {
    const t = text.trim()
    if (!t || running) return
    setDraft('')
    setFailed(null)
    setPending(t)
    try {
      // First message of the day opens a conversation. The hook drops any stream
      // while it has no conversation id, so hand it the new id and let it settle
      // before sending.
      let id = thread
      let made = null
      if (!id) {
        made = await chat.createConversation({ title: `Piecework · ${isoDay()}`, agentName: AGENT, podId: lemma.podId })
        id = made.id
        setThread(id)
        saveThread(id)
        await new Promise((r) => setTimeout(r, 80))
      }
      await chat.sendMessage(`${contextLine()}\n${t}`, { conversationId: id, knownConversation: made })
    } catch (e) {
      console.error('[piecework ask]', e)
      setFailed("Couldn't reach the assistant. Try again?")
      setDraft(t)
    } finally {
      setPending(null)
      await refreshFromPod()
    }
  }

  function fresh() {
    if (running) return
    saveThread(null)
    setThread(null)
    chat.clearMessages()
    setFailed(null)
    box.current?.focus()
  }

  if (hidden) return null

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className={cx('pw-ask-pill press fixed z-30 flex items-center gap-2', dark && 'pw-ask-pill-dark')}
          title="Ask your assistant"
          aria-label="Ask your assistant"
        >
          <img src={MASCOT} alt="" width={26} height={26} referrerPolicy="no-referrer" className="h-[26px] w-[26px] object-contain" />
          <span>Ask</span>
          {running && <span className="h-2 w-2 animate-pulse rounded-full bg-plum" aria-label="working" />}
        </button>
      )}

      {open && (
        <section className="pw-ask-panel fixed z-40 flex flex-col overflow-hidden" aria-label="Assistant chat">
          <header className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <img src={MASCOT} alt="" width={30} height={30} referrerPolicy="no-referrer" className="h-[30px] w-[30px] object-contain" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-bold">Assistant</p>
              <p className="truncate text-[13px] text-ink-3">{running ? 'On it…' : 'Drop your to-dos, I’ll put them on your day'}</p>
            </div>
            <button onClick={fresh} disabled={running} className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-sunk disabled:opacity-40" title="New chat" aria-label="New chat">
              <Plus size={18} />
            </button>
            <button onClick={() => setOpen(false)} className="press grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-sunk" title="Close" aria-label="Close">
              <X size={18} />
            </button>
          </header>

          <div ref={list} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
            {!shown.length && !chat.isLoading && (
              <div className="pt-2 text-center">
                <img src={MASCOT} alt="" width={72} height={72} referrerPolicy="no-referrer" className="mx-auto mb-2 h-[72px] w-[72px] object-contain" />
                <p className="font-art text-[20px] font-semibold">What's on your plate?</p>
                <p className="mx-auto mb-4 max-w-[260px] text-[14px] text-ink-2">Type a few things at once, with times or days if you like.</p>
                <div className="flex flex-col items-center gap-2">
                  {EXAMPLES.map((e) => (
                    <button key={e} onClick={() => (setDraft(e), box.current?.focus())} className="press rounded-full bg-sunk px-3.5 py-2 text-left text-[13.5px] text-ink-2 hover:bg-line">
                      {e}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {shown.map((b) =>
              b.who === 'me' ? (
                <div key={b.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-[18px] rounded-br-md bg-plum px-3.5 py-2 text-[15px] text-white">
                  {b.text}
                </div>
              ) : (
                <div key={b.id} className="max-w-[90%] whitespace-pre-wrap rounded-[18px] rounded-bl-md bg-sunk px-3.5 py-2 text-[15px]">
                  {b.text}
                </div>
              ),
            )}
            {running && (
              <div className="flex w-fit items-center gap-1 rounded-[18px] rounded-bl-md bg-sunk px-3.5 py-3" aria-label="Assistant is working">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="pw-dot h-1.5 w-1.5 rounded-full bg-ink-3" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            )}
            {failed && <p className="text-center text-[13px] text-rose-fg">{failed}</p>}
          </div>

          <form
            className="flex items-end gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <textarea
              ref={box}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send()
                }
              }}
              rows={Math.min(5, Math.max(1, draft.split('\n').length))}
              placeholder="call Rohan 30m, deck for Friday, gym 7pm"
              className="max-h-36 min-h-[44px] flex-1 resize-none rounded-[22px] border border-line-2 bg-card px-4 py-[10px] text-[15px] outline-none placeholder:text-ink-3 focus:border-plum"
              aria-label="Message"
            />
            <button
              type="submit"
              disabled={!draft.trim() || running}
              className="pw-ink-glass press relative grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-30"
              aria-label="Send"
            >
              <ArrowUp size={19} strokeWidth={2.4} />
            </button>
          </form>
        </section>
      )}
    </>
  )
}
