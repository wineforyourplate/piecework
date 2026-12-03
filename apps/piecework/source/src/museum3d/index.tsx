import { useMemo } from 'react'
import './museum.css'
import { MuseumApp } from '@m3d/components/museum/MuseumApp'
import type { ArtistWithPaintings, Painting } from '@m3d/lib/types'
import { paintingById } from '@/lib/paintings'
import type { Canvas } from '@/lib/types'
import { IMAGES } from './images'

// Your museum as a building you walk through. The 3D code is vendored from
// justdataplease/art-history-museum (MIT, see vendor/LICENSE) with its music, voice
// guide, films and settings taken out. This file turns finished canvases into its rooms:
// the main hall, then the satire wing. The painting with the most focused minutes in the
// main hall gets the centre wall and a rope.

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const yearOf = (s: string) => {
  const m = /\d{4}/.exec(s)
  return m ? Number(m[0]) : null
}
const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function buildMuseum(done: Canvas[]): ArtistWithPaintings {
  const groups = new Map<string, Canvas[]>()
  for (const c of done) groups.set(c.paintingId, [...(groups.get(c.paintingId) ?? []), c])
  const minutesOf = (cs: Canvas[]) => cs.reduce((a, c) => a + c.pieces.length, 0)
  const flagship = [...groups.entries()]
    .filter(([id]) => paintingById(id).wing !== 'satire')
    .sort((a, b) => minutesOf(b[1]) - minutesOf(a[1]))[0]?.[0]
  const satire = [...groups.keys()].some((id) => paintingById(id).wing === 'satire')

  const paintings: Painting[] = [...groups.entries()].map(([id, cs]) => {
    const p = paintingById(id)
    const img = IMAGES[id]
    const minutes = minutesOf(cs)
    const days = cs.map((c) => day(c.doneAt!))
    return {
      slug: id,
      title: p.title,
      year: yearOf(p.year),
      imageUrl: img?.[0] ?? p.src,
      imageWidth: img?.[1] ?? Math.round(1400 * p.aspect),
      imageHeight: img?.[2] ?? 1400,
      story: p.notes.slice(0, 3).join(' '),
      facts: [`Finished on ${days.join(', ')}`, `${minutes} focused minutes`, p.museum],
      wikipediaUrl: img ? `https://commons.wikimedia.org/wiki/File:${img[0].split('/').pop()}` : null,
      artistName: p.artist,
      artistSlug: slugify(p.artist),
      phase: p.wing === 'satire' ? 1 : 0,
      // the museum ropes off and centres its most-viewed works; here, your most-focused
      pageviews: id === flagship ? 1_000_000 : minutes * 1000,
      label: cs.length > 1 ? `Finished ${cs.length} times · ${minutes} focused minutes` : `Added ${days[0]} · ${minutes} focused minutes`,
    }
  })
  const total = done.reduce((a, c) => a + c.pieces.length, 0)
  return {
    slug: 'your-museum',
    periodSlug: 'post-impressionism',
    name: 'Your museum',
    birthYear: null,
    deathYear: null,
    tagline: '',
    bio: '',
    portraitUrl: null,
    portraitWidth: null,
    portraitHeight: null,
    wikipediaUrl: null,
    paintingCount: paintings.length,
    periodName: `${paintings.length} ${paintings.length === 1 ? 'work' : 'works'} · ${total.toLocaleString('en-GB')} focused minutes`,
    periodColor: '#c7a97a',
    paintings,
    phases: [{ name: 'The main hall', from: 0, to: 0 }, ...(satire ? [{ name: 'The satire wing', from: 0, to: 0 }] : [])],
  }
}

export default function Museum3D({ done }: { done: Canvas[] }) {
  // rebuild only when what hangs changes, not on every store tick
  const key = done.map((c) => `${c.id}:${c.pieces.length}`).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const museum = useMemo(() => buildMuseum(done), [key])
  return <MuseumApp key={key} artist={museum} />
}
