import type { Canvas } from './types'
import type { Page } from './route'
import { paintingById } from './paintings'

// The museum opens as a 3D building you walk through (src/museum3d, its own lazy chunk)
// when the device can draw it. The flat hall (#/gallery/flat) is the fallback: reduced
// motion, no WebGL, or nothing hung yet.

let webgl: boolean | null = null

export function canWalk(): boolean {
  if (webgl === null) {
    try {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      const gl = calm ? null : document.createElement('canvas').getContext('webgl2')
      webgl = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webgl = false
    }
  }
  return webgl
}

export const isFlat = () => location.hash.split('/')[2] === 'flat'

/** finished paintings that hang, oldest first; the satire wing only when it's switched on */
export const hung = (canvases: Canvas[], satire: boolean) =>
  canvases
    .filter((c) => c.doneAt && (satire || paintingById(c.paintingId).wing !== 'satire'))
    .sort((a, b) => a.doneAt!.localeCompare(b.doneAt!))

export const walking = (page: Page, canvases: Canvas[], satire: boolean) =>
  page === 'gallery' && !isFlat() && canWalk() && hung(canvases, satire).length > 0

/** fetch the 3D chunk ahead of time, so the doors show at once */
export const prefetchMuseum = () => void import('../museum3d').catch(() => {})
