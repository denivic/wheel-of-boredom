export const WHEEL_SIZE = 24

/** One film from the bundled list. `id` is its Letterboxd slug. */
export interface Movie {
  id: string
  title: string
  year: number
  imdb: string | null
  rt: string | null
}

export interface Details {
  imdbId: string | null
  plot: string | null
  runtimeMin: number | null
  genres: string[]
  director: string | null
  cast: string | null
  imdbRating: number | null
  imdbVotes: number | null
  /** Rotten Tomatoes critics score in percent. */
  rtScore: number | null
  hasPoster: boolean
}

export interface DetailsResult {
  details: Details | null
  /** Why there are no details, when there are none. */
  problem: 'no-key' | 'bad-key' | 'limit' | 'offline' | 'not-found' | null
}

export interface WheelView {
  movies: Movie[]
  /** True on the first wheel dealt after every film has been shown. */
  startsNewRound: boolean
}

export interface Progress {
  seen: number
  total: number
  round: number
}

export interface Pick {
  key: string
  movieId: string
  at: string
}

export interface SpinResult {
  index: number
  pick: HistoryEntry
  progress: Progress
}

export interface HistoryEntry extends Pick {
  movie: Movie
  /** Path of the matching file, when one is known. */
  file: string | null
}

export interface Settings {
  folder: string
  naming: string
  omdbKey: string
  shortcutLabel: string
  shortcutUrl: string
  sound: boolean
}

export interface ScanResult {
  status: 'no-folder' | 'ok' | 'unreachable' | 'bad-pattern'
  videos: number
  matched: number
  /** A few video names that do not follow the naming pattern. */
  skipped: string[]
  skippedCount: number
}

export interface AppState {
  settings: Settings
  progress: Progress
  history: HistoryEntry[]
  scan: ScanResult
  /** True until the "you have seen everything" notice is dismissed. */
  roundNotice: boolean
  platform: string
}

export type LinkKind = 'imdb' | 'imdb-reviews' | 'rt' | 'rt-reviews' | 'trailer' | 'letterboxd' | 'shortcut' | 'omdb-key'

export type Outcome = { ok: true } | { ok: false; error: string }

export interface Api {
  getState(): Promise<AppState>
  getWheel(): Promise<WheelView>
  spin(): Promise<SpinResult>
  dismissRoundNotice(): Promise<void>
  getDetails(movieId: string): Promise<DetailsResult>
  saveSettings(patch: Partial<Settings>): Promise<AppState>
  chooseFolder(): Promise<AppState>
  rescan(): Promise<AppState>
  checkKey(key: string): Promise<Outcome>
  open(kind: LinkKind, movieId?: string): Promise<Outcome>
  play(movieId: string): Promise<Outcome>
  locate(movieId: string): Promise<AppState>
  removePick(key: string): Promise<AppState>
  clearHistory(): Promise<AppState>
}

export interface Bridge extends Api {
  /** Runs the callback once the folder scan at startup is done. */
  onScanned(callback: () => void): void
}
