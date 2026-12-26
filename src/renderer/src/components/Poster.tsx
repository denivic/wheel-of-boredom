import { useState } from 'react'
import type { Movie } from '../../../shared/types'
import { posterUrl } from '../api'
import { SLICE_COLORS } from './Wheel'

/** The film's poster, or a painted title card when there isn't one. */
export function Poster({ movie, large = false, version = '' }: { movie: Movie; large?: boolean; version?: string }) {
  const [loaded, setLoaded] = useState(false)
  const color = SLICE_COLORS[(movie.year + movie.title.length) % SLICE_COLORS.length]
  return (
    <div className={large ? 'poster poster-large' : 'poster'} style={{ backgroundColor: color }}>
      {!loaded && <span className="poster-title">{movie.title}</span>}
      <img
        key={version}
        src={posterUrl(movie.id, large)}
        alt={`Poster for ${movie.title}`}
        loading="lazy"
        style={{ opacity: loaded ? 1 : 0 }}
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}
