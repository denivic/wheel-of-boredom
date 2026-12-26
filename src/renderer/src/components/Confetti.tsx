import { useEffect, useRef } from 'react'
import { reducedMotion } from '../api'
import { SLICE_COLORS } from './Wheel'

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  turn: number
  spin: number
  kind: 'paper' | 'popcorn' | 'tomato'
  color: string
}

const between = (a: number, b: number): number => a + Math.random() * (b - a)

function draw(c: CanvasRenderingContext2D, p: Piece): void {
  const s = p.size
  if (p.kind === 'paper') {
    c.fillStyle = p.color
    c.scale(1, Math.cos(p.turn * 3))
    c.fillRect(-s / 2, -s / 3, s, s / 1.5)
    return
  }
  const blobs: [number, number, number][] =
    p.kind === 'tomato'
      ? [[0, 0, s]]
      : [
          [-s * 0.35, 0, s * 0.45],
          [s * 0.35, -s * 0.1, s * 0.5],
          [0, -s * 0.4, s * 0.45],
          [0, s * 0.3, s * 0.4]
        ]
  c.fillStyle = p.kind === 'tomato' ? '#f5341f' : '#fff3c4'
  for (const [x, y, r] of blobs) {
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
  }
  c.fillStyle = p.kind === 'tomato' ? '#2f9e44' : '#ffcf33'
  c.beginPath()
  if (p.kind === 'tomato') {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? s * 0.18 : s * 0.62
      c.lineTo(Math.cos((i * Math.PI) / 5) * r, Math.sin((i * Math.PI) / 5) * r - s * 0.45)
    }
  } else c.arc(0, 0, s * 0.18, 0, 7)
  c.fill()
}

/** One burst of paper, popcorn and thrown tomatoes from both sides. */
export function Confetti() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current!
    const c = el.getContext('2d')
    if (!c || reducedMotion()) return
    const ratio = devicePixelRatio
    const width = innerWidth
    const height = innerHeight
    el.width = width * ratio
    el.height = height * ratio
    const pieces: Piece[] = Array.from({ length: 190 }, (_, i) => {
      const left = i % 2 === 0
      const kind = i % 9 === 0 ? 'tomato' : i % 3 === 0 ? 'popcorn' : 'paper'
      return {
        x: left ? -20 : width + 20,
        y: height * between(0.55, 0.95),
        vx: (left ? 1 : -1) * between(0.25, 1.15) * (width / 1000),
        vy: -between(0.5, 1.35) * (height / 800),
        size: kind === 'tomato' ? between(13, 21) : between(9, 16),
        turn: between(0, 6),
        spin: between(-0.006, 0.006),
        kind,
        color: SLICE_COLORS[i % SLICE_COLORS.length]
      }
    })
    let last = performance.now()
    let frame = requestAnimationFrame(function run(now) {
      const dt = Math.min(now - last, 40)
      last = now
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.clearRect(0, 0, width, height)
      let visible = false
      for (const p of pieces) {
        p.vy += 0.0014 * dt
        p.vx *= p.kind === 'paper' ? 0.992 : 0.998
        if (p.kind === 'paper') p.vy = Math.min(p.vy, 0.32)
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.turn += p.spin * dt
        if (p.y > height + 40) continue
        visible = true
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.turn)
        draw(c, p)
        c.restore()
      }
      if (visible) frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={canvas} className="confetti" aria-hidden="true" />
}
