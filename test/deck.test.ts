import { randomInt } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import movies from '../resources/movies.json'
import { deal, newDeck, reconcile, spin, type Deck, type RandomInt } from '../src/main/deck'

const secure: RandomInt = (max) => randomInt(max)
const pool = movies.map((m) => m.id)

/** Runs `run` once for every possible sequence of random numbers, with its exact weight. */
function everyOutcome(run: (random: RandomInt) => void, visit: (denominator: bigint) => void): void {
  const path: { value: number; max: number }[] = []
  do {
    let depth = 0
    run((max) => {
      if (depth === path.length) path.push({ value: 0, max })
      return path[depth++].value
    })
    visit(path.reduce((p, c) => p * BigInt(c.max), 1n))
    while (path.length && path[path.length - 1].value + 1 === path[path.length - 1].max) path.pop()
    if (path.length) path[path.length - 1].value++
  } while (path.length)
}

describe('fairness', () => {
  // 5 films, 2 per wheel: spin 3 is a round change with one leftover.
  it('gives every film exactly the same chance on every spin, across a round change', () => {
    const films = ['a', 'b', 'c', 'd', 'e']
    const spins = 4
    const scale = 2n ** 20n * 3n ** 10n * 5n ** 5n
    const wins = Array.from({ length: spins }, () => new Map(films.map((f) => [f, 0n])))
    let winners: string[] = []
    let total = 0n
    everyOutcome(
      (random) => {
        let deck = newDeck()
        winners = []
        for (let s = 0; s < spins; s++) {
          deck = deal(deck, films, 2, random)
          const result = spin(deck, random)
          deck = result.deck
          winners.push(deck.wheel!.ids[result.index])
        }
      },
      (denominator) => {
        expect(scale % denominator).toBe(0n)
        const weight = scale / denominator
        total += weight
        winners.forEach((w, s) => wins[s].set(w, wins[s].get(w)! + weight))
      }
    )
    expect(total).toBe(scale)
    for (const spinWins of wins) for (const weight of spinWins.values()) expect(weight * 5n).toBe(scale)
  }, 60_000)

  it('passes a chi-square test on the real list with the real generator', () => {
    const counts = new Map(pool.map((id) => [id, 0]))
    const spins = pool.length * 40
    let deck = newDeck()
    for (let i = 0; i < spins; i++) {
      // A fresh deck each time isolates the draw itself.
      const r = spin(deal(deck, pool, 24, secure), secure)
      const id = r.deck.wheel!.ids[r.index]
      counts.set(id, counts.get(id)! + 1)
    }
    const chi = [...counts.values()].reduce((s, c) => s + (c - 40) ** 2 / 40, 0)
    const df = pool.length - 1
    // Six standard deviations: a false alarm is about one in a billion.
    expect(Math.abs(chi - df)).toBeLessThan(6 * Math.sqrt(2 * df))
  }, 60_000)
})

describe('rounds', () => {
  it('shows every film exactly once per round and never on two wheels in a row', () => {
    let deck: Deck = newDeck()
    let shown = new Map<string, number>()
    let previous = new Set<string>()
    let changes = 0
    for (let i = 0; i < 400; i++) {
      deck = deal(deck, pool, 24, secure)
      const { ids, leftovers, startsNewRound } = deck.wheel!
      expect(new Set(ids).size).toBe(24)
      expect(ids.some((id) => previous.has(id))).toBe(false)
      const add = (id: string): unknown => shown.set(id, (shown.get(id) ?? 0) + 1)
      if (startsNewRound) {
        leftovers.forEach(add)
        expect(shown.size).toBe(pool.length)
        expect([...shown.values()].every((n) => n === 1)).toBe(true)
        shown = new Map()
        changes++
      }
      ids.filter((id) => !leftovers.includes(id)).forEach(add)
      previous = new Set(ids)
      deck = spin(deck, secure).deck
      expect(deck.seen.length).toBe(shown.size)
    }
    expect(changes).toBeGreaterThan(5)
    expect(deck.round).toBe(changes + 1)
  })

  it('handles a pool that divides evenly into wheels', () => {
    const films = pool.slice(0, 96)
    let deck = newDeck()
    for (let i = 0; i < 4; i++) deck = spin(deal(deck, films, 24, secure), secure).deck
    expect(deck.seen.length).toBe(96)
    deck = deal(deck, films, 24, secure)
    expect(deck.wheel).toMatchObject({ startsNewRound: true, leftovers: [] })
  })

  it('refuses to spin the same wheel twice', () => {
    const { deck } = spin(deal(newDeck(), pool, 24, secure), secure)
    expect(() => spin(deck, secure)).toThrow()
  })

  it('drops films that left the list', () => {
    const dealt = deal(newDeck(), pool, 24, secure)
    const without = pool.filter((id) => id !== dealt.wheel!.ids[0])
    expect(reconcile(dealt, without).wheel).toBeNull()
    expect(reconcile(dealt, pool).wheel).toEqual(dealt.wheel)
  })
})

it('bundles a clean film list', () => {
  expect(new Set(pool).size).toBe(movies.length)
  const ids = movies.flatMap((m) => m.imdb ?? [])
  expect(new Set(ids).size).toBe(ids.length)
  for (const m of movies) {
    expect(m.title).toBeTruthy()
    expect(m.year).toBeGreaterThan(1900)
    if (m.imdb) expect(m.imdb).toMatch(/^tt\d{7,8}$/)
    if (m.rt) expect(m.rt).toMatch(/^m\/[\w-]+$/)
  }
})
