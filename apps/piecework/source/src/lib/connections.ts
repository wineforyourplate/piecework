import { useQuery } from '@tanstack/react-query'
import { lemma } from '@/lemma-client'

/** One app as Piecework shows it: your connection to it (if any) and the org install behind it. */
export interface Conn {
  id: string // connector id: gmail, outlook, slack…
  title: string
  icon: string | null
  description: string | null
  authConfigId: string
  account?: { id: string; email: string | null; name: string | null; status: 'ok' | 'reauth' | 'pending'; isDefault: boolean }
}

export interface Connections {
  orgId: string
  me: { name: string; email: string | null }
  connected: Conn[] // working
  attention: Conn[] // needs reconnecting
  available: Conn[] // installed in the org, not connected by you
}

// Custom installs (MCP servers, raw APIs, databases) are plumbing for other pods, not apps a person connects.
// Resend is the outbound mailbox Lemma runs for agents, not a person's app.
const PLUMBING = new Set(['mcp', 'openapi', 'sql', 'http', 'resend'])
// Known work apps get friendlier names than the catalog's.
const NAMES: Record<string, string> = { google_calendar: 'Google Calendar', twitter: 'X (Twitter)' }

const stateOf = (status: string, install?: string): 'ok' | 'reauth' | 'pending' => {
  const s = status.toUpperCase()
  if (s.includes('REAUTH') || s === 'EXPIRED' || s === 'FAILED' || s === 'ERROR') return 'reauth'
  if (install && install !== 'READY') return 'pending'
  if (s === 'CONNECTED' || s === 'ACTIVE' || s === 'READY') return 'ok'
  return 'pending'
}

async function load(): Promise<Connections> {
  const podId = lemma.podId
  if (!podId) throw new Error('No pod')
  const [pod, me] = await Promise.all([lemma.pods.get(podId), lemma.users.current()])
  const orgId = (pod as { organization_id: string }).organization_id
  const [configs, accounts] = await Promise.all([
    lemma.connectors.authConfigs.list(orgId, { limit: 200 }),
    lemma.connectors.accounts.list(orgId, { limit: 200 }),
  ])
  const meId = (me as { id?: string }).id
  const mine = (accounts.items || []).filter((a) => !meId || a.user_id === meId)

  // Catalog details (title, logo) for every connector the org has installed.
  const ids = [...new Set((configs.items || []).map((c) => c.connector_id))]
  const details = new Map<string, { title: string; icon: string | null; description: string | null }>()
  await Promise.all(
    ids
      .filter((id) => !PLUMBING.has(id))
      .map(async (id) => {
        const fromAccount = mine.find((a) => a.connector_id === id)?.connector
        const d = fromAccount ?? (await lemma.connectors.get(id).catch(() => null))
        details.set(id, {
          title: NAMES[id] || d?.title || id,
          icon: d?.icon || null,
          description: d?.description || null,
        })
      }),
  )

  const out: Connections = {
    orgId,
    me: { name: (me as { name?: string; full_name?: string }).full_name || (me as { name?: string }).name || 'You', email: (me as { email?: string }).email || null },
    connected: [],
    attention: [],
    available: [],
  }
  const seen = new Set<string>()
  for (const cfg of configs.items || []) {
    const d = details.get(cfg.connector_id)
    if (!d || cfg.status?.toUpperCase() !== 'ACTIVE' || seen.has(cfg.connector_id)) continue
    const acct = mine.find((a) => a.auth_config_id === cfg.id) ?? mine.find((a) => a.connector_id === cfg.connector_id)
    const conn: Conn = { id: cfg.connector_id, ...d, authConfigId: acct?.auth_config_id || cfg.id }
    if (acct) {
      const status = stateOf(acct.status, acct.install_state)
      // Lemma names unnamed accounts like "linkedin_sart-stopa"; that's noise, not a name.
      const name = acct.display_name && !/^[a-z0-9]+_[a-z]+-[a-z]+$/.test(acct.display_name) ? acct.display_name : null
      conn.account = { id: acct.id, email: acct.email, name, status, isDefault: !!acct.is_default }
      ;(status === 'reauth' ? out.attention : out.connected).push(conn)
    } else out.available.push(conn)
    seen.add(cfg.connector_id)
  }
  const byTitle = (a: Conn, b: Conn) => a.title.localeCompare(b.title)
  out.connected.sort(byTitle)
  out.attention.sort(byTitle)
  out.available.sort(byTitle)
  return out
}

export const useConnections = () => useQuery({ queryKey: ['connections'], queryFn: load, staleTime: 60_000 })

/** Send the person through Lemma's own sign-in for this app, then back to Settings → Connectors. */
export async function connect(orgId: string, authConfigId: string) {
  const req = await lemma.connectors.createConnectRequest(orgId, { auth_config_id: authConfigId, return_to: '/#/settings/connectors' })
  if (!req.authorization_url) throw new Error('Lemma did not return a sign-in link for this app.')
  location.href = req.authorization_url
}

/** What each app lets Piecework's agents do. Sending, posting and deleting always come back to you. */
export const ABILITIES: Record<string, { reads: string; drafts: string | null; skills: string[] }> = {
  outlook: { reads: 'Read and search mail and calendar', drafts: 'Save email drafts', skills: ['Draft a reply', 'Meeting prep', 'Cold outreach'] },
  gmail: { reads: 'Read and search mail', drafts: 'Save email drafts', skills: ['Draft a reply', 'Cold outreach'] },
  google_calendar: { reads: 'Read your calendar', drafts: null, skills: ['Meeting prep', 'Plan my day'] },
  linkedin: { reads: 'Read your profile and posts', drafts: 'Draft posts (you post them)', skills: ['Lead research', 'Write a post'] },
  reddit: { reads: 'Search posts and comments', drafts: null, skills: ['Customer voice', "Where's my audience"] },
  slack: { reads: 'Read channels you are in', drafts: 'Draft replies', skills: ['Summarise this', 'Draft a reply'] },
  twitter: { reads: 'Read profiles and posts', drafts: 'Draft posts (you post them)', skills: ['Creator finder', 'Write a post'] },
  youtube: { reads: 'Search channels and videos', drafts: null, skills: ['Creator finder'] },
  github: { reads: 'Read repos and issues', drafts: 'Draft issues and comments', skills: ['Summarise this'] },
  calendly: { reads: 'Read your event types and bookings', drafts: null, skills: ['Meeting prep'] },
  jira: { reads: 'Read issues', drafts: 'Draft issues and comments', skills: ['Break it down'] },
  discord: { reads: 'Read servers you are in', drafts: 'Draft replies', skills: ["Where's my audience"] },
  telegram: { reads: 'Read chats', drafts: 'Draft replies', skills: ['Draft a reply'] },
}
export const abilitiesOf = (id: string) => ABILITIES[id] ?? { reads: 'Read what you can see', drafts: 'Draft changes for you to approve', skills: [] }
