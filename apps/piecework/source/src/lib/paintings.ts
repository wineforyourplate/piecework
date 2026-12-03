import { cut, edgesFirst, hash, rng, type Cut } from './jigsaw'
import type { Canvas } from './types'

// Ten puzzle templates, smallest to largest. One piece = one focused minute.
// Every image is a public-domain painting served by Wikimedia Commons.

export interface Painting {
  id: string
  title: string
  artist: string
  year: string
  museum: string
  src: string
  /** width / height of the image */
  aspect: number
  pieces: number
  tag: string
  /** curator's notes, unlocked at 25 / 50 / 75 / 100 % */
  notes: [string, string, string, string]
  /** for a mystery canvas: clues at 25 / 50 / 75 % that don't give the name away */
  clues: [string, string, string]
  /** the satire wing of the museum */
  wing?: 'satire'
}

const wm = (file: string, w = 1400) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${w}`

export const PAINTINGS: Painting[] = [
  {
    id: 'sunflowers', title: 'Sunflowers', artist: 'Vincent van Gogh', year: '1888', museum: 'National Gallery, London',
    src: wm('Vincent Willem van Gogh 127.jpg'), aspect: 0.79, pieces: 12, tag: 'Warm-up',
    clues: ["Painted in the south of France in 1888", "The artist made several versions to brighten a friend's room", "Almost everything in it is one colour: yellow"],
    notes: [
      'Painted in Arles to decorate the room his friend Paul Gauguin would sleep in.',
      'He made several versions; this is the one he signed on the vase.',
      'The yellows came from new, cheap chrome pigments. Some have browned with time.',
      'Twelve minutes, twelve pieces. A good start.',
    ],
  },
  {
    id: 'great-wave', title: 'The Great Wave off Kanagawa', artist: 'Katsushika Hokusai', year: 'c. 1831', museum: 'Woodblock print, many collections',
    src: wm('Tsunami by hokusai 19th century.jpg'), aspect: 1.48, pieces: 25, tag: 'One pomodoro',
    clues: ["Made in Japan, around 1831", "It's a woodblock print, not a painting", "A famous mountain hides in the background"],
    notes: [
      'It is a woodblock print, so thousands of copies were made, not one painting.',
      'Look for Mount Fuji: it is the small peak sitting inside the wave.',
      'Prussian blue, a pigment newly arrived in Japan, gave the series its colour.',
      'One of the Thirty-six Views of Mount Fuji. One pomodoro, done.',
    ],
  },
  {
    id: 'pearl', title: 'Girl with a Pearl Earring', artist: 'Johannes Vermeer', year: 'c. 1665', museum: 'Mauritshuis, The Hague',
    src: wm('1665 Girl with a Pearl Earring.jpg'), aspect: 0.86, pieces: 30, tag: 'Half an hour',
    clues: ["Painted in Delft around 1665", "Nobody knows who the sitter was", "Look for something small and shiny"],
    notes: [
      'Not a portrait of a known person: it is a "tronie", a study of a face and costume.',
      'The pearl is two strokes of paint, and it has no hook holding it to her ear.',
      'The turban’s blue is ultramarine, ground from lapis lazuli and very costly.',
      'Thirty minutes of focus, one quiet glance over the shoulder.',
    ],
  },
  {
    id: 'kiss', title: 'The Kiss', artist: 'Gustav Klimt', year: '1907–08', museum: 'Belvedere, Vienna',
    src: wm('The Kiss - Gustav Klimt - Google Cultural Institute.jpg'), aspect: 1.0, pieces: 36, tag: 'Six by six',
    clues: ["Painted in Vienna around 1908", "The artist used real gold leaf", "Two people, wrapped in patterns, at the edge of a meadow"],
    notes: [
      'Klimt laid real gold leaf into the paint.',
      'His robe is all rectangles; hers is all circles and flowers.',
      'Vienna’s state gallery bought it in 1908, before it was even shown as finished.',
      'A golden thirty-six minutes.',
    ],
  },
  {
    id: 'starry-night', title: 'The Starry Night', artist: 'Vincent van Gogh', year: '1889', museum: 'MoMA, New York',
    src: wm('Van Gogh - Starry Night - Google Art Project.jpg'), aspect: 1.26, pieces: 48, tag: 'Two pomodoros',
    clues: ["Painted in 1889 in the south of France", "The view came from a window at an asylum", "A dark tree rises like a flame"],
    notes: [
      'He painted it from the asylum at Saint-Rémy, from the view out of his window.',
      'The village was not in that view. He added it from imagination.',
      'The bright "star" near the cypress is probably Venus, the morning star.',
      'Forty-eight minutes of swirling sky, all yours.',
    ],
  },
  {
    id: 'wanderer', title: 'Wanderer above the Sea of Fog', artist: 'Caspar David Friedrich', year: 'c. 1818', museum: 'Hamburger Kunsthalle',
    src: wm('Caspar David Friedrich - Wanderer above the sea of fog.jpg'), aspect: 0.79, pieces: 42, tag: 'Deep work',
    clues: ["German, painted around 1818", "One person, and a great deal of nature", "We only ever see him from behind"],
    notes: [
      'We only ever see the man from behind, so we stand where he stands.',
      'The fog fits this app: the view comes out of it one piece at a time.',
      'Friedrich often built his landscapes from separate sketches of real places.',
      'Forty-two minutes above the fog.',
    ],
  },
  {
    id: 'mona-lisa', title: 'Mona Lisa', artist: 'Leonardo da Vinci', year: 'c. 1503–19', museum: 'Louvre, Paris',
    src: wm('Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg'), aspect: 0.67, pieces: 60, tag: 'One hour',
    clues: ["Begun in Florence around 1503", "It was stolen in 1911 and missing for two years", "Everyone talks about the smile"],
    notes: [
      'It is painted on a poplar wood panel, not canvas.',
      'The soft, smoky edges are a technique called sfumato.',
      'It was stolen from the Louvre in 1911 and missing for two years.',
      'Sixty pieces, one full hour of focus.',
    ],
  },
  {
    id: 'lilies', title: 'Water Lilies', artist: 'Claude Monet', year: '1906', museum: 'Art Institute of Chicago',
    src: wm('Claude Monet - Water Lilies - 1906, Ryerson.jpg'), aspect: 1.07, pieces: 81, tag: 'Slow afternoon',
    clues: ["Painted in 1906, in the artist's own garden", "He painted this pond about 250 times", "There's no horizon, only water and reflections"],
    notes: [
      'Monet built the pond at Giverny himself, then painted it for almost thirty years.',
      'There is no horizon here: just water, sky reflected and the flowers.',
      'He made about 250 paintings of these lilies.',
      'Eighty-one minutes on the pond.',
    ],
  },
  {
    id: 'jatte', title: 'A Sunday on La Grande Jatte', artist: 'Georges Seurat', year: '1884–86', museum: 'Art Institute of Chicago',
    src: wm('A Sunday on La Grande Jatte, Georges Seurat, 1884.jpg'), aspect: 1.49, pieces: 96, tag: 'Long haul',
    clues: ["Painted in Paris between 1884 and 1886", "It is made entirely of tiny dots of colour", "A Sunday by the river, with a monkey on a lead"],
    notes: [
      'It is built from tiny dots of pure colour that your eye mixes: pointillism.',
      'Seurat worked on it for about two years.',
      'Find the monkey on a leash and the woman fishing.',
      'Ninety-six minutes, ninety-six pieces. Patience painted.',
    ],
  },
  {
    id: 'venus', title: 'The Birth of Venus', artist: 'Sandro Botticelli', year: 'c. 1484–86', museum: 'Uffizi, Florence',
    src: wm('Sandro Botticelli - La nascita di Venere - Google Art Project - edited.jpg'), aspect: 1.58, pieces: 150, tag: 'Marathon',
    clues: ["Painted in Florence in the 1480s", "Painted on canvas, unusual in Florence at the time", "Someone arrives by sea, standing on a shell"],
    notes: [
      'It is painted on canvas, still unusual in Florence at the time.',
      'Venus arrives on a scallop shell, blown ashore by the winds.',
      'Her pose borrows from ancient Greek and Roman statues.',
      'One hundred and fifty minutes. A marathon, finished.',
    ],
  },
]

// The satire wing: public-domain political cartoons, earned the same way.
PAINTINGS.push(
  {
    id: 'plumb-pudding', wing: 'satire', title: 'The Plumb-pudding in Danger', artist: 'James Gillray', year: '1805', museum: 'Hand-coloured etching',
    src: wm('Caricature gillray plumpudding.jpg'), aspect: 1.4, pieces: 100, tag: 'Satire',
    clues: ['A British print from 1805', 'Two leaders at one table, both hungry', 'They are carving up the whole world like a pudding'],
    notes: [
      'James Gillray was the sharpest British caricaturist of his day.',
      'William Pitt carves off the Atlantic; Napoleon helps himself to Europe.',
      'Prints like this hung in shop windows, and crowds gathered to laugh.',
      'A hundred minutes. Two empires, served.',
    ],
  },
  {
    id: 'gargantua', wing: 'satire', title: 'Gargantua', artist: 'Honoré Daumier', year: '1831', museum: 'Lithograph',
    src: wm('Honoré Daumier - Gargantua.jpg'), aspect: 1.34, pieces: 100, tag: 'Satire',
    clues: ['A French lithograph from 1831', 'The artist went to prison over it', 'A giant on a throne is being fed by a crowd'],
    notes: [
      'Honoré Daumier drew it for the satirical paper La Caricature.',
      'The giant is King Louis-Philippe, swallowing the people\'s taxes.',
      'Daumier spent six months in prison for it in 1832.',
      'Done. The king, fed one minute at a time.',
    ],
  },
  {
    id: 'tammany-tiger', wing: 'satire', title: 'The Tammany Tiger Loose', artist: 'Thomas Nast', year: '1871', museum: "Harper's Weekly",
    src: wm('Nast-Tammany.jpg'), aspect: 1.49, pieces: 100, tag: 'Satire',
    clues: ['An American magazine cartoon from 1871', 'It helped bring down a corrupt political machine', 'A big cat, an arena, and an emperor watching'],
    notes: [
      "Thomas Nast drew it for Harper's Weekly.",
      'The tiger is the Tammany Hall machine; the emperor in the stands is Boss Tweed.',
      'Tweed is said to have complained less about the articles than the pictures.',
      'Finished. Tweed was convicted in 1873.',
    ],
  },
  {
    id: 'bosses-senate', wing: 'satire', title: 'The Bosses of the Senate', artist: 'Joseph Keppler', year: '1889', museum: 'Puck magazine',
    src: wm('The Bosses of the Senate by Joseph Keppler.jpg'), aspect: 1.52, pieces: 100, tag: 'Satire',
    clues: ['An American cartoon from 1889', 'It ran in a satire magazine named after a mischievous sprite', 'Giant money bags loom over a room of politicians'],
    notes: [
      'Joseph Keppler founded Puck magazine.',
      'The bags are the big trusts of the day: steel, copper, oil, sugar.',
      'The sign reads: a Senate of the monopolists, by the monopolists and for the monopolists.',
      'Done. Over a century old, and it still reads like the news.',
    ],
  },
)

export const paintingById = (id: string) => PAINTINGS.find((p) => p.id === id) || PAINTINGS[0]

const GRIDS: Record<string, [number, number]> = { 'sunflowers': [3, 4], 'great-wave': [5, 5], 'pearl': [5, 6], 'kiss': [6, 6], 'starry-night': [8, 6], 'wanderer': [6, 7], 'mona-lisa': [6, 10], 'lilies': [9, 9], 'jatte': [12, 8], 'venus': [15, 10] }

/** A mystery canvas's grid: at least 100 tiles, close to square, matching the image. */
export function mysteryGrid(p: Painting): [number, number] {
  const target = Math.max(100, p.pieces)
  const cols = Math.max(2, Math.round(Math.sqrt(target * p.aspect)))
  return [cols, Math.ceil(target / cols)]
}

export const isMystery = (c: Canvas | null | undefined) => !!c?.grid

export function grid(p: Painting, c?: Canvas | null) {
  if (c?.grid) return { cols: c.grid[0], rows: c.grid[1] }
  const g = GRIDS[p.id]
  if (g) return { cols: g[0], rows: g[1] }
  const cols = Math.max(2, Math.round(Math.sqrt(p.pieces * p.aspect)))
  return { cols, rows: Math.max(2, Math.round(p.pieces / cols)) }
}

/** total pieces the cut really has (cols × rows can differ slightly from the target) */
export const pieceCount = (p: Painting, c?: Canvas | null) => {
  const { cols, rows } = grid(p, c)
  return cols * rows
}

const cuts = new Map<string, Cut>()
export function cutFor(p: Painting, canvas?: Canvas | null): Cut {
  const { cols, rows } = grid(p, canvas)
  const key = `${p.id}:${cols}x${rows}`
  let c = cuts.get(key)
  if (!c) {
    const w = 1200
    c = cut(cols, rows, w, Math.round(w / p.aspect), hash(p.id))
    cuts.set(key, c)
  }
  return c
}

const orders = new Map<string, number[]>()
/** The order pieces arrive in. A mystery canvas draws them at random from the pile
 *  (fixed per canvas, so it never changes under you); older canvases go edges first. */
export function revealOrder(p: Painting, canvas?: Canvas | null) {
  if (canvas?.grid) {
    let o = orders.get(canvas.id)
    if (!o) {
      const r = rng(hash(canvas.id))
      o = [...Array(canvas.grid[0] * canvas.grid[1]).keys()]
      for (let i = o.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1))
        ;[o[i], o[j]] = [o[j], o[i]]
      }
      orders.set(canvas.id, o)
    }
    return o
  }
  let o = orders.get(p.id)
  if (!o) {
    const { cols, rows } = grid(p)
    o = edgesFirst(cols, rows, hash(p.id))
    orders.set(p.id, o)
  }
  return o
}
