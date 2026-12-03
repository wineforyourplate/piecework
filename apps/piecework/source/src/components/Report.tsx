import { useEffect, useMemo, useRef } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

// Renders an agent's markdown report like a Notion page: front matter becomes
// the property block, emoji blockquotes become callouts, [n] becomes a
// citation chip, `High`/`Medium`/`Low` become tags, and ```mermaid blocks are
// drawn as diagrams. The markdown comes from agents that read the open web, so
// the HTML is sanitized before it touches the page.

export interface Parsed {
  props: Record<string, string>
  body: string
}

export function parseReport(md: string): Parsed {
  const m = md.match(/^\s*---\n([\s\S]*?)\n---\n?/)
  if (!m) return { props: {}, body: md }
  const props: Record<string, string> = {}
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) props[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).replace(/\s+#.*$/, '').trim()
  }
  return { props, body: md.slice(m[0].length) }
}

const slug = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

function toHtml(body: string) {
  // [3] / [3][4] -> citation chips (not markdown links, not inside code fences)
  const parts = body.split(/(```[\s\S]*?```)/g)
  const cited = parts
    .map((p, i) => (i % 2 ? p : p.replace(/\[(\d{1,3})\](?!\()/g, (_, n) => `<a class="pw-cite" href="#src-${n}" data-n="${n}">${n}</a>`)))
    .join('')
  const html = marked.parse(cited, { async: false, gfm: true }) as string
  return DOMPurify.sanitize(html, { ADD_TAGS: ['details', 'summary'], ADD_ATTR: ['open', 'data-n'] })
}

let mermaidReady: Promise<typeof import('mermaid').default> | null = null
function loadMermaid() {
  mermaidReady ??= import('mermaid').then((m) => {
    m.default.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      // SVG text labels: HTML labels live in <foreignObject>, which the sanitizer drops
      htmlLabels: false,
      flowchart: { htmlLabels: false, curve: 'basis' },
      theme: 'base',
      fontFamily: 'var(--font-sans, Figtree), system-ui, sans-serif',
      themeVariables: {
        primaryColor: '#ece6ff',
        primaryTextColor: '#2a2233',
        primaryBorderColor: '#b9a8f5',
        lineColor: '#948aa0',
        secondaryColor: '#ffe3d3',
        tertiaryColor: '#d9f3e6',
        pie1: '#b9a8f5', pie2: '#ffb998', pie3: '#8fdcb5', pie4: '#9cc8f5', pie5: '#ffe08a', pie6: '#ffb3c4', pie7: '#c8d8a8',
        pieStrokeColor: '#ffffff', pieOuterStrokeWidth: '0px', pieSectionTextColor: '#2a2233',
        cScale0: '#ece6ff', cScale1: '#ffe3d3', cScale2: '#d9f3e6', cScale3: '#dcecff', cScale4: '#fff3c4', cScale5: '#ffe0e7',
        xyChart: { plotColorPalette: '#8b6fe6, #ff9f7a, #4fbf8a', backgroundColor: 'transparent' } as unknown as string,
      },
    })
    return m.default
  })
  return mermaidReady
}

let n = 0
export function ReportBody({ body, onCite }: { body: string; onCite?: (n: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => toHtml(body), [body])

  useEffect(() => {
    const root = ref.current
    if (!root) return
    // headings get ids for the outline
    root.querySelectorAll('h2, h3').forEach((h) => (h.id = 'h-' + slug(h.textContent || '')))
    // emoji blockquotes -> callouts
    root.querySelectorAll('blockquote:not(.pw-callout)').forEach((q) => {
      const t = (q.textContent || '').trim()
      const e = t.match(/^(\p{Extended_Pictographic}️?)/u)?.[1]
      if (!e) return
      q.classList.add('pw-callout')
      if (e.startsWith('⚠')) q.classList.add('warn')
      if (e === '🧩' || e === '🕳️') q.classList.add('gap')
      if (e === '💡') q.classList.add('tip')
      const first = q.querySelector('p') || q
      first.innerHTML = first.innerHTML.replace(e, '')
      const icon = document.createElement('span')
      icon.className = 'pw-callout-ic'
      icon.textContent = e
      q.prepend(icon)
    })
    // confidence tags
    root.querySelectorAll('code').forEach((c) => {
      const t = c.textContent || ''
      if (/^(High|Medium-high|Medium|Low)$/i.test(t) && c.parentElement?.tagName !== 'PRE') c.className = 'pw-conf ' + t.toLowerCase()
    })
    // sources list gets anchor ids
    const src = [...root.querySelectorAll('h2')].find((h) => /^sources/i.test(h.textContent || ''))
    let el = src?.nextElementSibling
    while (el && el.tagName !== 'OL' && el.tagName !== 'H2') el = el.nextElementSibling
    if (el?.tagName === 'OL') {
      const start = Number((el as HTMLOListElement).start || 1)
      ;[...el.children].forEach((li, i) => (li.id = `src-${start + i}`))
      el.classList.add('pw-sources')
    }
    // citation clicks scroll inside the reader
    root.querySelectorAll<HTMLAnchorElement>('a.pw-cite:not([data-wired])').forEach((a) =>
      (a.dataset.wired = '1', a).addEventListener('click', (e) => {
        e.preventDefault()
        const t = root.querySelector('#src-' + a.dataset.n)
        t?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        t?.classList.add('flash')
        setTimeout(() => t?.classList.remove('flash'), 1400)
        onCite?.(a.dataset.n || '')
      }),
    )
    // external links open in a new tab
    root.querySelectorAll<HTMLAnchorElement>('a[href^="http"]').forEach((a) => ((a.target = '_blank'), (a.rel = 'noreferrer')))
    // tables scroll sideways on phones
    root.querySelectorAll('table').forEach((t) => {
      if (t.parentElement?.classList.contains('pw-tw')) return
      const w = document.createElement('div')
      w.className = 'pw-tw'
      t.replaceWith(w)
      w.appendChild(t)
    })
    // mermaid diagrams
    const blocks = [...root.querySelectorAll('pre > code.language-mermaid')]
    if (!blocks.length) return
    let gone = false
    loadMermaid().then(async (mm) => {
      for (const code of blocks) {
        if (gone) return
        const pre = code.parentElement!
        const fig = document.createElement('figure')
        fig.className = 'pw-diagram'
        try {
          const { svg } = await mm.render(`pwm-${++n}`, code.textContent || '')
          fig.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true, html: true }, ADD_TAGS: ['foreignObject'] })
          // wide diagrams (timelines) keep a readable size and scroll sideways on phones
          const w = (fig.querySelector('svg') as SVGSVGElement | null)?.viewBox?.baseVal?.width || 0
          if (w > 760) fig.querySelector('svg')!.style.minWidth = `${Math.min(w, 1100) * 0.75}px`
        } catch {
          fig.classList.add('broken')
          fig.textContent = "This diagram didn't draw."
        }
        pre.replaceWith(fig)
      }
    })
    return () => void (gone = true)
  }, [html, onCite])

  return <div ref={ref} className="pw-report" dangerouslySetInnerHTML={{ __html: html }} />
}

/** The outline: h2s of the report body, for the side rail. */
export function outline(body: string) {
  return [...body.matchAll(/^##\s+(.+)$/gm)].map((m) => ({ id: 'h-' + slug(m[1]), label: m[1].replace(/[*_`]/g, '') }))
}
