import type { LinkKind, Movie } from '../shared/types'

const BLOCKED = new Set(['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:'])

/** Fills in the user's shortcut. Returns null when it is not a usable address. */
export function shortcutUrl(template: string, movie: Movie): string | null {
  const filled = template
    .trim()
    .replace(/\{title\}/gi, encodeURIComponent(movie.title))
    .replace(/\{year\}/gi, String(movie.year))
    .replace(/\{imdb\}/gi, movie.imdb ?? '')
  if (!filled) return null
  // "nas:8080" and "192.168.1.10:8080/x" are hosts, "magnet:?xt" is a scheme.
  const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(filled)
  try {
    const url = new URL(hasScheme ? filled : `http://${filled}`)
    return BLOCKED.has(url.protocol) ? null : url.href
  } catch {
    return null
  }
}

export function movieUrl(kind: Exclude<LinkKind, 'shortcut' | 'omdb-key'>, movie: Movie): string {
  const name = encodeURIComponent(`${movie.title} ${movie.year}`)
  const imdb = movie.imdb ? `https://www.imdb.com/title/${movie.imdb}/` : null
  const rt = movie.rt ? `https://www.rottentomatoes.com/${movie.rt}` : null
  switch (kind) {
    case 'imdb':
      return imdb ?? `https://www.imdb.com/find/?q=${name}`
    case 'imdb-reviews':
      return imdb ? `${imdb}reviews/` : `https://www.imdb.com/find/?q=${name}`
    case 'rt':
      return rt ?? `https://www.rottentomatoes.com/search?search=${encodeURIComponent(movie.title)}`
    case 'rt-reviews':
      return rt
        ? `${rt}/reviews/all-audience`
        : `https://www.rottentomatoes.com/search?search=${encodeURIComponent(movie.title)}`
    case 'trailer':
      return `https://www.youtube.com/results?search_query=${name}%20official%20trailer`
    case 'letterboxd':
      return `https://letterboxd.com/film/${movie.id}/`
  }
}
