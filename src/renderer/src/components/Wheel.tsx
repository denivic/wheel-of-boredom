import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Movie } from '../../../shared/types'
import { posterUrl, reducedMotion } from '../api'

export interface WheelHandle {
  /** Spins until the slice at `index` sits under the pointer. */
  spinTo(index: number): Promise<void>
}

interface Props {
  movies: Movie[]
  mode: 'drift' | 'still' | 'spinning' | 'landed'
  winner: number | null
  /** Changes when posters may have become available. */
  version: string
  onPass(index: number): void
}

export const SLICE_COLORS = ['#ffcf33', '#ff6a3d', '#14c4b2', '#ff8ac0', '#3f7bff', '#b8e04a']
const RADIUS = 480
const HUB = 128
const POSTER = { width: 144, height: 216 }
const BULBS = 40

const polar = (radius: number, degrees: number): string => {
  const a = ((degrees - 90) * Math.PI) / 180
  return `${(radius * Math.cos(a)).toFixed(2)} ${(radius * Math.sin(a)).toFixed(2)}`
}

/** Speed ramps up quickly, then drags out the last few slices. Returns distance covered, 0 to 1. */
const RAMP = 0.07
const DRAG = 2.7
const TAIL = (1 - RAMP) / (DRAG + 1)
const TOTAL = RAMP / 2 + TAIL
function travelled(t: number): number {
  if (t < RAMP) return (t * t) / (2 * RAMP) / TOTAL
  return (RAMP / 2 + TAIL * (1 - ((1 - t) / (1 - RAMP)) ** (DRAG + 1))) / TOTAL
}

/** Breaks a title into at most three lines that run along the spoke. */
function wrap(title: string): string[] {
  const lines = ['']
  for (const word of title.split(/\s+/)) {
    const line = lines[lines.length - 1]
    if (line && line.length + word.length >= 20) lines.push(word)
    else lines[lines.length - 1] = `${line} ${word}`.trim()
  }
  return lines.length > 3 ? [...lines.slice(0, 2), `${lines[2]}…`] : lines
}

function SliceTitle({ title }: { title: string }) {
  const lines = wrap(title)
  const size = [30, 24, 19][lines.length - 1]
  return (
    <g transform={`translate(0 ${-RADIUS + 32}) rotate(90)`}>
      {lines.map((line, i) => (
        <text key={i} className="slice-title" fontSize={size} y={(i - (lines.length - 1) / 2) * size + size * 0.33}>
          {line}
        </text>
      ))}
    </g>
  )
}

const Slice = memo(function Slice({ movie, index, step }: { movie: Movie; index: number; step: number }) {
  const [hasPoster, setHasPoster] = useState(false)
  const half = step / 2
  return (
    <g transform={`rotate(${index * step})`}>
      <g className="slice" style={{ animationDelay: `${index * 22}ms` }}>
        <title>{`${movie.title} (${movie.year})`}</title>
        <path
          d={`M0 0 L${polar(RADIUS, -half)} A${RADIUS} ${RADIUS} 0 0 1 ${polar(RADIUS, half)} Z`}
          fill={SLICE_COLORS[index % SLICE_COLORS.length]}
        />
        <g clipPath="url(#wedge)">
          {!hasPoster && <SliceTitle title={movie.title} />}
          <image
            href={posterUrl(movie.id)}
            x={-POSTER.width / 2}
            y={-RADIUS - 4}
            {...POSTER}
            preserveAspectRatio="xMidYMin slice"
            mask="url(#poster-fade)"
            opacity={hasPoster ? 1 : 0}
            onLoad={() => setHasPoster(true)}
          />
        </g>
      </g>
      <path d={`M0 0 L${polar(RADIUS, half)}`} stroke="#fff6fb" strokeWidth={3} />
      <circle cx={0} cy={-RADIUS + 9} r={6.5} transform={`rotate(${half})`} className="peg" />
    </g>
  )
})

export const Wheel = forwardRef<WheelHandle, Props>(function Wheel({ movies, mode, winner, version, onPass }, ref) {
  const rotor = useRef<HTMLDivElement>(null)
  const pointer = useRef<SVGGElement>(null)
  const angle = useRef(0)
  const step = 360 / Math.max(movies.length, 1)
  const passed = useRef(onPass)
  passed.current = onPass

  const turnTo = (degrees: number): void => {
    angle.current = degrees
    if (rotor.current) rotor.current.style.transform = `rotate(${degrees}deg)`
  }

  useEffect(() => {
    if (mode !== 'drift' || reducedMotion()) return
    let frame = 0
    let last = performance.now()
    const run = (now: number): void => {
      turnTo(angle.current + Math.min(now - last, 50) * 0.004)
      last = now
      frame = requestAnimationFrame(run)
    }
    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [mode])

  useImperativeHandle(ref, () => ({
    spinTo(index) {
      const calm = reducedMotion()
      const from = angle.current
      // Stop anywhere inside the slice except right on a peg.
      const offset = (Math.random() - 0.5) * step * 0.8
      const rest = (((-index * step + offset - from) % 360) + 360) % 360
      const distance = rest + 360 * (calm ? 0 : 6)
      const duration = calm ? 1200 : 7600
      const under = (degrees: number): number => {
        const slot = Math.floor((((-degrees + step / 2) % 360) + 360) / step)
        return slot % movies.length
      }
      return new Promise((resolve) => {
        const start = performance.now()
        let previous = under(from)
        let kick = 0
        const run = (now: number): void => {
          const t = Math.min((now - start) / duration, 1)
          turnTo(from + distance * travelled(t))
          const current = under(angle.current)
          if (current !== previous) {
            previous = current
            kick = -24
            passed.current(current)
          }
          kick *= 0.86
          pointer.current?.setAttribute('transform', `rotate(${kick.toFixed(2)} 0 -556)`)
          if (t < 1) requestAnimationFrame(run)
          else {
            pointer.current?.setAttribute('transform', 'rotate(0)')
            turnTo(angle.current % 360)
            resolve()
          }
        }
        requestAnimationFrame(run)
      })
    }
  }))

  return (
    <div className="wheel" data-mode={mode}>
      <div className="wheel-shadow" />
      <div className="rotor" ref={rotor}>
        <svg viewBox="-540 -540 1080 1080" role="img" aria-label="Prize wheel with 24 movies">
          <defs>
            <clipPath id="wedge">
              <path d={`M0 0 L${polar(RADIUS, -step / 2)} A${RADIUS} ${RADIUS} 0 0 1 ${polar(RADIUS, step / 2)} Z`} />
            </clipPath>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.68" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </linearGradient>
            <mask id="poster-fade" maskUnits="userSpaceOnUse" x={-90} y={-490} width={180} height={230}>
              <rect x={-90} y={-RADIUS - 4} width={180} height={POSTER.height} fill="url(#fade)" />
            </mask>
          </defs>
          {movies.map((movie, i) => (
            <Slice key={`${movie.id}:${version}`} movie={movie} index={i} step={step} />
          ))}
          {mode === 'landed' && winner !== null && (
            <path
              className="winner"
              transform={`rotate(${winner * step})`}
              d={`M0 0 L${polar(RADIUS, -step / 2)} A${RADIUS} ${RADIUS} 0 0 1 ${polar(RADIUS, step / 2)} Z`}
            />
          )}
        </svg>
      </div>
      <svg className="rim" viewBox="-580 -580 1160 1160" aria-hidden="true">
        <defs>
          <radialGradient id="gloss" cx="0.36" cy="0.26" r="0.75">
            <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#2a0a4a" stopOpacity="0.3" />
          </radialGradient>
          <linearGradient id="rim-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6a24b8" />
            <stop offset="1" stopColor="#340b66" />
          </linearGradient>
        </defs>
        <circle r={RADIUS} fill="url(#gloss)" />
        <circle r={507} fill="none" stroke="url(#rim-face)" strokeWidth={56} />
        <circle r={481} fill="none" stroke="#ffcf33" strokeWidth={5} />
        <circle r={534} fill="none" stroke="#ffcf33" strokeWidth={5} />
        {Array.from({ length: BULBS }, (_, i) => (
          <circle key={i} className={`bulb bulb-${i % 2}`} cy={-507} r={11} transform={`rotate(${(i + 0.5) * (360 / BULBS)})`} />
        ))}
        <circle r={HUB + 14} fill="#340b66" />
        <circle r={HUB + 6} fill="#ffcf33" />
        <g ref={pointer}>
          <path d="M-34 -566 Q0 -588 34 -566 L7 -446 Q0 -432 -7 -446 Z" className="pointer" />
          <circle cy={-546} r={10} fill="#340b66" />
        </g>
      </svg>
    </div>
  )
})
