import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import type { HistoryEntry } from '../../../shared/types'
import { useDetails } from '../api'
import imdbLogo from '../assets/imdb.svg'
import { Icon } from './Icon'
import { Poster } from './Poster'

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', hour12: false })

interface RowProps {
  entry: HistoryEntry
  version: string
  onShow(entry: HistoryEntry): void
  onPlay(movieId: string): void
  onLocate(movieId: string): void
  onRemove(key: string): void
}

function Row({ entry, version, onShow, onPlay, onLocate, onRemove }: RowProps) {
  const { movie } = entry
  const details = useDetails(movie.id, version)?.details
  return (
    <motion.li
      className="pick"
      layout="position"
      exit={{ opacity: 0, x: -60 }}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
    >
      <button className="pick-main" onClick={() => onShow(entry)}>
        <Poster movie={movie} version={version} />
        <span>
          <span className="pick-title">{movie.title}</span>
          <span className="pick-meta">
            {movie.year}, spun {when.format(new Date(entry.at))}
          </span>
        </span>
      </button>
      {details?.imdbRating != null && (
        <span className="pick-score">
          <img src={imdbLogo} alt="IMDb" /> {details.imdbRating.toFixed(1)}
        </span>
      )}
      {entry.file ? (
        <button className="button grape" onClick={() => onPlay(movie.id)}>
          <Icon name="play" /> Play movie
        </button>
      ) : (
        <button className="button" onClick={() => onLocate(movie.id)}>
          <Icon name="folder" /> Find the file
        </button>
      )}
      <button className="round-button" onClick={() => onRemove(entry.key)} aria-label={`Remove ${movie.title}`}>
        <Icon name="trash" />
      </button>
    </motion.li>
  )
}

type Props = Omit<RowProps, 'entry'> & { history: HistoryEntry[]; onClear(): void; onWheel(): void }

export function History({ history, onClear, onWheel, ...row }: Props) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="page">
      <header className="page-head">
        <h1>Past picks</h1>
        {history.length > 0 &&
          (confirming ? (
            <div className="actions">
              <span>Remove all {history.length} picks?</span>
              <button
                className="button pink"
                onClick={() => {
                  setConfirming(false)
                  onClear()
                }}
              >
                Clear history
              </button>
              <button className="button" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          ) : (
            <button className="button" onClick={() => setConfirming(true)}>
              <Icon name="trash" /> Clear history
            </button>
          ))}
      </header>
      {history.length === 0 ? (
        <div className="panel empty">
          <h2>Nothing here yet</h2>
          <p>Every movie the wheel picks for you ends up on this page, ready to play or regret.</p>
          <button className="button custard" onClick={onWheel}>
            Go to the wheel
          </button>
        </div>
      ) : (
        <ul className="panel picks">
          <AnimatePresence initial={false}>
            {history.map((entry) => (
              <Row key={entry.key} entry={entry} {...row} />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  )
}
