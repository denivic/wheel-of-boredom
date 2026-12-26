import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Movie, ScanResult } from '../shared/types'
import { compileNaming, isVideo, normaliseTitle } from './naming'

const MAX_DEPTH = 4
const SCAN_TIMEOUT_MS = 60_000

/** Rejects when a sleeping or disconnected network drive never answers. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out')), ms)
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}

/** Turns an smb:// address into the path each system uses for a connected share. */
export function resolveFolder(input: string, platform: string, uid = 1000): string {
  const folder = input.trim().replace(/^"(.*)"$/, '$1')
  const smb = /^smb:\/\/(?:[^@/]+@)?([^/]+)\/([^/]+)\/?(.*)$/i.exec(folder)
  if (!smb) return folder
  const [host, share, rest] = smb.slice(1).map(decodeURIComponent)
  if (platform === 'win32') return `\\\\${[host, share, ...rest.split('/')].filter(Boolean).join('\\')}`
  const root =
    platform === 'darwin' ? `/Volumes/${share}` : `/run/user/${uid}/gvfs/smb-share:server=${host},share=${share}`
  return rest ? `${root}/${rest.replace(/\/$/, '')}` : root
}

async function listVideos(root: string): Promise<{ name: string; path: string }[]> {
  const found: { name: string; path: string }[] = []
  const walk = async (dir: string, depth: number): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
      // One unreadable subfolder should not fail the whole scan.
      if (depth === 0) throw error
      return []
    })
    const folders: string[] = []
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) folders.push(path)
      else if (isVideo(entry.name)) found.push({ name: entry.name, path })
    }
    if (depth < MAX_DEPTH) for (const folder of folders) await walk(folder, depth + 1)
  }
  await walk(root, 0)
  return found
}

export interface Library {
  files: Record<string, string>
  scan: ScanResult
}

const empty = (status: ScanResult['status']): Library => ({
  files: {},
  scan: { status, videos: 0, matched: 0, skipped: [], skippedCount: 0 }
})

export async function scanLibrary(folder: string, naming: string, movies: readonly Movie[]): Promise<Library> {
  if (!folder) return empty('no-folder')
  const parse = compileNaming(naming)
  if (!parse) return empty('bad-pattern')

  let videos: { name: string; path: string }[]
  try {
    videos = await withTimeout(listVideos(folder), SCAN_TIMEOUT_MS)
  } catch {
    return empty('unreachable')
  }

  const byTitle = new Map<string, { year: number | null; path: string }[]>()
  const skipped: string[] = []
  for (const video of videos) {
    const name = parse(video.name)
    if (!name) {
      skipped.push(video.name)
      continue
    }
    const key = normaliseTitle(name.title)
    byTitle.set(key, [...(byTitle.get(key) ?? []), { year: name.year, path: video.path }])
  }

  const files: Record<string, string> = {}
  for (const movie of movies) {
    const candidates = byTitle.get(normaliseTitle(movie.title)) ?? []
    // Release years often differ by one between sources, so allow that as a second choice.
    const match =
      candidates.find((c) => c.year === movie.year) ??
      candidates.find((c) => c.year === null) ??
      candidates.find((c) => c.year !== null && Math.abs(c.year - movie.year) === 1)
    if (match) files[movie.id] = match.path
  }
  return {
    files,
    scan: {
      status: 'ok',
      videos: videos.length,
      matched: Object.keys(files).length,
      skipped: skipped.slice(0, 5),
      skippedCount: skipped.length
    }
  }
}
