import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Hue } from '@/lib/types'

// The Focus timer as a liquid-glass ring: a glass tube that fills clockwise with
// liquid in the task's colour, with drifting caustic light inside (a small WebGL
// shader, 30 fps, paused when the tab is hidden). Where WebGL isn't available it
// falls back to a CSS/SVG version with the same fill. Designed in plan/ring.html (B + C).

const HUES: Record<Hue, [string, string]> = {
  peach: ['#ffd9c2', '#8a3f14'], lav: ['#dcd3ff', '#4a3699'], mint: ['#c9eedb', '#1e6544'], sky: ['#cfe6ff', '#1f5491'],
  butter: ['#fff0b8', '#6f5800'], rose: ['#ffd3dd', '#962744'], sage: ['#dfe8cf', '#4a5d22'],
}
type V3 = [number, number, number]
const hex = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V3
const toHex = (c: V3) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')
const mix = (a: V3, b: V3, t: number): V3 => a.map((v, i) => v + (b[i] - v) * t) as V3
function colorsFor(hue: Hue) {
  const [b, f] = HUES[hue].map(hex)
  return { lite: mix(b, [1, 1, 1], 0.55), base: b, deep: mix(b, f, 0.32) }
}

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uK, uT, uP, uDark;
uniform vec3 uLite, uBase, uDeep;
const float MID = 99.0, HW = 19.0, TAU = 6.2831853;
float caus(vec2 p, float t){
  vec2 q = p;
  for (int n = 0; n < 3; n++) {
    float f = float(n);
    q += 0.55 * vec2(sin(q.y * 1.9 + t + f), cos(q.x * 1.6 - t * 0.7 + f * 1.7));
  }
  float w = abs(sin(q.x * 1.3) + sin(q.y * 1.7)) * 0.5;
  return pow(1.0 - clamp(w, 0.0, 1.0), 7.0);
}
void main(){
  vec2 px = (gl_FragCoord.xy - 0.5 * uRes) / uK;
  float d = length(px);
  float aa = 1.0 / uK;
  float ring = 1.0 - smoothstep(-aa, aa, abs(d - MID) - HW);
  if (ring <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float a = atan(px.x, px.y);
  float fr = a < 0.0 ? a / TAU + 1.0 : a / TAU;
  float pe = uP * TAU;
  vec2 endP = MID * vec2(sin(pe), cos(pe));
  vec2 stP = vec2(0.0, MID);
  float s = clamp((d - MID) / HW, -1.0, 1.0);
  float fd = fr <= uP ? abs(d - MID) : min(length(px - stP), length(px - endP));
  float near = 1.0 - smoothstep(0.0, 30.0, length(px - endP));
  fd += near * 1.8 * sin(uT * 1.1 + s * 4.0);
  fd -= HW;
  float fill = (1.0 - smoothstep(-aa, aa, fd)) * step(0.002, uP);
  vec2 rd = px / max(d, 0.001);
  float nz = sqrt(max(0.0, 1.0 - s * s));
  vec3 N = normalize(vec3(rd * s, nz + 0.001));
  vec3 L = normalize(vec3(-0.45, 0.65, 0.62));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 70.0);
  float fres = pow(1.0 - nz, 2.5);
  float u = fr * TAU * MID;
  vec2 q = vec2(u / 42.0 - uT * 0.05 - uP * 7.0, s * 0.95) + N.xy * 0.45;
  float c = caus(q + vec2(0.0, 2.0), uT * 0.32);
  vec3 liq = mix(uLite, uDeep, 0.12 + 0.6 * nz);
  liq += c * 0.30 * (0.35 + 0.65 * nz);
  liq = mix(liq, uLite, fres * 0.55);
  float glow = exp(-abs(fd) / 3.0) * near;
  liq += glow * 0.3;
  float la = 0.93 * fill;
  float ga = fres * mix(0.30, 0.18, uDark) * (1.0 - fill);
  float sa = spec * 0.85;
  float alpha = la + ga;
  vec3 col = liq * la + vec3(1.0) * ga;
  col += vec3(sa); alpha = alpha + sa * (1.0 - alpha);
  col = min(col, vec3(alpha));
  gl_FragColor = vec4(col, alpha) * ring;
}`

type Draw = (p: number, t: number, col: ReturnType<typeof colorsFor>) => void

function makeGL(canvas: HTMLCanvasElement): Draw | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  canvas.width = canvas.height = Math.round(260 * dpr)
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
  if (!gl) return null
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
  }
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')
  const fs = sh(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return null
  const prog = gl.createProgram()!
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = Object.fromEntries(['uRes', 'uK', 'uT', 'uP', 'uDark', 'uLite', 'uBase', 'uDeep'].map((n) => [n, gl.getUniformLocation(prog, n)]))
  gl.viewport(0, 0, canvas.width, canvas.height)
  return (p, t, col) => {
    gl.uniform2f(U.uRes, canvas.width, canvas.height)
    gl.uniform1f(U.uK, canvas.width / 260)
    gl.uniform1f(U.uT, t)
    gl.uniform1f(U.uP, p)
    gl.uniform1f(U.uDark, 1)
    gl.uniform3fv(U.uLite, col.lite)
    gl.uniform3fv(U.uBase, col.base)
    gl.uniform3fv(U.uDeep, col.deep)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

const pt = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180
  return [130 + r * Math.sin(a), 130 - r * Math.cos(a)]
}
const arc = (a0: number, a1: number, r: number) => {
  const [x0, y0] = pt(a0, r)
  const [x1, y1] = pt(a1, r)
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
}

/** `p` is how much of the round has gone, 0 → 1 (the ring fills up as you focus) */
export function LiquidRing({ p, hue, children }: { p: number; hue: Hue; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const draw = useRef<Draw | null>(null)
  const live = useRef({ p, col: colorsFor(hue), dirty: true })
  const [fallback, setFallback] = useState(false)
  const col = colorsFor(hue)
  live.current.p = Math.max(0, Math.min(1, p))
  live.current.col = col
  live.current.dirty = true

  useEffect(() => {
    if (fallback || !canvas.current) return
    draw.current = makeGL(canvas.current)
    if (!draw.current) return setFallback(true)
    const rm = matchMedia('(prefers-reduced-motion: reduce)')
    const t0 = performance.now()
    let raf = 0
    let last = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden || now - last < 1000 / 30) return
      if (rm.matches && !live.current.dirty) return
      last = now
      live.current.dirty = false
      draw.current?.(live.current.p, rm.matches ? 8 : (now - t0) / 1000, live.current.col)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [fallback])

  const deg = `${(live.current.p * 360).toFixed(2)}deg`
  return (
    <div className="lr-ring" style={{ ['--lite' as string]: toHex(col.lite), ['--base' as string]: toHex(col.base), ['--deep' as string]: toHex(col.deep) }}>
      <div className="lr-stage" ref={stage} style={{ ['--deg' as string]: deg }}>
        <div className="lr-track" />
        {fallback ? (
          <>
            <div className="lr-c-body">
              <div className="lr-fill" />
              <i className="s" style={{ opacity: live.current.p > 0.003 ? 1 : 0 }} />
              <i className="e" style={{ opacity: live.current.p > 0.003 ? 1 : 0 }} />
            </div>
            <div className="lr-c-sheen"><i /></div>
            <div className="lr-tube" />
          </>
        ) : (
          <canvas ref={canvas} className="lr-gl" aria-hidden />
        )}
        <svg className="lr-gloss" viewBox="0 0 260 260" aria-hidden>
          <defs>
            <filter id="lr-liquid" x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="0.028" numOctaves={2} seed={7} result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale={10} xChannelSelector="R" yChannelSelector="G" result="d" />
              <feTurbulence type="fractalNoise" baseFrequency="0.07 0.045" numOctaves={2} seed={3} result="n2" />
              <feColorMatrix in="n2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.4 0 0 0 -1.25" result="spots" />
              <feComposite in="spots" in2="d" operator="in" result="sp" />
              <feMerge><feMergeNode in="d" /><feMergeNode in="sp" /></feMerge>
            </filter>
            <linearGradient id="lr-spec" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset=".45" stopColor="#fff" stopOpacity=".95" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <filter id="lr-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".7" /></filter>
          </defs>
          <circle cx="130" cy="130" r="117.6" fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="1" />
          <circle cx="130" cy="130" r="80.4" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
          <path d={arc(-78, -14, 111)} fill="none" stroke="url(#lr-spec)" strokeWidth="3.2" strokeLinecap="round" filter="url(#lr-soft)" opacity=".85" />
          <path d={arc(-60, -40, 104)} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" />
          <path d={arc(112, 158, 85)} fill="none" stroke="#fff" strokeOpacity=".38" strokeWidth="2" strokeLinecap="round" filter="url(#lr-soft)" />
        </svg>
        <div className="lr-face">{children}</div>
      </div>
    </div>
  )
}
