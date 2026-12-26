import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import movieList from '../resources/movies.json'
import type { Movie } from '../src/shared/types'
import { parseOmdb } from '../src/main/details'
import { resolveFolder, scanLibrary, withTimeout } from '../src/main/library'
import { movieUrl, shortcutUrl } from '../src/main/links'
import { compileNaming, normaliseTitle } from '../src/main/naming'
import { JsonStore } from '../src/main/store'

const movies = movieList as Movie[]
const find = (id: string): Movie => movies.find((m) => m.id === id)!
let dir: string
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'wob-'))))
afterAll(() => rm(dir, { recursive: true, force: true }))

describe('naming patterns', () => {
  const cases: [string, string, string, number | null][] = [
    ['{title} ({year})', 'Cats (2019).mkv', 'Cats', 2019],
    ['{title} ({year})', 'Cats (2019) [1080p].mkv', 'Cats', 2019],
    ['{title} ({year})', 'Movie (Part 2) (2008).mp4', 'Movie (Part 2)', 2008],
    ['{title}.{year}', 'Shark.Exorcist.2015.1080p.WEB.mkv', 'Shark.Exorcist', 2015],
    ['{year} - {title}', '2015 - Shark Exorcist.avi', 'Shark Exorcist', 2015],
    ['{title} [{year}]', 'Cats [2019].mkv', 'Cats', 2019],
    ['{title}', 'Cats.mkv', 'Cats', null]
  ]
  it.each(cases)('%s reads %s', (pattern, file, title, year) => {
    expect(compileNaming(pattern)!(file)).toEqual({ title, year })
  })
  it('rejects files and patterns that do not fit', () => {
    expect(compileNaming('{title} ({year})')!('Cats 2019.mkv')).toBeNull()
    expect(compileNaming('{year}')).toBeNull()
    expect(compileNaming('')).toBeNull()
  })
  it('ignores punctuation, accents and case', () => {
    expect(normaliseTitle('Winnie-the-Pooh: Blood & Honey')).toBe(normaliseTitle('winnie the pooh - blood and honey'))
    expect(normaliseTitle('Amélie')).toBe('amelie')
  })
})

describe('library scan', () => {
  it('finds films in nested folders and reports what it skipped', async () => {
    const root = join(dir, 'movies')
    await mkdir(join(root, 'whatever', 'deeper'), { recursive: true })
    for (const f of [
      'Dragonball Evolution (2009).mkv',
      'whatever/Jeepers Creepers - Reborn (2022) 1080p.mp4',
      'whatever/deeper/The Mouse Trap (2023).avi',
      'War of the Worlds (2005).mkv',
      'holiday video.mp4',
      'notes.txt'
    ])
      await writeFile(join(root, f), '')
    const { files, scan } = await scanLibrary(root, '{title} ({year})', movies)
    expect(Object.keys(files).sort()).toEqual(
      movies
        .filter((m) => ['Dragonball Evolution', 'Jeepers Creepers: Reborn', 'The Mouse Trap'].includes(m.title))
        .map((m) => m.id)
        .sort()
    )
    expect(scan).toMatchObject({ status: 'ok', videos: 5, matched: 3, skipped: ['holiday video.mp4'], skippedCount: 1 })
  })
  it('reports problems instead of throwing', async () => {
    expect((await scanLibrary('', '{title}', movies)).scan.status).toBe('no-folder')
    expect((await scanLibrary(join(dir, 'gone'), '{title}', movies)).scan.status).toBe('unreachable')
    expect((await scanLibrary(dir, 'oops', movies)).scan.status).toBe('bad-pattern')
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toThrow('Timed out')
  })
  it('translates smb addresses per system', () => {
    const url = 'smb://nas.local/media/Bad%20Movies'
    expect(resolveFolder(url, 'win32')).toBe('\\\\nas.local\\media\\Bad Movies')
    expect(resolveFolder(url, 'darwin')).toBe('/Volumes/media/Bad Movies')
    expect(resolveFolder(url, 'linux', 1000)).toBe(
      '/run/user/1000/gvfs/smb-share:server=nas.local,share=media/Bad Movies'
    )
    expect(resolveFolder('\\\\NAS\\media', 'win32')).toBe('\\\\NAS\\media')
    expect(resolveFolder('/mnt/nas', 'linux')).toBe('/mnt/nas')
  })
})

describe('links', () => {
  const movie = find('dragonball-evolution')
  it('fills in the shortcut', () => {
    expect(shortcutUrl('192.168.1.10:8080', movie)).toBe('http://192.168.1.10:8080/')
    expect(shortcutUrl('nas:8080/#/search', movie)).toBe('http://nas:8080/#/search')
    expect(shortcutUrl('https://nas.local/?q={title}&y={year}&i={imdb}', movie)).toBe(
      'https://nas.local/?q=Dragonball%20Evolution&y=2009&i=tt1098327'
    )
    for (const bad of ['', 'javascript:alert(1)', 'file:///etc/passwd', 'http://'])
      expect(shortcutUrl(bad, movie)).toBeNull()
  })
  it('links to the review pages, or a search when the id is unknown', () => {
    expect(movieUrl('imdb-reviews', movie)).toBe('https://www.imdb.com/title/tt1098327/reviews/')
    expect(movieUrl('rt-reviews', movie)).toBe('https://www.rottentomatoes.com/m/dragonball/reviews/all-audience')
    expect(movieUrl('rt', { ...movie, rt: null })).toContain('/search?search=Dragonball%20Evolution')
    expect(movieUrl('imdb', { ...movie, imdb: null })).toContain('/find/?q=')
  })
})

it('reads OMDb answers and their gaps', () => {
  const { details, poster } = parseOmdb({
    imdbID: 'tt1',
    Runtime: '85 min',
    Genre: 'Action, Comedy',
    imdbRating: '2.5',
    imdbVotes: '84,123',
    Poster: 'https://x/y.jpg',
    Ratings: [{ Source: 'Rotten Tomatoes', Value: '0%' }]
  })
  expect(details).toMatchObject({ runtimeMin: 85, genres: ['Action', 'Comedy'], imdbVotes: 84123, rtScore: 0 })
  expect(poster).toBe('https://x/y.jpg')
  expect(parseOmdb({ imdbRating: 'N/A', Poster: 'N/A' }).details).toMatchObject({
    imdbRating: null,
    rtScore: null,
    hasPoster: false
  })
})

it('survives a damaged save file', async () => {
  const file = join(dir, 'save.json')
  await writeFile(file, '{"a": 2')
  const store = new JsonStore(file, { a: 1 })
  expect(store.data).toEqual({ a: 1 })
  store.update({ a: 3 })
  expect(new JsonStore(file, { a: 1 }).data).toEqual({ a: 3 })
})
