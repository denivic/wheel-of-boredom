import { randomInt, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron'
import movieList from '../../resources/movies.json'
import {
  WHEEL_SIZE,
  type Api,
  type AppState,
  type HistoryEntry,
  type Movie,
  type Outcome,
  type Pick,
  type Progress,
  type Settings
} from '../shared/types'
import { deal, newDeck, reconcile, spin, type Deck } from './deck'
import { DetailsService } from './details'
import { resolveFolder, scanLibrary, withTimeout, type Library } from './library'
import { movieUrl, shortcutUrl } from './links'
import { DEFAULT_NAMING } from './naming'
import { JsonStore } from './store'

interface Saved {
  settings: Settings
  deck: Deck
  roundNotice: boolean
  history: Pick[]
  /** Files the user pointed to by hand. */
  located: Record<string, string>
}

const movies = movieList as Movie[]
const pool = movies.map((m) => m.id)
const byId = new Map(movies.map((m) => [m.id, m]))
// crypto.randomInt draws from the system's secure generator and has no modulo bias.
const secureRandom = (max: number): number => randomInt(max)

const defaults: Settings = {
  folder: '',
  naming: DEFAULT_NAMING,
  omdbKey: '',
  shortcutLabel: 'Open my server',
  shortcutUrl: '',
  sound: true
}

// Lets tests run against a throwaway profile.
if (process.env.WOB_USER_DATA) app.setPath('userData', process.env.WOB_USER_DATA)

protocol.registerSchemesAsPrivileged([{ scheme: 'wob', privileges: { standard: true, secure: true } }])

let window: BrowserWindow | null = null
let store: JsonStore<Saved>
let details: DetailsService
let library: Library = {
  files: {},
  scan: { status: 'no-folder', videos: 0, matched: 0, skipped: [], skippedCount: 0 }
}

function getMovie(id: unknown): Movie {
  const movie = byId.get(String(id))
  if (!movie) throw new Error('Unknown film')
  return movie
}

const progress = (): Progress => ({
  seen: store.data.deck.seen.length,
  total: pool.length,
  round: store.data.deck.round
})

const fileFor = (id: string): string | null => store.data.located[id] ?? library.files[id] ?? null

const entry = (pick: Pick): HistoryEntry => ({ ...pick, movie: getMovie(pick.movieId), file: fileFor(pick.movieId) })

const state = (): AppState => ({
  settings: store.data.settings,
  progress: progress(),
  history: store.data.history.map(entry),
  scan: library.scan,
  roundNotice: store.data.roundNotice,
  platform: process.platform
})

async function scan(): Promise<AppState> {
  const { folder, naming } = store.data.settings
  const result = await scanLibrary(resolveFolder(folder, process.platform, process.getuid?.()), naming, movies)
  // Settings may have changed while a slow drive was answering.
  const now = store.data.settings
  if (now.folder === folder && now.naming === naming) library = result
  return state()
}

async function openExternal(url: string | null): Promise<Outcome> {
  if (!url) return { ok: false, error: 'That shortcut is not a valid address. Check it in Settings.' }
  try {
    await shell.openExternal(url)
    return { ok: true }
  } catch {
    return { ok: false, error: 'No app on this computer can open that address.' }
  }
}

const api: Api = {
  getState: async () => state(),

  getWheel: async () => {
    if (!store.data.deck.wheel || store.data.deck.wheel.spun) {
      const deck = deal(store.data.deck, pool, WHEEL_SIZE, secureRandom)
      store.update({ deck, roundNotice: store.data.roundNotice || deck.wheel!.startsNewRound })
    }
    const wheel = store.data.deck.wheel!
    return { movies: wheel.ids.map(getMovie), startsNewRound: wheel.startsNewRound }
  },

  spin: async () => {
    const { deck, index } = spin(store.data.deck, secureRandom)
    const pick: Pick = { key: randomUUID(), movieId: deck.wheel!.ids[index], at: new Date().toISOString() }
    store.update({ deck, history: [pick, ...store.data.history] })
    return { index, pick: entry(pick), progress: progress() }
  },

  dismissRoundNotice: async () => store.update({ roundNotice: false }),

  getDetails: async (id) => details.get(getMovie(id)),

  saveSettings: async (patch) => {
    const before = store.data.settings
    const known = Object.fromEntries(
      Object.entries(patch).filter(([k, v]) => k in defaults && typeof v === typeof defaults[k as keyof Settings])
    )
    const settings = { ...before, ...known }
    settings.omdbKey = settings.omdbKey.trim()
    store.update({ settings })
    return settings.folder !== before.folder || settings.naming !== before.naming ? scan() : state()
  },

  chooseFolder: async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: 'Choose your movie folder',
      properties: ['openDirectory']
    })
    return canceled ? state() : api.saveSettings({ folder: filePaths[0] })
  },

  rescan: scan,

  checkKey: async (key) => details.checkKey(String(key)),

  open: async (kind, id) => {
    if (kind === 'omdb-key') return openExternal('https://www.omdbapi.com/apikey.aspx')
    const movie = getMovie(id)
    return openExternal(
      kind === 'shortcut' ? shortcutUrl(store.data.settings.shortcutUrl, movie) : movieUrl(kind, movie)
    )
  },

  play: async (id) => {
    const file = fileFor(getMovie(id).id)
    if (!file) return { ok: false, error: 'No file is linked to this movie yet.' }
    try {
      await withTimeout(stat(file), 10_000)
    } catch {
      return { ok: false, error: `Can't reach ${file}. If it's on a network drive, check that it's connected.` }
    }
    const error = await shell.openPath(file)
    return error ? { ok: false, error } : { ok: true }
  },

  locate: async (id) => {
    const movie = getMovie(id)
    const { canceled, filePaths } = await dialog.showOpenDialog(window!, {
      title: `Find ${movie.title} (${movie.year})`,
      defaultPath: resolveFolder(store.data.settings.folder, process.platform, process.getuid?.()) || undefined,
      properties: ['openFile']
    })
    if (!canceled) store.update({ located: { ...store.data.located, [movie.id]: filePaths[0] } })
    return state()
  },

  removePick: async (key) => {
    store.update({ history: store.data.history.filter((p) => p.key !== key) })
    return state()
  },

  clearHistory: async () => {
    store.update({ history: [] })
    return state()
  }
}

const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
const pageUrl = devUrl ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href

function createWindow(): void {
  const icon = join(__dirname, '../../resources/icon.png')
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 700,
    show: false,
    backgroundColor: '#d3195f',
    autoHideMenuBar: true,
    icon: process.platform === 'linux' && existsSync(icon) ? icon : undefined,
    webPreferences: { preload: join(__dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true }
  })
  window.once('ready-to-show', () => window?.show())
  window.on('closed', () => (window = null))
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  void window.loadURL(pageUrl)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
  app.on('activate', () => window ?? createWindow())

  void app.whenReady().then(() => {
    const dir = app.getPath('userData')
    store = new JsonStore<Saved>(join(dir, 'wheel.json'), {
      settings: defaults,
      deck: newDeck(),
      roundNotice: false,
      history: [],
      located: {}
    })
    store.update({
      settings: { ...defaults, ...store.data.settings },
      deck: reconcile(store.data.deck, pool),
      history: store.data.history.filter((p) => byId.has(p.movieId))
    })
    details = new DetailsService(
      join(dir, 'film-cache'),
      (url, init) => net.fetch(url, init),
      () => store.data.settings.omdbKey,
      new Set(movies.flatMap((m) => m.imdb ?? []))
    )

    for (const [name, handler] of Object.entries(api)) {
      ipcMain.handle(name, (event, ...args) => {
        const from = event.senderFrame?.url ?? ''
        if (!from.startsWith(devUrl ?? pageUrl)) throw new Error('Blocked')
        return (handler as (...a: unknown[]) => unknown)(...args)
      })
    }

    // wob://poster/<film id>?large
    protocol.handle('wob', async (request) => {
      const url = new URL(request.url)
      const movie = byId.get(decodeURIComponent(url.pathname.slice(1)))
      const image = movie && (await details.poster(movie, url.searchParams.has('large')))
      if (!image) return new Response(null, { status: 404 })
      return new Response(new Uint8Array(image), {
        headers: { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' }
      })
    })

    createWindow()
    void scan().then(() => window?.webContents.send('scanned'))
  })
}
