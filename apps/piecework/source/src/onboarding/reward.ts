import { act, activeCanvas, earnPiece, ensureEasel, get } from '@/lib/store'
import { paintingById, pieceCount } from '@/lib/paintings'
import { getPrefs, patchTour, type QuestId } from './prefs'
import { QUESTS, questTitle } from './quests'

// Every quest drops a few tiles into the mystery painting on the easel, sized so
// that the six quests together reach the first clue (25%). The tiles are picked
// by the store's own earnPiece, the same rule a focused minute uses. They land on
// their own, big, with nothing to tap. A replay never pays a quest twice.

/** clues unlock at these shares of the painting */
export const CLUES = [0.25, 0.5, 0.75]
export const cluesAt = (placed: number, total: number) => CLUES.filter((c) => placed >= Math.ceil(c * total)).length

export interface Payout {
  key: number
  quest: QuestId
  paintingId: string
  /** the canvas the tiles landed on (a mystery canvas has its own grid) */
  canvasId: string
  /** tile indices that just dropped, first one is shown biggest */
  tiles: number[]
  placed: number
  total: number
  /** a clue unlocked with this payout (1-based), if one did */
  clue: number | null
  finished: boolean
}

let last: Payout | null = null
let n = 0
const subs = new Set<(p: Payout) => void>()
export const onPayout = (f: (p: Payout) => void) => (subs.add(f), () => void subs.delete(f))
export const lastPayout = () => last

/** Tiles per quest for this painting: six quests reach the first clue. */
export const tilesPerQuest = (total: number) => Math.max(1, Math.ceil((total * CLUES[0]) / QUESTS.length))

/** Mark a quest done and drop its tiles (once). */
export function completeQuest(id: QuestId) {
  const already = getPrefs().tour.paid.includes(id)
  patchTour((x) => ({
    done: x.done.includes(id) ? x.done : [...x.done, id],
    skipped: x.skipped.filter((s) => s !== id),
    paid: already ? x.paid : [...x.paid, id],
  }))
  if (already) return

  ensureEasel()
  const c0 = activeCanvas(get())
  if (!c0 || c0.doneAt) return
  const p = paintingById(c0.paintingId)
  const total = pieceCount(p, c0)
  const before = c0.pieces.length
  const label = `First day · ${questTitle(id)}`
  let finished = false
  for (let k = 0; k < tilesPerQuest(total); k++) {
    const r = earnPiece(null)
    if (r === 'none') break
    // name the tile for the quest that paid it (the store calls it "Free focus")
    act((st) => ({
      ...st,
      canvases: st.canvases.map((x) => (x.id === c0.id ? { ...x, pieces: x.pieces.map((pc, i) => (i === x.pieces.length - 1 ? { ...pc, taskTitle: label } : pc)) } : x)),
    }))
    if (r === 'done') {
      finished = true
      break
    }
  }
  const c1 = get().canvases.find((x) => x.id === c0.id)
  if (!c1) return
  const dropped = c1.pieces.slice(before).map((pc) => pc.i)
  if (!dropped.length) return
  patchTour((x) => ({ tiles: (x.tiles || 0) + dropped.length }))
  const placed = c1.pieces.length
  const was = cluesAt(before, total)
  const now = cluesAt(placed, total)
  last = { key: ++n, quest: id, paintingId: p.id, canvasId: c0.id, tiles: dropped, placed, total, clue: now > was ? now : null, finished }
  subs.forEach((f) => f(last!))
}
