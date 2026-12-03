import { useSyncExternalStore } from 'react'
import { lemma } from '@/lemma-client'
import { isoDay } from '@/lib/store'

// The tour talks to the same `assistant` as the Ask pill, in the same daily
// thread (localStorage `pw-ask`, the format AskChat.tsx uses), so whatever you
// dump during the tour is there when you open Ask later. These mirror AskChat's
// private helpers; keep the two in step.

export const AGENT = 'assistant'
const KEY = 'pw-ask'

export function contextLine() {
  const d = new Date()
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const off = -d.getTimezoneOffset()
  const abs = Math.abs(off)
  const offset = `${off >= 0 ? '+' : '-'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
  const dow = d.toLocaleDateString('en-US', { weekday: 'short' })
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `[context: today ${isoDay(d)} (${dow}), now ${time}, timezone ${tz} (${offset})]`
}

export function savedThread(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    return v && v.day === isoDay() ? v.id : null
  } catch {
    return null
  }
}

export function saveThread(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: isoDay(), id }))
  } catch {
    /* private mode */
  }
  bumpAsk()
}

// AskChat reads the thread once when it mounts. main.tsx keys it on this
// number, so after the tour writes to the thread the pill opens on it.
let askKey = 0
const subs = new Set<() => void>()
export function bumpAsk() {
  askKey++
  subs.forEach((f) => f())
}
export const useAskKey = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => askKey)

/** Open the Ask panel (the pill is AskChat's own button). */
export function openAsk() {
  setTimeout(() => document.querySelector<HTMLButtonElement>('.pw-ask-pill')?.click(), 120)
}

/** Send one message into today's Ask thread without waiting for the answer. */
export async function askInBackground(text: string) {
  let id = savedThread()
  if (!id) {
    const conv = await lemma.conversations.createForAgent(AGENT, { title: `Piecework · ${isoDay()}` })
    id = String(conv.id)
    saveThread(id)
  }
  await lemma.conversations.messages.send(id, { content: `${contextLine()}\n${text}` })
  bumpAsk()
  return id
}
