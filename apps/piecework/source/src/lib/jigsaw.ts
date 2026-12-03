// Classic jigsaw cut, generated as SVG paths. Our own implementation: every inner
// edge gets a tab (out or in) with a little seeded wobble so no two cuts look alike.

type Pt = [number, number]

/** seeded PRNG (mulberry32) so a painting always cuts the same way */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// One edge as cubic segments: [P0, c1, c2, P1, c1, c2, P2, ...]
function edge(a: Pt, b: Pt, dir: number, r: () => number): Pt[] {
  if (dir === 0) return [a, a, b, b]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L
  const nx = -uy * dir, ny = ux * dir
  const m = 0.5 + (r() - 0.5) * 0.1 // tab position
  const s = 0.9 + r() * 0.2 // tab size
  const P = (u: number, v: number): Pt => [a[0] + ux * u * L + nx * v * L * s, a[1] + uy * u * L + ny * v * L * s]
  const d = (k: number) => m + (k - 0.5) * s
  return [
    P(0, 0), P(0.12, 0), P(d(0.3), 0), P(d(0.37), 0),
    P(d(0.4), 0), P(d(0.42), 0.02), P(d(0.4), 0.08),
    P(d(0.36), 0.18), P(d(0.42), 0.26), P(d(0.5), 0.26),
    P(d(0.58), 0.26), P(d(0.64), 0.18), P(d(0.6), 0.08),
    P(d(0.58), 0.02), P(d(0.6), 0), P(d(0.63), 0),
    P(d(0.7), 0), P(0.88, 0), P(1, 0),
  ]
}

const rev = (e: Pt[]) => [...e].reverse()
const f = (n: number) => Math.round(n * 10) / 10

export interface Cut {
  cols: number
  rows: number
  w: number
  h: number
  paths: string[] // index = row * cols + col
  centers: Pt[]
}

export function cut(cols: number, rows: number, w: number, h: number, seed: number): Cut {
  const r = rng(seed)
  const pw = w / cols, ph = h / rows
  // H[row][col]: horizontal edge on line `row`; V[row][col]: vertical edge on line `col`
  const H: Pt[][][] = [], V: Pt[][][] = []
  for (let y = 0; y <= rows; y++) {
    H[y] = []
    for (let x = 0; x < cols; x++) {
      const dir = y === 0 || y === rows ? 0 : r() < 0.5 ? 1 : -1
      H[y][x] = edge([x * pw, y * ph], [(x + 1) * pw, y * ph], dir, r)
    }
  }
  for (let y = 0; y < rows; y++) {
    V[y] = []
    for (let x = 0; x <= cols; x++) {
      const dir = x === 0 || x === cols ? 0 : r() < 0.5 ? 1 : -1
      V[y][x] = edge([x * pw, y * ph], [x * pw, (y + 1) * ph], dir, r)
    }
  }
  const paths: string[] = [], centers: Pt[] = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const sides = [H[y][x], V[y][x + 1], rev(H[y + 1][x]), rev(V[y][x])]
      let d = `M${f(sides[0][0][0])} ${f(sides[0][0][1])}`
      for (const e of sides) {
        for (let k = 1; k < e.length; k += 3) {
          d += `C${f(e[k][0])} ${f(e[k][1])} ${f(e[k + 1][0])} ${f(e[k + 1][1])} ${f(e[k + 2][0])} ${f(e[k + 2][1])}`
        }
      }
      paths.push(d + 'Z')
      centers.push([(x + 0.5) * pw, (y + 0.5) * ph])
    }
  }
  return { cols, rows, w, h, paths, centers }
}

/** Corners, then the border, then the middle, like a person doing a real puzzle */
export function edgesFirst(cols: number, rows: number, seed: number) {
  const r = rng(seed ^ 0x9e3779b9)
  const shuffle = (a: number[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const corners: number[] = [], border: number[] = [], inner: number[] = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      const ex = x === 0 || x === cols - 1, ey = y === 0 || y === rows - 1
      if (ex && ey) corners.push(i)
      else if (ex || ey) border.push(i)
      else inner.push(i)
    }
  return [...shuffle(corners), ...shuffle(border), ...shuffle(inner)]
}
