/**
 * The draw. Works like a well-shuffled deck of cards:
 *
 * - A wheel is a uniform random sample of films that have not been shown this
 *   round. Spinning flags all of them, so no film can come up twice in a round.
 * - The winner is a uniform random slot on that wheel.
 * - When fewer films are left than fit on a wheel, the leftovers go on, every
 *   flag is reset, and the remaining slots are filled from the new round.
 * - A film is never on two wheels in a row, including across a round change.
 *
 * No step looks at anything but the flags, so swapping any two films gives an
 * equally likely history. That makes each film's chance of winning any given
 * spin exactly 1/N. test/deck.test.ts proves it by enumerating every outcome.
 */

/** Returns a uniform integer in [0, max). */
export type RandomInt = (max: number) => number

export interface Wheel {
  ids: string[]
  /** Ids on this wheel that complete the previous round. Empty on most wheels. */
  leftovers: string[]
  startsNewRound: boolean
  spun: boolean
}

export interface Deck {
  round: number
  /** Films flagged as shown in the current round. */
  seen: string[]
  wheel: Wheel | null
}

export const newDeck = (): Deck => ({ round: 1, seen: [], wheel: null })

/** Uniform random sample in random order (partial Fisher-Yates shuffle). */
export function sample<T>(items: readonly T[], count: number, random: RandomInt): T[] {
  const a = [...items]
  const n = Math.min(count, a.length)
  for (let i = 0; i < n; i++) {
    const j = i + random(a.length - i)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}

/** Deals the next wheel. The deck's flags only change here when a round ends. */
export function deal(deck: Deck, pool: readonly string[], size: number, random: RandomInt): Deck {
  if (pool.length < size * 2) throw new Error('The pool must hold at least two wheels of films')
  const seen = new Set(deck.seen)
  const previous = new Set(deck.wheel?.ids)
  const unseen = pool.filter((id) => !seen.has(id))

  if (unseen.length >= size) {
    // Only the leftovers of a round change can be both unseen and on the previous wheel.
    const fresh = unseen.filter((id) => !previous.has(id))
    if (fresh.length >= size) {
      const ids = sample(fresh, size, random)
      return { ...deck, wheel: { ids, leftovers: [], startsNewRound: false, spun: false } }
    }
  }

  const onWheel = new Set(unseen)
  const refill = pool.filter((id) => !onWheel.has(id) && !previous.has(id))
  const ids = sample([...unseen, ...sample(refill, size - unseen.length, random)], size, random)
  return { round: deck.round + 1, seen: [], wheel: { ids, leftovers: unseen, startsNewRound: true, spun: false } }
}

/** Picks the winning slot and flags every film on the wheel as shown. */
export function spin(deck: Deck, random: RandomInt): { deck: Deck; index: number } {
  const wheel = deck.wheel
  if (!wheel || wheel.spun) throw new Error('Deal a wheel before spinning')
  const index = random(wheel.ids.length)
  const leftovers = new Set(wheel.leftovers)
  const seen = [...deck.seen, ...wheel.ids.filter((id) => !leftovers.has(id))]
  return { index, deck: { ...deck, seen, wheel: { ...wheel, spun: true } } }
}

/** Drops ids that are no longer in the pool, for when the film list changes. */
export function reconcile(deck: Deck, pool: readonly string[]): Deck {
  const known = new Set(pool)
  const intact = deck.wheel?.ids.every((id) => known.has(id))
  return { ...deck, seen: deck.seen.filter((id) => known.has(id)), wheel: intact ? deck.wheel : null }
}
