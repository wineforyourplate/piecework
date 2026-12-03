export type Page = 'today' | 'todo' | 'focus' | 'desk' | 'log' | 'gallery' | 'settings'

const PAGES: Page[] = ['today', 'todo', 'focus', 'desk', 'log', 'gallery', 'settings']

export function parse(): { page: Page; task: string | null; job: string | null } {
  const [, page = 'today', a, b] = location.hash.split('/')
  const p = (PAGES.includes(page as Page) ? page : 'today') as Page
  return { page: p, task: a === 'task' ? b : null, job: p === 'desk' && a && a !== 'task' ? a : null }
}

export const openJob = (id: string | null) => {
  location.hash = id ? `/desk/${id}` : '/desk'
}

export const go = (page: Page, task?: string | null) => {
  location.hash = `/${page}${task ? `/task/${task}` : ''}`
}
export const openTask = (id: string) => go(parse().page, id)
export const closeTask = () => go(parse().page)
