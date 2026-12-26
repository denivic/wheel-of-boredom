let context: AudioContext | null = null
let lastTick = 0

function tone(frequency: number, at: number, length: number, type: OscillatorType, volume: number, slideTo?: number) {
  context ??= new AudioContext()
  const start = context.currentTime + at
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, start)
  if (slideTo) oscillator.frequency.linearRampToValueAtTime(slideTo, start + length)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(volume, start + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + length)
}

/** A peg hitting the pointer. Capped so a fast spin rattles instead of buzzing. */
export function tick(): void {
  const now = performance.now()
  if (now - lastTick < 35) return
  lastTick = now
  tone(1500, 0, 0.035, 'triangle', 0.16, 700)
}

/** The sad trombone. These films have earned it. */
export function trombone(): void {
  tone(311, 0, 0.32, 'sawtooth', 0.07)
  tone(294, 0.32, 0.32, 'sawtooth', 0.07)
  tone(277, 0.64, 0.32, 'sawtooth', 0.07)
  tone(262, 0.96, 1.1, 'sawtooth', 0.08, 233)
}
