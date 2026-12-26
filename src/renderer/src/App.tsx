import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppState, HistoryEntry, LinkKind, Movie, Outcome } from '../../shared/types'
import { api, titleSize } from './api'
import { Banner } from './components/Banner'
import { History } from './components/History'
import { Poster } from './components/Poster'
import { SettingsPage } from './components/SettingsPage'
import { Wheel, type WheelHandle } from './components/Wheel'
import { tick, trombone } from './sound'

type View = 'home' | 'wheel' | 'history' | 'settings'
type Phase = 'ready' | 'spinning' | 'landed'

const TABS: { view: View; label: string }[] = [
  { view: 'home', label: 'Home' },
  { view: 'wheel', label: 'Wheel' },
  { view: 'history', label: 'Past picks' },
  { view: 'settings', label: 'Settings' }
]

const page = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, transition: { duration: 0.12 } }
}

export function App() {
  const [state, setState] = useState<AppState | null>(null)
  const [movies, setMovies] = useState<Movie[]>([])
  const [view, setView] = useState<View>('home')
  const [phase, setPhase] = useState<Phase>('ready')
  const [winner, setWinner] = useState<number | null>(null)
  const [passing, setPassing] = useState<number | null>(null)
  const [shown, setShown] = useState<{ entry: HistoryEntry; fresh: boolean } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const wheel = useRef<WheelHandle>(null)
  const busy = useRef(false)

  const refresh = useCallback(async () => setState(await api.getState()), [])
  const deal = useCallback(async () => {
    const next = await api.getWheel()
    setMovies(next.movies)
    setPhase('ready')
    setWinner(null)
    setPassing(null)
    await refresh()
  }, [refresh])

  useEffect(() => {
    void deal()
    api.onScanned(() => void refresh())
  }, [deal, refresh])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 7000)
    return () => clearTimeout(timer)
  }, [toast])

  const report = useCallback((outcome: Outcome) => {
    if (!outcome.ok) setToast(outcome.error)
  }, [])
  const open = (kind: LinkKind, id?: string): void => void api.open(kind, id).then(report)
  const play = (id: string): void => void api.play(id).then(report)
  const locate = async (id: string): Promise<void> => {
    const next = await api.locate(id)
    setState(next)
    setShown((s) => s && { ...s, entry: next.history.find((h) => h.key === s.entry.key) ?? s.entry })
  }

  const sound = state?.settings.sound ?? false
  const spin = useCallback(async () => {
    if (busy.current || phase !== 'ready' || !wheel.current) return
    busy.current = true
    try {
      setPhase('spinning')
      const result = await api.spin()
      await wheel.current.spinTo(result.index)
      setWinner(result.index)
      setPassing(result.index)
      setPhase('landed')
      if (sound) trombone()
      await refresh()
      await new Promise((resolve) => setTimeout(resolve, 1100))
      setShown({ entry: result.pick, fresh: true })
    } catch {
      setToast('The wheel got stuck. Here is a new one.')
      await deal()
    } finally {
      busy.current = false
    }
  }, [phase, sound, refresh, deal])

  const close = useCallback(() => {
    if (shown?.fresh) void deal()
    setShown(null)
  }, [shown, deal])

  const covered = shown !== null || (state?.roundNotice ?? false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || view !== 'wheel' || covered || event.repeat) return
      event.preventDefault()
      void spin()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [spin, view, covered])

  if (!state) return null
  const { progress, history, settings } = state
  const current = passing === null ? null : movies[passing]
  const spinning = phase === 'spinning'

  return (
    <div className="app" data-view={view}>
      <div className="sunburst" aria-hidden="true" />

      <div className="shell" inert={covered}>
        <nav className="tabs" aria-label="Main">
          {TABS.map((tab) => (
            <button
              key={tab.view}
              aria-current={view === tab.view ? 'page' : undefined}
              disabled={spinning}
              onClick={() => setView(tab.view)}
            >
              {view === tab.view && <motion.span className="tab-pill" layoutId="tab" />}
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="wheel-place" aria-hidden={view !== 'wheel' && view !== 'home'}>
          <Wheel
            ref={wheel}
            movies={movies}
            mode={phase !== 'ready' ? phase : view === 'home' ? 'drift' : 'still'}
            winner={winner}
            version={settings.omdbKey}
            onPass={(index) => {
              setPassing(index)
              if (sound) tick()
            }}
          />
          <button
            className="hub"
            onClick={() => (view === 'wheel' ? void spin() : setView('wheel'))}
            disabled={phase !== 'ready' || (view !== 'wheel' && view !== 'home')}
            aria-label={view === 'wheel' ? 'Spin the wheel' : 'Go to the wheel'}
          >
            {spinning ? 'Uh oh' : phase === 'landed' ? 'Ouch' : 'Spin'}
          </button>
        </div>

        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.main key="home" className="home" {...page}>
              <h1 className="logo-title">
                <span>The Wheel</span>
                <span>of Boredom</span>
              </h1>
              <p className="lead">
                {progress.total} of the lowest-rated movies on Letterboxd. You spin, it picks, you watch. No appeals.
              </p>
              <button className="button custard big" onClick={() => setView('wheel')}>
                Step up to the wheel
              </button>
              <section className="recent">
                <div className="recent-head">
                  <h2>{history.length ? 'Last picks' : 'No picks yet'}</h2>
                  {history.length > 0 && (
                    <button className="text-link" onClick={() => setView('history')}>
                      See all {history.length}
                    </button>
                  )}
                </div>
                {history.length > 0 ? (
                  <ul>
                    {history.slice(0, 5).map((entry) => (
                      <li key={entry.key}>
                        <button
                          onClick={() => setShown({ entry, fresh: false })}
                          aria-label={`${entry.movie.title} (${entry.movie.year})`}
                          title={`${entry.movie.title} (${entry.movie.year})`}
                        >
                          <Poster movie={entry.movie} version={settings.omdbKey} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Your victims will line up here.</p>
                )}
              </section>
            </motion.main>
          )}

          {view === 'wheel' && (
            <motion.main key="wheel" className="spin-side" {...page}>
              <div className="call" aria-live={phase === 'landed' ? 'polite' : 'off'}>
                {current ? (
                  <>
                    <h1 style={titleSize(current.title)}>{current.title}</h1>
                    <p className="lead">
                      {current.year}
                      {phase === 'landed' && '. This is your evening now.'}
                    </p>
                  </>
                ) : (
                  <>
                    <h1 style={titleSize('24 bad movies, one spin')}>24 bad movies, one spin</h1>
                    <p className="lead">Press the middle of the wheel or hit the space bar.</p>
                  </>
                )}
              </div>
              <div className="round">
                <div
                  className="round-bar"
                  role="progressbar"
                  aria-label="Movies seen this round"
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.seen}
                >
                  <motion.span animate={{ width: `${(progress.seen / progress.total) * 100}%` }} />
                </div>
                <p>
                  {progress.seen} of {progress.total} movies have been on the wheel
                  {progress.round > 1 ? ` in round ${progress.round}` : ''}. None come back until all of them have.
                </p>
                {!settings.omdbKey && (
                  <p>
                    <button className="text-link" onClick={() => setView('settings')}>
                      Add a free OMDb key
                    </button>{' '}
                    to put posters on the wheel.
                  </p>
                )}
              </div>
            </motion.main>
          )}

          {view === 'history' && (
            <motion.main key="history" className="scroll" {...page}>
              <History
                history={history}
                version={settings.omdbKey}
                onShow={(entry) => setShown({ entry, fresh: false })}
                onPlay={play}
                onLocate={(id) => void locate(id)}
                onRemove={(key) => void api.removePick(key).then(setState)}
                onClear={() => void api.clearHistory().then(setState)}
                onWheel={() => setView('wheel')}
              />
            </motion.main>
          )}

          {view === 'settings' && (
            <motion.main key="settings" className="scroll" {...page}>
              <SettingsPage state={state} onState={setState} onOpenKeyPage={() => open('omdb-key')} />
            </motion.main>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {shown && (
          <Banner
            key={shown.entry.key}
            entry={shown.entry}
            fresh={shown.fresh}
            settings={settings}
            onClose={close}
            onOpen={open}
            onPlay={play}
            onLocate={(id) => void locate(id)}
            onSettings={() => {
              close()
              setView('settings')
            }}
          />
        )}
        {!shown && state.roundNotice && (
          <motion.div key="round" className="stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="stage-dim" />
            <motion.div
              className="notice"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="round-title"
              initial={{ scale: 0.6, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 240, damping: 16 }}
            >
              <h2 id="round-title">You&apos;ve seen all {progress.total}</h2>
              <p>
                Every single movie has been on the wheel. The list has started over, so from here on you&apos;ll see the same
                movies again. Maybe go outside?
              </p>
              <button
                className="button custard big"
                autoFocus
                onClick={() => {
                  void api.dismissRoundNotice().then(refresh)
                }}
              >
                Keep spinning
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="alert"
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
