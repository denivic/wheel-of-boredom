import { createReadStream } from 'node:fs'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import type { Details, DetailsResult, Movie, Outcome } from '../shared/types'
import { JsonStore } from './store'

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>
type Problem = NonNullable<DetailsResult['problem']>
interface Cached {
  at: number
  details: Details
  poster: string | null
}

const DAY = 86_400_000
const FRESH_FOR = 30 * DAY
const RATINGS_FRESH_FOR = 7 * DAY
const RATINGS_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz'
const PARALLEL = 6

const text = (value: unknown): string | null => (typeof value === 'string' && value && value !== 'N/A' ? value : null)
const number = (value: unknown): number | null => {
  const n = Number.parseFloat(text(value)?.replace(/,/g, '') ?? '')
  return Number.isFinite(n) ? n : null
}

export function parseOmdb(raw: Record<string, unknown>): { details: Details; poster: string | null } {
  const ratings = Array.isArray(raw.Ratings) ? (raw.Ratings as { Source?: string; Value?: string }[]) : []
  const poster = text(raw.Poster)
  return {
    poster: poster?.startsWith('https://') ? poster : null,
    details: {
      imdbId: text(raw.imdbID),
      plot: text(raw.Plot),
      runtimeMin: number(raw.Runtime),
      genres: text(raw.Genre)?.split(', ') ?? [],
      director: text(raw.Director),
      cast: text(raw.Actors),
      imdbRating: number(raw.imdbRating),
      imdbVotes: number(raw.imdbVotes),
      rtScore: number(ratings.find((r) => r.Source === 'Rotten Tomatoes')?.Value),
      hasPoster: poster !== null
    }
  }
}

/** Film details and posters from OMDb, with IMDb's public ratings file as the fallback. Everything is cached. */
export class DetailsService {
  private readonly cache: JsonStore<{ films: Record<string, Cached> }>
  private readonly pending = new Map<string, Promise<unknown>>()
  private readonly waiting: (() => void)[] = []
  private active = 0
  private ratings: Promise<Map<string, [number, number]>> | null = null

  constructor(
    private readonly dir: string,
    private readonly fetch: Fetch,
    private readonly key: () => string,
    private readonly imdbIds: ReadonlySet<string>
  ) {
    this.cache = new JsonStore(join(dir, 'details.json'), { films: {} })
  }

  /** Shares one request between callers that ask for the same thing at once. */
  private once<T>(name: string, work: () => Promise<T>): Promise<T> {
    const running = this.pending.get(name) as Promise<T> | undefined
    if (running) return running
    const started = work().finally(() => this.pending.delete(name))
    this.pending.set(name, started)
    return started
  }

  private async limited<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= PARALLEL) await new Promise<void>((resolve) => this.waiting.push(resolve))
    else this.active++
    try {
      return await work()
    } finally {
      const next = this.waiting.shift()
      if (next) next()
      else this.active--
    }
  }

  private async askOmdb(query: Record<string, string>): Promise<Record<string, unknown> | Problem> {
    const url = `https://www.omdbapi.com/?${new URLSearchParams({ apikey: this.key(), ...query })}`
    try {
      const response = await this.limited(() => this.fetch(url, { signal: AbortSignal.timeout(15_000) }))
      const body = (await response.json()) as Record<string, unknown>
      if (body.Response === 'True') return body
      const error = String(body.Error ?? '')
      if (/limit/i.test(error)) return 'limit'
      if (/key/i.test(error)) return 'bad-key'
      return 'not-found'
    } catch {
      return 'offline'
    }
  }

  async checkKey(key: string): Promise<Outcome> {
    const probe = new DetailsService(this.dir, this.fetch, () => key.trim(), this.imdbIds)
    const answer = await probe.askOmdb({ i: 'tt1098327' })
    if (typeof answer === 'object') return { ok: true }
    const errors: Record<Problem, string> = {
      'no-key': 'Enter a key first.',
      'bad-key': 'OMDb rejected this key. Check it against the email, and that you clicked the activation link.',
      limit: 'The key works, but it has used its 1,000 lookups for today.',
      offline: 'OMDb could not be reached. Check your connection.',
      'not-found': 'OMDb gave an unexpected answer. Try again.'
    }
    return { ok: false, error: errors[answer] }
  }

  get(movie: Movie): Promise<DetailsResult> {
    return this.once(`details:${movie.id}`, async () => {
      const cached = this.cache.data.films[movie.id]
      if (cached && Date.now() - cached.at < FRESH_FOR) return { details: cached.details, problem: null }

      let problem: Problem = 'no-key'
      if (this.key()) {
        const answer = await this.askOmdb(
          movie.imdb ? { i: movie.imdb } : { t: movie.title, y: String(movie.year), type: 'movie' }
        )
        if (typeof answer === 'object') {
          const parsed = parseOmdb(answer)
          const entry = { at: Date.now(), ...parsed }
          this.cache.update({ films: { ...this.cache.data.films, [movie.id]: entry } })
          return { details: parsed.details, problem: null }
        }
        problem = answer
      }
      return { details: cached?.details ?? (await this.fromRatingsFile(movie)), problem }
    })
  }

  /** IMDb rating only, for when OMDb is not available. */
  private async fromRatingsFile(movie: Movie): Promise<Details | null> {
    this.ratings ??= this.loadRatings()
    const rating = await this.ratings.catch(() => {
      this.ratings = null
      return null
    })
    const found = movie.imdb ? rating?.get(movie.imdb) : undefined
    if (!found) return null
    return {
      ...parseOmdb({}).details,
      imdbId: movie.imdb,
      imdbRating: found[0],
      imdbVotes: found[1]
    }
  }

  private async loadRatings(): Promise<Map<string, [number, number]>> {
    const file = join(this.dir, 'title.ratings.tsv.gz')
    const age = await stat(file).then((s) => Date.now() - s.mtimeMs, () => Infinity)
    if (age > RATINGS_FRESH_FOR) {
      try {
        await this.download(RATINGS_URL, file)
      } catch (error) {
        if (age === Infinity) throw error
      }
    }
    const result = new Map<string, [number, number]>()
    const source = createReadStream(file)
    const unzipped = createGunzip()
    source.on('error', (error) => unzipped.destroy(error))
    for await (const line of createInterface({ input: source.pipe(unzipped) })) {
      const [id, rating, votes] = line.split('\t')
      if (this.imdbIds.has(id)) result.set(id, [Number(rating), Number(votes)])
    }
    return result
  }

  private async download(url: string, file: string): Promise<void> {
    const response = await this.fetch(url, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    await mkdir(join(file, '..'), { recursive: true })
    await writeFile(`${file}.tmp`, Buffer.from(await response.arrayBuffer()))
    await rename(`${file}.tmp`, file)
  }

  /** Poster image bytes, or null when there is no poster. */
  poster(movie: Movie, large: boolean): Promise<Buffer | null> {
    const name = `${movie.id}${large ? '-large' : ''}.jpg`
    return this.once(`poster:${name}`, async () => {
      const file = join(this.dir, 'posters', name)
      const saved = await readFile(file).catch(() => null)
      if (saved) return saved
      await this.get(movie)
      const url = this.cache.data.films[movie.id]?.poster
      if (!url) return null
      try {
        const sized = url.replace(/_SX\d+(?=\.\w+$)/, large ? '_SX900' : '_SX400')
        await this.limited(() => this.download(sized, file))
        return await readFile(file)
      } catch {
        return null
      }
    })
  }
}
