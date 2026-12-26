import { animate, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type { DetailsResult, HistoryEntry, LinkKind, Settings } from '../../../shared/types'
import { reducedMotion, titleSize, useDetails } from '../api'
import imdbLogo from '../assets/imdb.svg'
import rtLogo from '../assets/rotten-tomatoes.svg'
import { Confetti } from './Confetti'
import { Icon } from './Icon'
import { Poster } from './Poster'

interface Props {
  entry: HistoryEntry
  settings: Settings
  /** True right after a spin, false when opened from the history. */
  fresh: boolean
  onClose(): void
  onOpen(kind: LinkKind, movieId: string): void
  onPlay(movieId: string): void
  onLocate(movieId: string): void
  onSettings(): void
}

/** Counts up to its value so a low score lands with some drama. */
function Score({ value, digits, suffix }: { value: number; digits: number; suffix: string }) {
  const [shown, setShown] = useState(reducedMotion() ? value : 0)
  useEffect(() => {
    if (reducedMotion()) return
    const run = animate(0, value, { duration: 1.1, delay: 0.7, ease: 'easeOut', onUpdate: setShown })
    return () => run.stop()
  }, [value])
  return (
    <strong className="score">
      {shown.toFixed(digits)}
      <small>{suffix}</small>
    </strong>
  )
}

const problemText: Record<NonNullable<DetailsResult['problem']>, string> = {
  'no-key': 'Add a free OMDb key in Settings to get the plot, poster and Rotten Tomatoes score.',
  'bad-key': 'OMDb rejected your key, so some details are missing. Check it in Settings.',
  limit: 'Your OMDb key has used its lookups for today. Missing details will fill in tomorrow.',
  offline: "OMDb can't be reached right now, so some details are missing.",
  'not-found': 'OMDb has nothing on this one. Even the database looked away.'
}

const drop = (delay: number) => ({
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, type: 'spring' as const, stiffness: 260, damping: 24 }
})

export function Banner({ entry, settings, fresh, onClose, onOpen, onPlay, onLocate, onSettings }: Props) {
  const { movie, file } = entry
  const result = useDetails(movie.id, settings.omdbKey)
  const details = result?.details
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    dialog.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
      if (event.key !== 'Tab') return
      const items = [...dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')]
      const edge = event.shiftKey ? items[0] : items[items.length - 1]
      if (document.activeElement === edge || document.activeElement === dialog.current) {
        event.preventDefault()
        ;(event.shiftKey ? items[items.length - 1] : items[0]).focus()
      }
    }
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('keydown', onKey)
      before?.focus({ preventScroll: true })
    }
  }, [onClose])

  const facts = [
    String(movie.year),
    details?.runtimeMin ? `${details.runtimeMin} min` : null,
    details?.genres.slice(0, 3).join(', ') || null
  ].filter((f) => f !== null)

  const imdbRating = details?.imdbRating ?? null
  const rtScore = details?.rtScore ?? null

  return (
    <motion.div className="stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="stage-dim" onClick={onClose} />
      <motion.div
        ref={dialog}
        className="banner"
        role="dialog"
        aria-modal="true"
        aria-label={`${movie.title} (${movie.year})`}
        tabIndex={-1}
        initial={{ clipPath: 'inset(-80px 50% -80px 50%)' }}
        animate={{ clipPath: 'inset(-80px 0% -80px 0%)' }}
        exit={{ clipPath: 'inset(-80px 50% -80px 50%)' }}
        transition={{ duration: 0.55, ease: [0.2, 0.9, 0.25, 1] }}
      >
        <div className="banner-cloth" />
        <button className="round-button banner-close" onClick={onClose} aria-label="Close">
          <Icon name="close" />
        </button>
        <div className="banner-inner">
          <motion.div
            className="banner-poster"
            initial={{ y: 90, rotate: 9, scale: 0.7, opacity: 0 }}
            animate={{ y: 0, rotate: -4, scale: 1, opacity: 1 }}
            transition={{ delay: 0.22, type: 'spring', stiffness: 170, damping: 14 }}
          >
            <Poster movie={movie} large version={settings.omdbKey} />
          </motion.div>

          <div className="banner-text">
            <motion.h2 {...drop(0.3)} style={titleSize(movie.title)}>
              {movie.title}
            </motion.h2>
            <motion.ul {...drop(0.36)} className="facts">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </motion.ul>
            <motion.div {...drop(0.42)} className="plot">
              {result === null ? (
                <p className="loading">Digging up the evidence…</p>
              ) : (
                <>
                  {details?.plot && <p>{details.plot}</p>}
                  {(details?.director || details?.cast) && (
                    <p className="credits">
                      {details.director && `Directed by ${details.director}. `}
                      {details.cast && `With ${details.cast}.`}
                    </p>
                  )}
                  {result.problem && <p className="credits">{problemText[result.problem]}</p>}
                </>
              )}
            </motion.div>

            <motion.div {...drop(0.5)} className="ratings">
              <div className="rating">
                <button className="logo" onClick={() => onOpen('imdb', movie.id)} aria-label="Open on IMDb">
                  <img src={imdbLogo} alt="IMDb" />
                </button>
                <div>
                  {imdbRating !== null ? (
                    <Score value={imdbRating} digits={1} suffix="/10" />
                  ) : (
                    <strong className="score none">{result ? 'No score' : '…'}</strong>
                  )}
                  <button className="text-link" onClick={() => onOpen('imdb-reviews', movie.id)}>
                    {details?.imdbVotes
                      ? `User reviews, ${details.imdbVotes.toLocaleString()} votes`
                      : 'Read user reviews'}
                  </button>
                </div>
              </div>
              <div className="rating">
                <button className="logo" onClick={() => onOpen('rt', movie.id)} aria-label="Open on Rotten Tomatoes">
                  <img src={rtLogo} alt="Rotten Tomatoes" />
                </button>
                <div>
                  {rtScore !== null ? (
                    <Score value={rtScore} digits={0} suffix="% critics" />
                  ) : (
                    <strong className="score none">{result ? 'No score' : '…'}</strong>
                  )}
                  <button className="text-link" onClick={() => onOpen('rt-reviews', movie.id)}>
                    Read user reviews
                  </button>
                </div>
              </div>
            </motion.div>

            <motion.div {...drop(0.58)} className="actions">
              {file ? (
                <button className="button grape" onClick={() => onPlay(movie.id)}>
                  <Icon name="play" /> Play movie
                </button>
              ) : (
                <button className="button" onClick={() => onLocate(movie.id)}>
                  <Icon name="folder" /> Find the file
                </button>
              )}
              <button className="button pink" onClick={() => onOpen('trailer', movie.id)}>
                <Icon name="film" /> Trailer on YouTube
              </button>
              {settings.shortcutUrl ? (
                <button className="button teal" onClick={() => onOpen('shortcut', movie.id)}>
                  <Icon name="link" /> {settings.shortcutLabel || 'Open shortcut'}
                </button>
              ) : (
                <button className="button" onClick={onSettings}>
                  <Icon name="link" /> Set up a shortcut
                </button>
              )}
            </motion.div>
          </div>
        </div>
      </motion.div>
      {fresh && <Confetti />}
    </motion.div>
  )
}
